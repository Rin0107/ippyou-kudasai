// マイページ: 票を入れた二択 (自分の票・自分が入れた方の割合・どちらにしたか) と、自分が聞いたことの一覧。
// 聞いたことは問い・人数・残り時間と、票が多かった方の選択肢をそのまま色付きで
// (A は .choice-a、B は .choice-b。色の帯や棒は置かない)。
// 下に設定 (ログイン (Google)・規約・ポリシー・お問い合わせ・ログアウト・アカウントを削除)。言葉は決まった名前だけ。
import { useCallback, useEffect, useRef, useState } from "react";
import { api, friendly, type Choice, type MyQuestion, type VotedQuestion } from "./client";
import { startGoogle } from "./google";
import { LegalDialog, type LegalKind } from "./Legal";
import { ResultSheet } from "./ResultSheet";

const MINUTE = 60_000;
/** マイページを開いているあいだの読み直しの間隔 */
const REFRESH_MS = 30_000;

/** 締め切りまでの時間。過ぎていれば「締め切り」、1 時間未満は「あと N 分」、ほかは「あと N 時間」(切り捨て)。 */
export function remaining(closesAt: number, now: number): string {
  if (closesAt <= now) return "締め切り";
  const min = Math.floor((closesAt - now) / MINUTE);
  if (min < 60) return `あと ${min} 分`;
  return `あと ${Math.floor(min / 60)} 時間`;
}

/** 自分が入れた方の割合 (四捨五入の %)。票がなければ 0。 */
export function share(q: VotedQuestion): number {
  const total = q.votesA + q.votesB;
  if (total === 0) return 0;
  return Math.round((100 * (q.mine === "a" ? q.votesA : q.votesB)) / total);
}

const label = (q: MyQuestion, c: Choice) => (c === "a" ? q.a : q.b);

function Lead({ q }: { q: MyQuestion }) {
  if (q.votesA + q.votesB === 0) return <span className="none">{"まだ票がありません"}</span>;
  return (
    <>
      {q.votesA >= q.votesB && <span className="lead choice-a">{q.a}</span>}
      {q.votesB >= q.votesA && <span className="lead choice-b">{q.b}</span>}
    </>
  );
}

function Voted({ q }: { q: VotedQuestion }) {
  return (
    <li data-id={q.id} className="mini">
      <span className="body">{q.body}</span>
      <span className="meta">
        <span className={`choice-${q.mine}`}>{`あなた: ${label(q, q.mine)}`}</span>
        {" · "}
        {`${share(q)}%`}
      </span>
      {q.decided ? (
        <span className={`lead choice-${q.decided}`}>{`${label(q, q.decided)}にした`}</span>
      ) : (
        <span className="none">{"まだ決めていません"}</span>
      )}
    </li>
  );
}

/** お問い合わせ: 送る欄はまだ置かない (問い合わせの置き場は持ち主の許可が要る)。 */
function ContactDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="dialog" role="dialog" aria-modal="true" aria-label="お問い合わせ">
      <div className="dialog-body">
        <button type="button" className="ghost close" onClick={onClose} autoFocus>
          {"閉じる"}
        </button>
        <h2>{"お問い合わせ"}</h2>
        <span>{"準備中です"}</span>
      </div>
    </div>
  );
}

function Settings({ onSignedOut }: { onSignedOut: () => void }) {
  const [open, setOpen] = useState<LegalKind | "contact" | null>(null);
  const [error, setError] = useState("");
  const run = (f: () => Promise<unknown>) => {
    setError("");
    f().then(onSignedOut, (e: unknown) => setError(friendly(e, "できませんでした")));
  };
  // パスキーのころの人だけ「Google をつなぐ」(ログインは Google だけ、2026-12-09)。読めなければ出さない
  const [linked, setLinked] = useState(true);
  useEffect(() => {
    api.googleLinked().then(setLinked, () => setLinked(true));
  }, []);
  const link = () => {
    setError("");
    startGoogle().catch((e: unknown) => setError(friendly(e, "Google の画面へ移れませんでした")));
  };
  const remove = () => {
    if (confirm("アカウントと、聞いた二択・入れた票を全部消しますか?")) run(api.deleteAccount);
  };
  return (
    <div aria-label="設定" className="settings">
      <h2>{"設定"}</h2>
      <div className="rows">
        {linked ? (
          <span className="signin">{"Google でログイン中"}</span>
        ) : (
          <button type="button" onClick={link}>
            {"Google をつなぐ"}
          </button>
        )}
        <button type="button" onClick={() => setOpen("terms")}>
          {"利用規約"}
        </button>
        <button type="button" onClick={() => setOpen("privacy")}>
          {"プライバシーポリシー"}
        </button>
        <button type="button" onClick={() => setOpen("contact")}>
          {"お問い合わせ"}
        </button>
        <button type="button" onClick={() => run(api.logout)}>
          {"ログアウト"}
        </button>
        <button type="button" className="danger" onClick={remove}>
          {"アカウントを削除"}
        </button>
      </div>
      {error && <span role="alert">{error}</span>}
      {open === "contact" && <ContactDialog onClose={() => setOpen(null)} />}
      {(open === "terms" || open === "privacy") && <LegalDialog kind={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

interface Loaded {
  questions: MyQuestion[];
  voted: VotedQuestion[];
  now: number;
}

export function MyPage({
  onSignedOut,
  asked,
  onAnswer,
  onAsk,
}: {
  onSignedOut: () => void;
  asked: boolean;
  onAnswer: () => void;
  onAsk: () => void;
}) {
  // 読めた時刻 (now) も一緒に持つ。残り時間はその時刻から数える (描くたびに時計を読まない)
  const [mine, setMine] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  // 一度でも読めたか。読み直しの失敗では、出ている一覧を消さない (alert は最初の読み込みの失敗だけ)
  const loaded = useRef(false);

  // この画面はマイページのタブを開くたびに描き直される (Home)。そのたびに両方を読む。
  // 失敗したら「もう一度」からも呼ぶ
  const load = useCallback(() => {
    Promise.all([api.mine(), api.voted()]).then(
      ([questions, voted]) => {
        loaded.current = true;
        setError(null);
        setMine({ questions, voted, now: Date.now() });
      },
      (e: unknown) => {
        if (!loaded.current) setError(friendly(e, "読み込めませんでした"));
      },
    );
  }, []);

  // 開いているあいだは 30 秒ごとに読み直し、票が増えるのが見える (docs/runbook.md)。
  // 画面が隠れているあいだは読まない。タブを移ると MyPage が消えて止まる
  useEffect(() => {
    load();
    const t = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      load();
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  // 聞いた直後の知らせ: どの状態でも最初に置く (体験の核「票を返すと自分のが先に回る」)
  const notice = asked && (
    <div className="notice" role="status">
      <p>{"聞きました。ほかの人に票を返すと、あなたの二択が先に回ります"}</p>
      <button type="button" className="go" onClick={onAnswer}>
        {"答えにいく"}
      </button>
    </div>
  );
  // 設定は一覧が読めなくても出す (ログアウト・削除はいつでもできる)
  const settings = <Settings onSignedOut={onSignedOut} />;
  if (error)
    return (
      <>
        {notice}
        <div className="mypage">
          <p role="alert">{error}</p>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              setError(null);
              load();
            }}
          >
            {"もう一度"}
          </button>
          {settings}
        </div>
      </>
    );
  if (mine === null)
    return (
      <>
        {notice}
        <div className="mypage">
          <p>{"読み込み中…"}</p>
          {settings}
        </div>
      </>
    );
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
      {notice}
      <div className="mypage">
        <h2>{"票を入れた二択"}</h2>
        <ul aria-label="票を入れた二択" className="asked voted">
          {mine.voted.map((q) => (
            <Voted key={q.id} q={q} />
          ))}
        </ul>
        <h2>{"聞いたこと"}</h2>
        <ul aria-label="聞いたこと" className="asked">
          {mine.questions.map((q) => (
            <li key={q.id} data-id={q.id}>
              <button type="button" className="mini" onClick={() => setOpenId(q.id)}>
                <span className="body">{q.body}</span>
                <span className="st">
                  <span className="meta">
                    {`${q.votesA + q.votesB} 人`}
                    {" · "}
                    {remaining(q.closesAt, mine.now)}
                  </span>
                  <span className="win">
                    <Lead q={q} />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {mine.questions.length === 0 && (
          <>
            <p className="none">{"まだ聞いていません"}</p>
            <button type="button" className="go" onClick={onAsk}>
              {"聞いてみる"}
            </button>
          </>
        )}
        {opened && (
          <ResultSheet
            key={opened.id}
            q={opened}
            onClose={() => setOpenId(null)}
            onDecided={(c) => decided(opened.id, c)}
            onDeleted={() => deleted(opened.id)}
          />
        )}
        {settings}
      </div>
    </>
  );
}
