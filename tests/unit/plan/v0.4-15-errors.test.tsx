// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (前の計画の #35 から引き継ぎ) (wk が sha256 で固定する。変えない)
// 評価 1 (2026-11-29): エラーの文が「見つからない」だけで、空の状態のように見えて何が起きたか分からない。
// 道がない・サーバーが壊れた (404・5xx) は「読み込めませんでした」と、もう一度読むボタン。
// 人に伝える理由がある失敗 (400・403・409・429) はサーバーの文をそのまま。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, tab, teardown, type World } from "./app-harness";
import { friendly, ApiError } from "../../../src/client";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

test("AC-1: friendly(e, fallback): 404・5xx・ApiError でないものは fallback、400・403・409・429 はサーバーの文", () => {
  expect(friendly(new ApiError(404, "見つからない"), "読み込めませんでした")).toBe("読み込めませんでした");
  expect(friendly(new ApiError(500, "壊れた"), "読み込めませんでした")).toBe("読み込めませんでした");
  expect(friendly(new TypeError("Failed to fetch"), "送れませんでした")).toBe("送れませんでした");
  for (const s of [400, 403, 409, 429])
    expect(friendly(new ApiError(s, "少し待ってください"), "x")).toBe("少し待ってください");
});

test("AC-2: 答える: deck が 404 なら「読み込めませんでした」(「見つからない」は出さない)。「もう一度さがす」で読み直す", async () => {
  w.routes.deck = () => [404, { error: "見つからない" }];
  const el = await render();
  const s = section(el, "答える") as HTMLElement;
  expect(s.querySelector('[role="alert"]')?.textContent).toContain("読み込めませんでした");
  expect(s.textContent).not.toContain("見つからない");
  const before = w.calls.filter((c) => c === "GET deck").length;
  await click(button(s, "もう一度さがす"));
  expect(w.calls.filter((c) => c === "GET deck").length).toBe(before + 1);
});

test("AC-3: 答える: 票が 404 (締め切られた・消えた) なら「この二択はもう締め切られました」", async () => {
  w.routes["questions/d1/vote"] = () => [404, { error: "見つからない" }];
  const el = await render();
  const c = section(el, "答える")?.querySelector('article.card[data-id="d1"]') as HTMLElement;
  await click(button(c, "黒"));
  const again = section(el, "答える")?.querySelector('article.card[data-id="d1"]') as HTMLElement;
  expect(again.querySelector('[role="alert"]')?.textContent).toBe("この二択はもう締め切られました");
});

test("AC-4: マイページ: mine が 500 なら「読み込めませんでした」と「もう一度」。押すと mine と voted を読み直す", async () => {
  w.routes.mine = () => [500, { error: "壊れた" }];
  const el = await render();
  await tab(el, "マイページ");
  const s = section(el, "マイページ") as HTMLElement;
  expect(s.querySelector('[role="alert"]')?.textContent).toContain("読み込めませんでした");
  expect(s.textContent).not.toContain("壊れた");
  w.routes.mine = () => [200, { questions: [] }];
  const before = w.calls.filter((c) => c === "GET mine").length;
  await click(button(s, "もう一度"));
  expect(w.calls.filter((c) => c === "GET mine").length).toBe(before + 1);
  expect(s.querySelector('ul[aria-label="聞いたこと"]')).not.toBeNull();
});
