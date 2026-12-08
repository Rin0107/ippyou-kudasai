// 聞くの画面: 迷っていること (30 字)・A と B (15 字)・時間 (1・6・24 時間) だけで二択を投げる。
// 送る前に、個人が分かる文 (src/pii.ts) を端末で止める (サーバーも同じ関数で止める)。
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { api, friendly } from "./client";
import { findPersonalInfo } from "./pii";

const HOURS = [1, 6, 24] as const;
type Hours = (typeof HOURS)[number];
// サーバーが「聞いている二択は 5 つまで」で止めたときだけ、マイページへの道を出す
const LIMIT = "聞いている二択は 5 つまで";

export function AskForm({ onAsked, onMyPage }: { onAsked: () => void; onMyPage: () => void }) {
  const [body, setBody] = useState("");
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [hours, setHours] = useState<Hours>(1);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const bodyRef = useRef<HTMLInputElement>(null);
  const aRef = useRef<HTMLInputElement>(null);
  const bRef = useRef<HTMLInputElement>(null);

  // 聞くを開いたらすぐ打てる
  useEffect(() => {
    bodyRef.current?.focus();
  }, []);

  // Enter で次の欄へ (日本語の変換中の Enter は変換を決めるだけ)
  function toNext(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    const next =
      e.currentTarget === bodyRef.current
        ? aRef.current
        : e.currentTarget === aRef.current
          ? bRef.current
          : null;
    if (!next) return;
    e.preventDefault();
    next.focus();
  }

  const ready = body.trim() !== "" && a.trim() !== "" && b.trim() !== "";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const q = { body: body.trim(), a: a.trim(), b: b.trim(), hours };
    for (const text of [q.body, q.a, q.b]) {
      const kind = findPersonalInfo(text);
      if (kind) {
        setError(`個人が分かることは書けません (${kind})`);
        return;
      }
    }
    setError(null);
    setSending(true);
    try {
      await api.ask(q);
      setBody("");
      setA("");
      setB("");
      setHours(1);
      onAsked();
    } catch (err) {
      setError(friendly(err, "送れませんでした"));
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="ask" onSubmit={(e) => void submit(e)}>
      <div className="field">
        <label htmlFor="ask-body">迷っていること</label>
        <input
          id="ask-body"
          ref={bodyRef}
          onKeyDown={toNext}
          aria-label="迷っていること"
          placeholder="黒のコートか、紺のコートか"
          maxLength={30}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <span className="count">あと {30 - [...body].length} 字</span>
      </div>
      <div className="vs">
        <div className="field">
          <label htmlFor="ask-a" className="choice-a">
            A
          </label>
          <input
            id="ask-a"
            ref={aRef}
            onKeyDown={toNext}
            className="a"
            aria-label="A"
            placeholder="黒"
            maxLength={15}
            value={a}
            onChange={(e) => setA(e.target.value)}
          />
        </div>
        <b aria-hidden="true">か</b>
        <div className="field">
          <label htmlFor="ask-b" className="choice-b">
            B
          </label>
          <input
            id="ask-b"
            ref={bRef}
            className="b"
            aria-label="B"
            placeholder="紺"
            maxLength={15}
            value={b}
            onChange={(e) => setB(e.target.value)}
          />
        </div>
      </div>
      <fieldset aria-label="時間" className="chips">
        {HOURS.map((h) => (
          <label key={h} className={hours === h ? "on" : undefined}>
            <input type="radio" name="hours" value={h} checked={hours === h} onChange={() => setHours(h)} />
            {`${h} 時間`}
          </label>
        ))}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {error?.startsWith(LIMIT) && (
        <>
          <p>マイページで締めるか消すと、また聞けます</p>
          <button type="button" className="ghost" onClick={onMyPage}>
            マイページへ
          </button>
        </>
      )}
      <button type="submit" className="go" disabled={!ready || sending}>
        {"聞く"}
      </button>
    </form>
  );
}
