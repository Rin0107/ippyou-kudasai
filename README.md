# ippyou-kudasai

迷った二択に、知らない誰かが数分で票をくれる

**https://ippyou-kudasai.wakuwaku-factory.workers.dev/**

## これは何
規約に同意してGoogle で始め、迷った二択を 10 秒で投げられる。ほかの人の二択に 1 枚ずつスワイプで票を返すと自分の二択が先に回り、票の割合を見て「こっちにした」で締められる

## 使い方

<!-- スクリーンショットと、30 秒でわかる使い方 -->

## データについて

ログインは Google だけです。パスワードもメールアドレスも名前も持ちません (Google からも受け取りません)。
サーバーに置くのは、ランダムな利用者 ID・Google のアカウントの番号の指紋 (SHA-256)・同意した規約の版・二択 (問い 30 字と A・B 15 字。締め切りから 24 時間で消える)・票・通報・送った回数の記録 (1 時間で消える) だけです。
名前・メールアドレス・IP アドレスは持ちません。ブラウザには何も保存しません。
マイページの「アカウントを削除」で、あなたの二択と票も含めて全部消えます。詳しくは [DATA.md](DATA.md)。

## Google のログイン (持ち主が 1 回だけ用意する)

ログインは Google だけです (2026-12-09 持ち主の決定)。Google に頼むのは `openid` だけで、メールアドレス・名前・顔の画像は受け取りません。
サーバーに置くのは、Google のアカウントの番号 (sub) の SHA-256 の指紋だけです。client secret は使いません (どこにも置きません)。

1. Google Cloud Console の「API とサービス → 認証情報」で「OAuth クライアント ID」を作る (種類: ウェブ アプリケーション)
2. 「承認済みの JavaScript 生成元」に `https://ippyou-kudasai.wakuwaku-factory.workers.dev` と `http://localhost:8787`
3. 「承認済みのリダイレクト URI」に `https://ippyou-kudasai.wakuwaku-factory.workers.dev/` と `http://localhost:8787/` (最後の `/` まで同じに)
4. 同意画面 (OAuth 同意画面) は「外部」、スコープは足さない (openid だけ)。公開の状態を「本番」にする (テスト中のままだと、登録したテストユーザーしか入れない)
5. できたクライアント ID (`….apps.googleusercontent.com`。公開してよい値) を `src/worker/google-client.ts` の `GOOGLE_CLIENT_ID` に書き、いつもの流れで出す

ID が空のあいだは「Google のログインの準備ができていない」と出て、ログインできません。
パスキーで入っていた人は、セッション (30 日) が残っているうちにアカウントの設定の「Google をつなぐ」を押すと、同じアカウントに Google がつながり、データはそのまま使えます。

## Google のログイン (持ち主が 1 回だけ用意する)

ログインは Google だけです (2026-12-09 持ち主の決定)。Google に頼むのは `openid` だけで、メールアドレス・名前・顔の画像は受け取りません。
サーバーに置くのは、Google のアカウントの番号 (sub) の SHA-256 の指紋だけです。client secret は使いません (どこにも置きません)。

1. Google Cloud Console の「API とサービス → 認証情報」で「OAuth クライアント ID」を作る (種類: ウェブ アプリケーション)
2. 「承認済みの JavaScript 生成元」に `https://ippyou-kudasai.wakuwaku-factory.workers.dev` と `http://localhost:8787`
3. 「承認済みのリダイレクト URI」に `https://ippyou-kudasai.wakuwaku-factory.workers.dev/` と `http://localhost:8787/` (最後の `/` まで同じに)
4. 同意画面 (OAuth 同意画面) は「外部」、スコープは足さない (openid だけ)。公開の状態を「本番」にする (テスト中のままだと、登録したテストユーザーしか入れない)
5. できたクライアント ID (`….apps.googleusercontent.com`。公開してよい値) を `src/worker/google-client.ts` の `GOOGLE_CLIENT_ID` に書き、いつもの流れで出す

ID が空のあいだは「Google のログインの準備ができていない」と出て、ログインできません。
パスキーで入っていた人は、セッション (30 日) が残っているうちにアカウントの設定の「Google をつなぐ」を押すと、同じアカウントに Google がつながり、データはそのまま使えます。

## 開発

```bash
npm ci
npm run db:local # 手元の D1 (SQLite) に migrations を流す
npm run dev      # 画面だけ (vite)。API ごと動かすなら npm run build && npx wrangler dev
npm run verify   # lint・型・テスト・ビルド・守りの検査
npm run e2e      # ブラウザでの検査 (wrangler dev と手元の D1。ログインの後の画面は単体テストで見る)
npm run bundle   # 配る形 (dist/ と bundle/worker.js)。wk deploy が使う
```

Cloudflare Workers と D1 で動いています。

---

[wakuwaku factory](https://github.com/Rin0107/ideas) が自動で作りました (アイディア: `00505-ippyou-kudasai`)。
