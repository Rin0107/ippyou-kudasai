// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (前の計画の #39 から引き継ぎ) (wk が sha256 で固定する。変えない)
// 読み上げでも結果が伝わる: 票を入れたら、カードの [role="status"] (aria-live) に「黒 75%・紺 25%・4 人」。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const card = (el: Element, id: string) =>
  section(el, "答える")?.querySelector(`article.card[data-id="${id}"]`) as HTMLElement;

test("AC-1: 押す前から、各カードに空の [role=status][aria-live=polite] がある", async () => {
  const el = await render();
  const s = card(el, "d1").querySelector('[role="status"]');
  expect(s?.getAttribute("aria-live")).toBe("polite");
  expect(s?.textContent).toBe("");
});

test("AC-2: 押すと「黒 75%・紺 25%・4 人」が入る", async () => {
  const el = await render();
  await click(button(card(el, "d1"), "黒"));
  expect(card(el, "d1").querySelector('[role="status"]')?.textContent).toBe("黒 75%・紺 25%・4 人");
});

test("AC-3: 選択肢のボタンの読み上げ名は「A: 黒」「B: 紺」(aria-label)", async () => {
  const el = await render();
  const bs = [...card(el, "d1").querySelectorAll("button[data-choice]")].map((b) =>
    b.getAttribute("aria-label"),
  );
  expect(bs).toEqual(["A: 黒", "B: 紺"]);
});
