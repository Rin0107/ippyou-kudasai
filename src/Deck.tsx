// 答えるの画面: 1 画面に 1 枚のカード。上にスワイプで次 (scroll-snap、src/style.css の .deck と .card)。
// 押すだけで票を入れ、そのカードに割合と人数を出す。補足は経過時間だけ (理由の欄は置かない)。
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, friendly, type Choice, type PublicQuestion } from "./client";

const MINUTE = 60_000;

/** 作られてからの時間。1 分未満「いま」、60 分未満「N 分前」、ほかは「N 時間前」(切り捨て)。 */
export function ago(createdAt: number, now: number): string {
  const min = Math.floor((now - createdAt) / MINUTE);
  if (min < 1) return "いま";
  if (min < 60) return `${min} 分前`;
  return `${Math.floor(min / 60)} 時間前`;
}

/** カードの右上の「その他」(⋯)。開くと「通報する」だけの小さなメニュー。外を押すと閉じる。 */
function More({ onReport }: { onReport: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div className="more" ref={box}>
      <button
        type="button"
        className="link"
        aria-label="その他"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {"⋯"}
      </button>
      {open && (
        <div className="menu" role="menu" aria-label="カードのメニュー">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onReport();
            }}
          >
            {"通報する"}
          </button>
        </div>
      )}
    </div>
  );
}

function Card({
  q,
  now,
  next,
  onReported,
  onVoted,
}: {
  q: PublicQuestion;
  now: number;
  /** 次のカードの id。最後のカードなら null */
  next: string | null;
  onReported: (id: string) => void;
  /** 票を送れたときだけ、そのカードの id で呼ぶ (失敗では呼ばない) */
  onVoted: (id: string) => void;
}) {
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
      onVoted(q.id);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 404
          ? "この二択はもう締め切られました"
          : friendly(e, "票を送れませんでした"),
      );
    } finally {
      setSending(false);
    }
  }

  async function report() {
    if (!confirm("この二択を通報しますか?")) return;
    setError(null);
    try {
      await api.report(q.id);
      onReported(q.id);
    } catch (e) {
      setError(friendly(e, "通報を送れませんでした"));
    }
  }

  const total = tally ? tally.a + tally.b : 0;
  const pa = tally && total > 0 ? Math.round((tally.a / total) * 100) : 0;
  const done = tally !== null;
  const option = (choice: Choice, label: string, pct: number) => (
    <div className="option">
      <button
        type="button"
        data-choice={choice}
        aria-label={`${choice === "a" ? "A" : "B"}: ${label}`}
        className={done && mine === choice ? "mine" : undefined}
        disabled={done || sending}
        aria-pressed={done ? mine === choice : undefined}
        onClick={() => void vote(choice)}
      >
        {done && <span className="fill" aria-hidden="true" style={{ width: `${pct}%` }} />}
        {label}
      </button>
      {done && <span className="pct">{`${pct}%`}</span>}
    </div>
  );

  return (
    <article className="card" data-id={q.id}>
      <More onReport={() => void report()} />
      <h2>{q.body}</h2>
      <span className="ago">{ago(q.createdAt, now)}</span>
      {option("a", q.a, pa)}
      {option("b", q.b, total > 0 ? 100 - pa : 0)}
      {done && <p className="total">{`${total} 人`}</p>}
      {/* スワイプに気づかない人への手がかり。押すと次のカードへ滑らかに動く */}
      {done && next !== null && (
        <button
          type="button"
          className="link next"
          onClick={() =>
            document
              .querySelector(`article.card[data-id="${CSS.escape(next)}"]`)
              ?.scrollIntoView({ behavior: "smooth", block: "start" })
          }
        >
          {"次へ"}
        </button>
      )}
      {/* 割合は色の塗りで見せるので、読み上げにも結果を伝える (最初から置き、押したら中身が入る) */}
      <p role="status" aria-live="polite" className="sr-only">
        {done ? `${q.a} ${pa}%・${q.b} ${total > 0 ? 100 - pa : 0}%・${total} 人` : ""}
      </p>
      {error && <p role="alert">{error}</p>}
    </article>
  );
}

export function Deck({ onAsk }: { onAsk: () => void }) {
  // 読めた時刻 (now) も一緒に持つ。経過時間はその時刻から数える (描くたびに時計を読まない)
  const [deck, setDeck] = useState<{ questions: PublicQuestion[]; now: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 今いるカードの番号 (右端の点の .on)。.deck のスクロール位置から 1 枚分ずつ数える
  const [at, setAt] = useState(0);
  // 開いてから返した票の数 (画面の中だけ。localStorage などには書かない)
  const [gave, setGave] = useState(0);
  // 最後のカードに票を入れたら読み直し、今ない二択だけを後ろに足す (行き止まりにしない)。
  // 新しいものがない・読めないときは何も変えない (今のカードと割合は消さない、alert も出さない)
  const lastId = deck?.questions[deck.questions.length - 1]?.id;
  const voted = useCallback(
    (id: string) => {
      setGave((n) => n + 1);
      if (id !== lastId) return;
      api.deck().then(
        (fresh) =>
          setDeck((d) => {
            if (!d) return d;
            const have = new Set(d.questions.map((q) => q.id));
            const more = fresh.filter((q) => !have.has(q.id));
            return more.length === 0 ? d : { ...d, questions: [...d.questions, ...more] };
          }),
        () => {},
      );
    },
    [lastId],
  );

  const fetchDeck = useCallback(() => {
    api.deck().then(
      (questions) => {
        setError(null);
        setDeck({ questions, now: Date.now() });
      },
      (e: unknown) => setError(friendly(e, "読み込めませんでした。少しおいて、もう一度さがしてください")),
    );
  }, []);

  useEffect(fetchDeck, [fetchDeck]);

  // 通報したカードはすぐ一覧から外し、黙って消えないよう一言で伝える
  const [notice, setNotice] = useState("");
  const drop = useCallback((id: string) => {
    setDeck((d) => d && { ...d, questions: d.questions.filter((q) => q.id !== id) });
    setNotice("通報しました。この二択はもう出ません");
  }, []);

  const retry = (
    <button type="button" onClick={fetchDeck}>
      {"もう一度さがす"}
    </button>
  );

  // 知らせはどの画面 (カードがある・0 件・失敗・読み込み中) でもいちばん上 (空なら見せない)
  const told = (
    <p role="status" className="notice">
      {notice}
    </p>
  );

  if (error)
    return (
      <>
        {told}
        <div className="empty">
          <p role="alert">{error}</p>
          {retry}
        </div>
      </>
    );
  if (deck === null)
    return (
      <>
        {told}
        <p>{"読み込み中…"}</p>
      </>
    );
  if (deck.questions.length === 0)
    return (
      <>
        {told}
        <div className="empty">
          <p>{"いまは二択がありません"}</p>
          <button type="button" className="go" onClick={onAsk}>
            {"聞いてみる"}
          </button>
          <button type="button" className="link" onClick={fetchDeck}>
            {"もう一度さがす"}
          </button>
        </div>
      </>
    );
  return (
    <>
      {told}
      {/* 体験の核 2: 票を返すと自分の二択が先に回る。数は画面の中だけ (端末にもサーバーにも残さない) */}
      <p className="gave">
        {gave === 0
          ? "票を返すと、あなたの二択が先に回ります"
          : `${gave} 票返しました。あなたの二択が先に回ります`}
      </p>
      <div className="deck-wrap">
        <div
          className="deck"
          onScroll={(e) => {
            const d = e.currentTarget;
            if (d.clientHeight > 0) setAt(Math.round(d.scrollTop / d.clientHeight));
          }}
        >
          {deck.questions.map((q, i) => (
            <Card
              key={q.id}
              q={q}
              now={deck.now}
              next={deck.questions[i + 1]?.id ?? null}
              onReported={drop}
              onVoted={voted}
            />
          ))}
        </div>
        <div className="dots" aria-hidden="true">
          {deck.questions.map((q, i) => (
            <i key={q.id} className={i === at ? "on" : undefined} />
          ))}
        </div>
      </div>
    </>
  );
}
