// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 1 (2026-11-29): 聞くの入力欄に見える見出しも placeholder もなく、3 つの空の枠のどれが問いで、どれが A・B か分からない。
// 体験の核 1:「二択を 10 秒で投げられる」。見出し・例・残りの字数を出す。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { render, section, setup, tab, teardown, type } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const form = async () => {
  const el = await render();
  await tab(el, "聞く");
  return section(el, "聞く") as HTMLElement;
};

test("AC-1: 3 つの入力欄に、見える <label> (for と id でつなぐ) 「迷っていること」「A」「B」が付く", async () => {
  const f = await form();
  const inputs = [...f.querySelectorAll('input:not([type="radio"])')] as HTMLInputElement[];
  expect(inputs).toHaveLength(3);
  const labels = inputs.map((i) => f.querySelector(`label[for="${i.id}"]`)?.textContent?.trim());
  expect(inputs.every((i) => i.id !== "")).toBe(true);
  expect(labels).toEqual(["迷っていること", "A", "B"]);
});

test("AC-2: 例の文 (placeholder): 「黒のコートか、紺のコートか」「黒」「紺」", async () => {
  const f = await form();
  const inputs = [...f.querySelectorAll('input:not([type="radio"])')] as HTMLInputElement[];
  expect(inputs.map((i) => i.placeholder)).toEqual(["黒のコートか、紺のコートか", "黒", "紺"]);
});

test("AC-3: 迷っていることの残りの字数 (「あと N 字」) を出し、入れるたびに変わる", async () => {
  const f = await form();
  const body = f.querySelector('input:not([type="radio"])') as HTMLInputElement;
  expect(f.textContent).toContain("あと 30 字");
  await type(body, "週末は海か山か");
  expect(f.textContent).toContain("あと 23 字");
});
