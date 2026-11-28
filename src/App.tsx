// 画面の入口: ログインの前 (Welcome)・同意 (Agree)・本体 (Home) を切り替える。
import { useCallback, useEffect, useState } from "react";
import { Agree } from "./Agree";
import { api, ApiError } from "./client";
import { Home } from "./Home";
import { LegalDialog, type LegalKind } from "./Legal";
import { login, register } from "./passkey";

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
  useEffect(() => {
    api.me().then(signedIn, () => setScreen("out"));
  }, [signedIn]);
  if (screen === "loading") return <main aria-busy="true" />;
  if (typeof screen === "object" && "failed" in screen)
    return (
      <main>
        <h1>{"ippyou-kudasai"}</h1>
        <p role="alert">{screen.failed}</p>
      </main>
    );
  if (screen === "out") return <Welcome onIn={signedIn} />;
  if (screen === "home") return <Home onSignedOut={() => setScreen("out")} />;
  return <Agree termsVersion={screen.agree} onAgreed={() => setScreen("home")} />;
}

function Welcome({ onIn }: { onIn: () => void }) {
  const [error, setError] = useState("");
  const [legal, setLegal] = useState<LegalKind | null>(null);
  const run = (f: () => Promise<void>) => () => {
    setError("");
    f().then(onIn, (e: unknown) => setError(message(e)));
  };
  return (
    <main>
      <h1>{"ippyou-kudasai"}</h1>
      {/* prettier-ignore */}
      <p data-testid="goal">{"規約に同意してパスキーで始め、迷った二択を 10 秒で投げられる。ほかの人の二択に 1 枚ずつスワイプで票を返すと自分の二択が先に回り、票の割合を見て「こっちにした」で締められる"}</p>
      <p>ログインはパスキーだけ。パスワードもメールアドレスも要りません。</p>
      {/* パスキーに名前を付けさせない (持ち主の指定、2026-11-26)。端末の一覧にはアプリの名前で出る */}
      <button type="button" onClick={run(() => register("ippyou-kudasai"))}>
        はじめる
      </button>
      <button type="button" onClick={run(login)}>
        パスキーでログイン
      </button>
      {error && <p role="alert">{error}</p>}
      <nav aria-label="規約">
        <button type="button" onClick={() => setLegal("terms")}>
          利用規約
        </button>
        <button type="button" onClick={() => setLegal("privacy")}>
          プライバシーポリシー
        </button>
      </nav>
      {legal && <LegalDialog kind={legal} onClose={() => setLegal(null)} />}
    </main>
  );
}
