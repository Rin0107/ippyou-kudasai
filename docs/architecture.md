# ippyou-kudasai — 設計

持ち主: **engineer**。設計を変えたら、同じ PR でここを書き直す。

## ドメインの言葉

- **服** (clothing): 写真・種類 (top / bottom / outer / dress / shoes / accessory)・暖かさ (1〜5)・名前
- **コーデ** (outfit): ある日に着た服の組と、その日の最高/最低気温・湿度・降水量
- **おすすめ**: 今日の天気から要る暖かさの合計を決め、手持ちの服から一番近い組を選ぶ (`src/recommend.ts`)
- **似た日**: 平均気温 ±2℃・湿度 ±15% の過去のコーデ
- **同意** (agree): 規約とポリシーの今の版 (`src/terms.ts` の `TERMS_VERSION`) に同意したこと。初めて使うときに 1 回だけ。版を上げたらもう一度。プロフィール (`profiles`) には同意した版だけを持ち、名前は持たない

## 層と依存の向き

- Worker (`src/worker/`)
  - `index.ts` — 入口。`/api/` の外は静的ファイル (`ASSETS`)。`/api/` は Origin の検査 → ログイン → セッションから利用者 ID → `api.ts`
  - `api.ts` — 利用者の API (機能を足す場所)。`Store` の関数だけを呼ぶ
  - `db.ts` (守り) — D1 に触れる唯一の場所。全部 userId で絞る。件数の上限 (`LIMITS`)
  - `google.ts` — Google のログイン (OpenID Connect の id_token を Google の公開鍵で確かめる。scope は openid だけ。client secret なし)。state と nonce は D1 に 5 分
  - `google-client.ts` — Google の OAuth クライアント ID (公開してよい値)
  - `auth.ts` (守り、もう呼ばない) — パスキーの名残。人が消す
  - `session.ts` (守り) — `__Host-sid` Cookie と、D1 の指紋 (SHA-256)
  - `photo.ts` (守り) — 写真の検査 (WebP/JPEG・300KB・Exif/XMP/IPTC なし)
  - `security.ts` (守り) — 守りのヘッダー
- 画面 (`src/`)
  - 決まり (純粋な関数): `recommend.ts`・`weather.ts`・`shrink.ts` の `fitSize`/`encodeSmall`
  - 通信: `client.ts` (zod で答えを検査)・`google.ts` (Google の画面へ移る・戻った id_token をサーバーへ渡す)
  - 端末の保存: `storage.ts` (選んだ市だけ)
  - UI: `App.tsx`

## API

| 方法   | 道                           | 中身                                                                                                                                                          |
| ------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/auth/register/options` | `{displayName?}` → `{challengeId, options}`                                                                                                                   |
| POST   | `/api/auth/register/verify`  | `{challengeId, response}` → Cookie                                                                                                                            |
| POST   | `/api/auth/login/options`    | → `{challengeId, options}`                                                                                                                                    |
| POST   | `/api/auth/login/verify`     | `{challengeId, response}` → Cookie                                                                                                                            |
| POST   | `/api/auth/logout`           | Cookie を消す                                                                                                                                                 |
| GET    | `/api/me`                    | `{signedIn: true}` か 401                                                                                                                                     |
| DELETE | `/api/account`               | アカウントと全データを消す                                                                                                                                    |
| GET    | `/api/profile`               | なければ作る → `{agreedVersion, termsVersion}`                                                                                                                |
| POST   | `/api/agree`                 | `{version}` (今の版だけ。違えば 400) → `{ok: true}`                                                                                                           |
| POST   | `/api/questions`             | `{body, a, b, hours(1・6・24)}` → 201 `{id}` (検査の順は下)                                                                                                   |
| GET    | `/api/deck`                  | 答えるのカード (ほかの人の締め切り前の二択 20 件まで) → `{questions: [{id, body, a, b, closesAt, createdAt}]}`。同意していなければ 403                        |
| POST   | `/api/questions/:id/vote`    | `{choice: "a" \| "b"}` → 今の票の数 `{a, b}`。ひとり 1 票 (2 回目は 409)。自分の・ない・締め切りずみは 404。1 時間に 300 票まで (429)。同意していなければ 403 |
| GET    | `/api/mine`                  | 自分の二択 (片付ける前のもの) を新しい順に → `{questions: [{id, body, a, b, closesAt, votesA, votesB, decided}]}`                                             |
| GET    | `/api/voted`                 | 自分が票を入れた二択 (片付ける前のもの) を入れた新しい順に → `{questions: [{…, mine, votesA, votesB, decided}]}`                                              |
| POST   | `/api/questions/:id/decide`  | `{choice: "a" \| "b"}` (違えば 400) → `{ok: true}`。「こっちにした」。持ち主だけ (ほかの人・ないものは 404)。締め切りの前でも後でもよい                       |
| DELETE | `/api/questions/:id`         | 自分の二択を票と通報ごと消す → `{ok: true}`。持ち主だけ (ほかの人・ないものは 404)                                                                            |

POST /api/questions の検査の順 (最初に当たったもので返す):

1. 形 (zod。hours は 1・6・24 だけ) → 400 `形が違う`
2. 今の版の規約に同意しているか → 403 `規約に同意していない`
3. body・a・b を trim。空 → 400 `形が違う`
4. 字数 (`[...s].length`): 問い 30 字・選択肢 15 字まで → 400
5. A と B が同じ → 400 `A と B が同じ`
6. 改行など制御文字 → 400 `改行は使えません`
7. body・a・b の順に `findPersonalInfo` (`src/pii.ts`) → 400 `個人が分かることは書けません (種類)`
8. 締め切り前の二択が 5 つ以上 → 400 `聞いている二択は 5 つまで`
9. 1 時間に 10 件 (`actions` の `ask`) → 429 `少し待ってください`
10. `recordAction` → `addQuestion` (締め切り = 今 + hours 時間) → 201 `{id}`

答えるの順番 (`Store.deck`):

- 出るのは、ほかの人の・締め切り前の・隠されていない二択で、自分がまだ票を入れていない・通報していないもの
- 票を返した人の二択が先 (聞いた人が直近 24 時間に入れた票の数が多い順)。同じなら聞いた順 (古いほうが先)、そのあと ID
- 票を入れた二択は次の deck に出ない。答えに利用者 ID・誰がどちらに入れたかは出さない (持ち主の許可 2026-11-28: 締め切り前の二択と票の数は、ログインした誰でも読める)

二択と票が消える時間: 締め切りから 24 時間たった二択は、票と通報ごと消す (`Store.sweep`)。どの API (`/api/` の下でログインのあと) を呼んだときにも、`handleApi` の最初で片付ける。

GET 以外は `Origin` が `env.ORIGIN` と同じときだけ。応答は `Cache-Control: private, no-store`。

## 仕様との対応

- `spec/Access.tla` の `OwnerOnly` — `tests/unit/db.test.ts`・`worker.test.ts` の `Spec_OwnerOnly`
- `spec/Access.tla` の `NoExpiredAccess` — `tests/unit/db.test.ts` の `Spec_NoExpiredAccess`
- 票を読めるのは入れた本人だけ (VoteOwnerOnly) — `tests/unit/worker.test.ts` の `Spec_VoteOwnerOnly`。`spec/Access.tla` への不変条件の追加は持ち主に頼む (spec/ は守りの部分)
- `spec/recommend.smt2` — `tests/unit/recommend.test.ts` の PBT (寒いほど下がらない)

## 配り方

`npm run bundle` が `dist/` (静的) と `bundle/worker.js` (Worker を 1 ファイルに) を作る。
`wk deploy` がそれと `migrations/` を deploy ブランチに置き、本番の `wrangler.jsonc` (名前・D1 の database_id・ORIGIN) を作る。
Cloudflare で動くのは版固定の wrangler だけ (工場の書いたコードは鍵のある所で動かない)。

## 決めたこと

- 2026-11-15 ログインはパスキーだけ (Google 認証は OAuth の secret とメールが付くのでやめた)。持ち主の決定
- 2026-11-15 服は写真で登録 (持ち主の指定)。R2 は無料でもカードが要るので、D1 に 1 枚 300KB まで
- 2026-12-09 ログインは Google だけ (パスキーはやめる)。持ち主の決定「きせかえもほかも、ぱすきーじゃなくてGoogleろぐいんだけ、にして」。秘密の値を持たないよう、id_token を公開鍵で確かめる形 (client secret なし)・scope は openid だけ・sub は指紋だけ
- 2026-12-09 ログインは Google だけ (パスキーはやめる)。持ち主の決定「きせかえもほかも、ぱすきーじゃなくてGoogleろぐいんだけ、にして」。秘密の値を持たないよう、id_token を公開鍵で確かめる形 (client secret なし)・scope は openid だけ・sub は指紋だけ
