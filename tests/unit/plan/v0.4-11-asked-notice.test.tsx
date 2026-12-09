// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 前の計画の #37・わくわくの核「票を返すと自分のが先に回る」が、聞いた人に伝わっていない。
// 聞けたらマイページへ移り、上に知らせ (.notice) 「聞きました。ほかの人に票を返すと、あなたの二択が先に回ります」と
// 主のボタン「答えにいく」。押すと答えるの画面へ。ほかのタブへ移ったら知らせは消える。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, tab, teardown, type } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const ask = async () => {
  const el = await render();
  await tab(el, "聞く");
  const f = section(el, "聞く")?.querySelector("form") as HTMLFormElement;
  await type(f.querySelector("#ask-body"), "海か山か");
  await type(f.querySelector("#ask-a"), "海");
  await type(f.querySelector("#ask-b"), "山");
  await click(button(f, "聞く"));
  return el;
};

const TEXT = "聞きました。ほかの人に票を返すと、あなたの二択が先に回ります";

test("AC-1: 聞けたらマイページの上に知らせ (.notice、role=status) と「答えにいく」(.go)", async () => {
  const el = await ask();
  const page = section(el, "マイページ") as HTMLElement;
  const n = page.querySelector('.notice[role="status"]') as HTMLElement;
  expect(n?.textContent).toContain(TEXT);
  expect(button(n, "答えにいく")?.classList.contains("go")).toBe(true);
  expect(page.firstElementChild).toBe(n);
});

test("AC-2: 「答えにいく」で答えるの画面へ", async () => {
  const el = await ask();
  await click(button(section(el, "マイページ") as HTMLElement, "答えにいく"));
  expect(section(el, "答える")).not.toBeNull();
});

test("AC-3: 知らせは聞いた直後だけ。ほかのタブへ行って戻ると出ない。ただマイページを開いても出ない", async () => {
  const el = await ask();
  await tab(el, "答える");
  await tab(el, "マイページ");
  expect(section(el, "マイページ")?.textContent).not.toContain(TEXT);
});
