// マイページ: 自分が聞いたことの一覧。問い・人数・残り時間と、票が多かった方の選択肢をそのまま色付きで
// (A は .choice-a、B は .choice-b。色の帯や棒は置かない)。
import { useEffect, useState } from "react";
import { api, ApiError, type Choice, type MyQuestion } from "./client";
import { ResultSheet } from "./ResultSheet";

const MINUTE = 60_000;

/** 締め切りまでの時間。過ぎていれば「締め切り」、1 時間未満は「あと N 分」、ほかは「あと N 時間」(切り捨て)。 */
export function remaining(closesAt: number, now: number): string {
  if (closesAt <= now) return "締め切り";
  const min = Math.floor((closesAt - now) / MINUTE);
  if (min < 60) return `あと ${min} 分`;
  return `あと ${Math.floor(min / 60)} 時間`;
}

function Lead({ q }: { q: MyQuestion }) {
  if (q.votesA + q.votesB === 0) return <span className="none">{"まだ票がありません"}</span>;
  return (
    <>
      {q.votesA >= q.votesB && <span className="lead choice-a">{q.a}</span>}
      {q.votesB >= q.votesA && <span className="lead choice-b">{q.b}</span>}
    </>
  );
}

export function MyPage() {
  // 読めた時刻 (now) も一緒に持つ。残り時間はその時刻から数える (描くたびに時計を読まない)
  const [mine, setMine] = useState<{ questions: MyQuestion[]; now: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    // 答えたこと (voted) は、この画面の後の task で出す。開くたびに両方を読む
    Promise.all([api.mine(), api.voted()]).then(
      ([questions]) => setMine({ questions, now: Date.now() }),
      (e: unknown) => setError(e instanceof ApiError ? e.message : "読み込めませんでした"),
    );
  }, []);

  if (error) return <p role="alert">{error}</p>;
  if (mine === null) return <p>{"読み込み中…"}</p>;
  const opened = mine.questions.find((q) => q.id === openId);
  const change = (f: (qs: MyQuestion[]) => MyQuestion[]) =>
    setMine((m) => (m ? { ...m, questions: f(m.questions) } : m));
  const decided = (id: string, choice: Choice) =>
    change((qs) => qs.map((q) => (q.id === id ? { ...q, decided: choice } : q)));
  const deleted = (id: string) => {
    setOpenId(null);
    change((qs) => qs.filter((q) => q.id !== id));
  };
  return (
    <>
      <ul aria-label="聞いたこと" className="asked">
        {mine.questions.map((q) => (
          <li key={q.id} data-id={q.id}>
            <button type="button" onClick={() => setOpenId(q.id)}>
              <span className="body">{q.body}</span>
              <span className="meta">
                {`${q.votesA + q.votesB} 人`}
                {" · "}
                {remaining(q.closesAt, mine.now)}
              </span>
              <Lead q={q} />
            </button>
          </li>
        ))}
      </ul>
      {opened && (
        <ResultSheet
          key={opened.id}
          q={opened}
          onClose={() => setOpenId(null)}
          onDecided={(c) => decided(opened.id, c)}
          onDeleted={() => deleted(opened.id)}
        />
      )}
    </>
  );
}
