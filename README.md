# ippyou-kudasai

迷った二択に、知らない誰かが数分で票をくれる

**https://ippyou-kudasai.wakuwaku-factory.workers.dev/**

## これは何
規約に同意してパスキーで始め、迷った二択を 10 秒で投げられる。ほかの人の二択に 1 枚ずつスワイプで票を返すと自分の二択が先に回り、票の割合を見て「こっちにした」で締められる

## 使い方

<!-- スクリーンショットと、30 秒でわかる使い方 -->

## データについて

ログインはパスキーだけです。パスワードもメールアドレスも名前も持ちません。
サーバーに置くのは、ランダムな利用者 ID・パスキーの公開鍵・同意した規約の版・二択 (問い 30 字と A・B 15 字。締め切りから 24 時間で消える)・票・通報・送った回数の記録 (1 時間で消える) だけです。
名前・メールアドレス・IP アドレスは持ちません。ブラウザには何も保存しません。
マイページの「アカウントを削除」で、あなたの二択と票も含めて全部消えます。詳しくは [DATA.md](DATA.md)。

## 開発

```bash
npm ci
npm run db:local # 手元の D1 (SQLite) に migrations を流す
npm run dev      # 画面だけ (vite)。API ごと動かすなら npm run build && npx wrangler dev
npm run verify   # lint・型・テスト・ビルド・守りの検査
npm run e2e      # ブラウザでの検査 (wrangler dev と手元の D1、仮想の認証器でパスキー)
npm run bundle   # 配る形 (dist/ と bundle/worker.js)。wk deploy が使う
```

Cloudflare Workers と D1 で動いています。

---

[wakuwaku factory](https://github.com/Rin0107/ideas) が自動で作りました (アイディア: `00505-ippyou-kudasai`)。
