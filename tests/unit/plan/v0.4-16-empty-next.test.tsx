// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (前の計画の #36 から引き継ぎ) (wk が sha256 で固定する。変えない)
// 空のときに行き止まりにしない。答えるに二択がなければ「聞いてみる」で聞くへ。マイページに聞いたことがなければ「まだ聞いていません」と「聞いてみる」。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const current = (el: Element) =>
  el.querySelector('nav[aria-label="画面"] [aria-current="page"]')?.textContent?.trim();

test("AC-1: 答えるに二択がないとき「聞いてみる」があり、押すと聞くの画面になる", async () => {
  w.routes.deck = () => [200, { questions: [] }];
  const el = await render();
  await click(button(section(el, "答える") as Element, "聞いてみる"));
  expect(current(el)).toBe("聞く");
  expect(section(el, "聞く")?.querySelector("form")).not.toBeNull();
});

test("AC-2: マイページの聞いたことが空なら「まだ聞いていません」と「聞いてみる」。押すと聞くの画面", async () => {
  w.routes.mine = () => [200, { questions: [] }];
  const el = await render();
  await tab(el, "マイページ");
  const s = section(el, "マイページ") as HTMLElement;
  expect(s.textContent).toContain("まだ聞いていません");
  await click(button(s, "聞いてみる"));
  expect(current(el)).toBe("聞く");
});

test("AC-3: 聞いたことがあるときは「まだ聞いていません」を出さない", async () => {
  const el = await render();
  await tab(el, "マイページ");
  expect(section(el, "マイページ")?.textContent).not.toContain("まだ聞いていません");
});
