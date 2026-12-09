// 利用規約とプライバシーポリシー (持ち主の最重要の指定: 画面からいつでも読める)。
// 本文は JSX の文字だけ。生の HTML は差し込まない。中身を変えたら src/terms.ts の版を 1 つ上げる。
import type { ReactNode } from "react";

export type LegalKind = "terms" | "privacy";

const TITLES: Record<LegalKind, string> = {
  terms: "利用規約",
  privacy: "プライバシーポリシー",
};

function Terms() {
  return (
    <>
      <h3>書いてはいけないこと</h3>
      <ul>
        <li>
          自分や他人の名前・住所・電話番号・メールアドレス・学校や勤め先・SNS の ID など、個人が分かること
        </li>
        <li>誹謗中傷 (人を傷つけること・悪口)</li>
        <li>違法な内容</li>
        <li>宣伝・勧誘</li>
      </ul>
      <h3>運営ができること</h3>
      <p>
        規約に合わない二択は、知らせずに非表示・削除にすることがあります。くり返し守られないときは、利用の停止をすることがあります。
      </p>
      <h3>免責</h3>
      <p>
        票はほかの利用者の考えで、正しさは保証しません。決めるのはあなた自身です。アプリが止まったり、データが消えたりして起きたことの責任は負いません。
      </p>
      <h3>使える年齢</h3>
      <p>18 歳以上の方が使えます。</p>
      <h3>規約を変えるとき</h3>
      <p>画面でお知らせし、もう一度同意をもらいます。同意するまでは使えません。</p>
    </>
  );
}

function Privacy() {
  return (
    <>
      <h3>集めるもの</h3>
      <ul>
        <li>ランダムな利用者 ID</li>
        <li>
          Google のアカウントの番号の指紋 (元に戻せない形。メールアドレス・名前・顔の画像は受け取りません)
        </li>
        <li>同意した規約の版</li>
        <li>あなたが投げた二択と、入れた票</li>
      </ul>
      <h3>集めないもの</h3>
      <p>名前・メールアドレス・パスワード・電話番号・IP アドレス・位置は集めません。</p>
      <h3>使い道</h3>
      <p>
        ログインと、二択を見せて票を数えるためだけに使います。誰がどちらに入れたかは、本人に見せることと集計にしか使いません。
      </p>
      <h3>置く場所</h3>
      <p>Cloudflare のサーバーに置きます。</p>
      <h3>残す期間</h3>
      <p>
        二択と票は、締め切りから 24 時間で消えます。アカウントを削除すると、あなたのデータは全部消えます。
      </p>
      <h3>第三者</h3>
      <p>集めたものは第三者に渡しません。</p>
      <h3>問い合わせ</h3>
      <p>アプリの中の問い合わせフォームから (準備中)。</p>
    </>
  );
}

const BODIES: Record<LegalKind, () => ReactNode> = { terms: Terms, privacy: Privacy };

export function LegalDialog({ kind, onClose }: { kind: LegalKind; onClose: () => void }) {
  const title = TITLES[kind];
  const Body = BODIES[kind];
  return (
    <div className="dialog" role="dialog" aria-modal="true" aria-label={title}>
      <div className="dialog-body">
        <button type="button" className="ghost close" onClick={onClose} autoFocus>
          閉じる
        </button>
        <h2>{title}</h2>
        <Body />
      </div>
    </div>
  );
}
