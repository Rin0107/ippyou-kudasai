// 答えるの画面: 1 画面に 1 枚のカード。上にスワイプで次 (scroll-snap、src/style.css の .deck と .card)。
// 押すだけで票を入れ、そのカードに割合と人数を出す。補足は経過時間だけ (理由の欄は置かない)。
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type Choice, type PublicQuestion } from "./client";

const MINUTE = 60_000;

/** 作られてからの時間。1 分未満「いま」、60 分未満「N 分前」、ほかは「N 時間前」(切り捨て)。 */
export function ago(createdAt: number, now: number): string {
  const min = Math.floor((now - createdAt) / MINUTE);
  if (min < 1) return "いま";
  if (min < 60) return `${min} 分前`;
  return `${Math.floor(min / 60)} 時間前`;
}

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

function Card({ q }: { q: PublicQuestion }) {
  const [mine, setMine] = useState<Choice | null>(null);
  const [tally, setTally] = useState<{ a: number; b: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function vote(choice: Choice) {
    setSending(true);
    setError(null);
    try {
      setTally(await api.vote(q.id, choice));
      setMine(choice);
    } catch (e) {
      setError(message(e, "票を送れませんでした"));
    } finally {
      setSending(false);
    }
  }

  const total = tally ? tally.a + tally.b : 0;
  const pa = tally && total > 0 ? Math.round((tally.a / total) * 100) : 0;
  const done = tally !== null;
  const option = (choice: Choice, label: string, pct: number) => (
    <div className="option">
      <button
        type="button"
        disabled={done || sending}
        aria-pressed={done ? mine === choice : undefined}
        onClick={() => void vote(choice)}
      >
        {label}
      </button>
      {done && <span className="pct">{`${pct}%`}</span>}
    </div>
  );

  return (
    <article className="card" data-id={q.id}>
      <h2>{q.body}</h2>
      {option("a", q.a, pa)}
      {option("b", q.b, total > 0 ? 100 - pa : 0)}
      {done && <p className="total">{`${total} 人`}</p>}
      {error && <p role="alert">{error}</p>}
      <span className="ago">{ago(q.createdAt, Date.now())}</span>
    </article>
  );
}

export function Deck() {
  const [deck, setDeck] = useState<PublicQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setDeck(await api.deck());
    } catch (e) {
      setError(message(e, "読み込めませんでした"));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = (
    <button type="button" onClick={() => void load()}>
      {"もう一度さがす"}
    </button>
  );

  if (error)
    return (
      <div className="empty">
        <p role="alert">{error}</p>
        {retry}
      </div>
    );
  if (deck === null) return <p>{"読み込み中…"}</p>;
  if (deck.length === 0)
    return (
      <div className="empty">
        <p>{"いまは二択がありません"}</p>
        {retry}
      </div>
    );
  return (
    <div className="deck">
      {deck.map((q) => (
        <Card key={q.id} q={q} />
      ))}
    </div>
  );
}
