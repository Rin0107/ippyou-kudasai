// 同意の画面: 初めて使うとき・規約の版が上がったときに 1 回だけ出る。
import { useState } from "react";
import { api } from "./client";
import { LegalDialog, type LegalKind } from "./Legal";

export function Agree({ termsVersion, onAgreed }: { termsVersion: number; onAgreed: () => void }) {
  const [checked, setChecked] = useState(false);
  const [legal, setLegal] = useState<LegalKind | null>(null);
  const [error, setError] = useState("");
  // 送っているあいだは押せない (同意を何度も送らない)
  const [sending, setSending] = useState(false);
  const agree = () => {
    setError("");
    setSending(true);
    api.agree(termsVersion).then(onAgreed, () => {
      setSending(false);
      setError("同意を送れませんでした。もう一度押してください");
    });
  };
  return (
    <main aria-label="同意" className="agree">
      <h1>はじめる前に</h1>
      <p>利用規約とプライバシーポリシーを読んで、同意してください。</p>
      <div className="rows">
        <button type="button" onClick={() => setLegal("terms")}>
          利用規約
        </button>
        <button type="button" onClick={() => setLegal("privacy")}>
          プライバシーポリシー
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />{" "}
        利用規約とプライバシーポリシーに同意する
      </label>
      <button type="button" className="go" disabled={!checked || sending} onClick={agree}>
        同意してはじめる
      </button>
      {error && <p role="alert">{error}</p>}
      {legal && <LegalDialog kind={legal} onClose={() => setLegal(null)} />}
    </main>
  );
}
