// 結果のシート: マイページで自分の二択を押すと下から出る。A・B の割合と人数、「こっちにした」で締める、この二択を消す。
import { useState } from "react";
import { api, ApiError, type Choice, type MyQuestion } from "./client";

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** 割合 (四捨五入の %)。票がなければ 0%。 */
export function percent(n: number, total: number): number {
  return total > 0 ? Math.round((n / total) * 100) : 0;
}

export function ResultSheet({
  q,
  onClose,
  onDecided,
  onDeleted,
}: {
  q: MyQuestion;
  onClose: () => void;
  onDecided: (choice: Choice) => void;
  onDeleted: () => void;
}) {
  const [decided, setDecided] = useState<Choice | null>(q.decided);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const total = q.votesA + q.votesB;
  const label = (c: Choice) => (c === "a" ? q.a : q.b);

  async function run(f: () => Promise<void>, fallback: string) {
    setSending(true);
    setError(null);
    try {
      await f();
    } catch (e) {
      setError(message(e, fallback));
    } finally {
      setSending(false);
    }
  }

  const decide = (choice: Choice) =>
    run(async () => {
      await api.decide(q.id, choice);
      setDecided(choice);
      onDecided(choice);
    }, "決めたことを送れませんでした");

  const remove = () => {
    if (!confirm("この二択を消しますか? 票も消えます")) return;
    void run(async () => {
      await api.deleteQuestion(q.id);
      onDeleted();
    }, "消せませんでした");
  };

  const row = (choice: Choice, n: number) => (
    <div className="row" data-choice={choice}>
      <span className="fill" aria-hidden="true" style={{ width: `${percent(n, total)}%` }} />
      <span className={`label choice-${choice}`}>{label(choice)}</span>
      <span className="pct">{`${percent(n, total)}%`}</span>
      <span className="count">{`${n} 人`}</span>
      {decided === null && (
        <button type="button" className="ghost" disabled={sending} onClick={() => void decide(choice)}>
          {"こっちにした"}
        </button>
      )}
    </div>
  );

  return (
    <>
      <div className="veil" aria-hidden="true" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label="結果">
        <div className="grab" aria-hidden="true" />
        <h2>{q.body}</h2>
        {row("a", q.votesA)}
        {row("b", q.votesB)}
        {decided !== null && <p className="decided">{`${label(decided)}にした`}</p>}
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button type="button" className="link danger" disabled={sending} onClick={remove}>
            {"この二択を消す"}
          </button>
          <button type="button" className="ghost" onClick={onClose} autoFocus>
            {"閉じる"}
          </button>
        </div>
      </div>
    </>
  );
}
