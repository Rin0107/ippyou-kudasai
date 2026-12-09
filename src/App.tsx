// 画面の入口: ログインの前 (Welcome)・同意 (Agree)・本体 (Home) を切り替える。
import { useCallback, useEffect, useState } from "react";
import { Agree } from "./Agree";
import { api, ApiError } from "./client";
import { Home } from "./Home";
import { LegalDialog, type LegalKind } from "./Legal";
import { finishGoogle, startGoogle } from "./google";

function message(e: unknown): string {
  return e instanceof Error ? e.message : "失敗した";
}

type Screen = "loading" | "out" | { agree: number } | "home" | { failed: string };

export function App() {
  const [screen, setScreen] = useState<Screen>("loading");
  // ログインしたら同意した版を読む。今の版より古ければ同意の画面。
  // ログインが切れていれば (401) はじめの画面、それ以外の失敗は理由を出して止まる
  const signedIn = useCallback(() => {
    api.profile().then(
      (p) => setScreen(p.agreedVersion < p.termsVersion ? { agree: p.termsVersion } : "home"),
      (e: unknown) =>
        setScreen(
          e instanceof ApiError && e.status === 401
            ? "out"
            : { failed: "読み込めませんでした。通信を確かめて、ページを読み込み直してください" },
        ),
    );
  }, []);
  const [loginError, setLoginError] = useState("");
  useEffect(() => {
    const check = () => api.me().then(signedIn, () => setScreen("out"));
    // Google から戻ったところなら、先にログインを済ませる
    finishGoogle().then(check, (e: unknown) => {
      setLoginError(message(e));
      void check();
    });
  }, [signedIn]);
  if (screen === "loading") return <main aria-busy="true" />;
  if (typeof screen === "object" && "failed" in screen)
    return (
      <main>
        <h1>一票ください</h1>
        <p role="alert">{screen.failed}</p>
      </main>
    );
  if (screen === "out") return <Welcome initialError={loginError} />;
  if (screen === "home") return <Home onSignedOut={() => setScreen("out")} />;
  return <Agree termsVersion={screen.agree} onAgreed={() => setScreen("home")} />;
}

function Welcome({ initialError }: { initialError: string }) {
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  const [legal, setLegal] = useState<LegalKind | null>(null);
  const google = () => {
    setError("");
    setBusy(true);
    startGoogle().catch((e: unknown) => {
      setError(message(e));
      setBusy(false);
    });
  };
  return (
    <main className="welcome">
      <h1>一票ください</h1>
      <p className="lead">迷った二択に、知らない誰かが数分で票をくれる</p>
      {/* 何のアプリかが一目で分かる、押せない見本のカード (読み上げには出さない) */}
      <div className="card sample" aria-hidden="true">
        <h2>黒のコートか、紺のコートか</h2>
        <span className="ago">3 分前</span>
        <div className="option">
          <div className="opt" data-choice="a">
            <span className="fill" style={{ width: "43%" }} />黒
          </div>
          <span className="pct">43%</span>
        </div>
        <div className="option">
          <div className="opt mine" data-choice="b">
            <span className="fill" style={{ width: "57%" }} />紺
          </div>
          <span className="pct">57%</span>
        </div>
      </div>
      <p>ログインは Google だけ。パスワードはなく、メールアドレスも名前も受け取りません。</p>
      {/* ログインは Google だけ (持ち主の決定 2026-12-09)。はじめての人も前からの人も同じボタン */}
      <button type="button" className="go" disabled={busy} onClick={google}>
        Google ではじめる
      </button>
      {error && <p role="alert">{error}</p>}
      <nav aria-label="規約">
        <button type="button" className="link" onClick={() => setLegal("terms")}>
          利用規約
        </button>
        <button type="button" className="link" onClick={() => setLegal("privacy")}>
          プライバシーポリシー
        </button>
      </nav>
      {legal && <LegalDialog kind={legal} onClose={() => setLegal(null)} />}
    </main>
  );
}
