// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 1 (2026-11-29): 画面は deck・vote・mine などを呼ぶのに、サーバーに道がなく本番で全部 404 だった。
// 画面の api の関数が呼ぶ道は、全部サーバー (ROUTES か index.ts の道) にあることを確かめる。
// あわせて、雛形から来た天気・おすすめ・写真の縮小・服とコーデを画面の側から片付ける (外への通信もしない)。
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { api } from "../../../src/client";
import { routeKey, ROUTES } from "../../../src/worker/api";

afterEach(() => vi.unstubAllGlobals());

/** index.ts が ROUTES の前に受け持つ道 (ログイン・ログアウト・アカウント) */
// 2026-12-09: Google のログインにして、index.ts に GET auth/google (Google がつながっているか) が増えた
const OUTSIDE = new Set(["GET me", "POST auth/:id", "GET auth/:id", "DELETE account"]);

test("AC-1: api の関数が呼ぶ道は、どれもサーバーにある (404 にならない)", async () => {
  const seen: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: { method?: string }) => {
      seen.push(routeKey(init?.method ?? "GET", url.replace(/^\/api\//, "").split("?")[0] as string) ?? url);
      return new Response("{}", { status: 500 });
    }),
  );
  const fns = Object.entries(api).filter(([, f]) => typeof f === "function") as [
    string,
    (...a: unknown[]) => unknown,
  ][];
  for (const [, f] of fns) {
    try {
      await f("q1", "a");
    } catch {
      // 答えは見ない (呼んだ道だけを見る)
    }
  }
  expect(seen.length).toBeGreaterThanOrEqual(10);
  const missing = seen.filter((k) => !ROUTES.has(k) && !OUTSIDE.has(k));
  expect(missing).toEqual([]);
});

test("AC-2: 天気・おすすめ・写真の縮小のコードはない", () => {
  for (const f of ["src/weather.ts", "src/recommend.ts", "src/shrink.ts"])
    expect(existsSync(f), f).toBe(false);
});

test("AC-3: 画面のコード (src/ の worker の外) に、天気・服・コーデ・写真が残っていない", () => {
  const files = readdirSync("src", { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && /\.tsx?$/.test(d.name) && !d.parentPath.includes("worker"))
    .map((d) => `${d.parentPath}/${d.name}`);
  for (const f of files)
    expect(readFileSync(f, "utf8"), f).not.toMatch(/open-meteo|weather|clothes|outfit|warmth|photo/i);
});

test("AC-4: DATA.md に天気の通信と市の保存が残っていない", () => {
  const data = readFileSync("DATA.md", "utf8");
  for (const word of ["api.open-meteo.com", "ippyou-kudasai:city"]) expect(data, word).not.toContain(word);
});
