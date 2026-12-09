// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (前の計画の #40 から引き継ぎ) (wk が sha256 で固定する。変えない)
// 次々と一票を返せる: 票を入れたカードに「次へ」。押すと次のカードへ滑らかに動く (スワイプでも行ける。ボタンは手がかり)。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, teardown } from "./app-harness";

const scrolled: { id: string | undefined; opts: unknown }[] = [];
beforeEach(() => {
  setup();
  scrolled.length = 0;
  Element.prototype.scrollIntoView = function (this: Element, opts?: unknown) {
    scrolled.push({ id: (this as HTMLElement).dataset?.id, opts });
  };
});
afterEach(teardown);

const card = (el: Element, id: string) =>
  section(el, "答える")?.querySelector(`article.card[data-id="${id}"]`) as HTMLElement;

test("AC-1: 票を入れる前のカードに「次へ」はない", async () => {
  const el = await render();
  expect(button(card(el, "d1"), "次へ")).toBeUndefined();
});

test('AC-2: 票を入れると「次へ」。押すと次のカード (d2) を scrollIntoView({ behavior: "smooth", block: "start" })', async () => {
  const el = await render();
  await click(button(card(el, "d1"), "黒"));
  await click(button(card(el, "d1"), "次へ"));
  expect(scrolled).toEqual([{ id: "d2", opts: { behavior: "smooth", block: "start" } }]);
});

test("AC-3: 最後のカードには「次へ」を出さない", async () => {
  const el = await render();
  await click(button(card(el, "d3"), "ラーメン"));
  expect(button(card(el, "d3"), "次へ")).toBeUndefined();
});
