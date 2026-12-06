// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 2 (2026-11-30): 端末の個人情報の検査は送るときだけで、メールアドレス入りの文でも「聞く」が押せて何も知らせない。
// 入力しているあいだに見つけたら、すぐ知らせ (role=alert) を出し、「聞く」を押せなくする。直したら消える。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, render, section, setup, tab, teardown, type, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const open = async () => {
  const el = await render();
  await tab(el, "聞く");
  return section(el, "聞く")?.querySelector("form") as HTMLFormElement;
};

test("AC-1: メールアドレスを打つと、押す前から「個人が分かることは書けません (メールアドレス)」が出て、聞く は押せない", async () => {
  const f = await open();
  await type(f.querySelector("#ask-body"), "yoru@example.com に送る?");
  await type(f.querySelector("#ask-a"), "送る");
  await type(f.querySelector("#ask-b"), "送らない");
  expect(f.querySelector('[role="alert"]')?.textContent).toBe(
    "個人が分かることは書けません (メールアドレス)",
  );
  expect((button(f, "聞く") as HTMLButtonElement).disabled).toBe(true);
  expect(w.calls.some((c) => c.startsWith("POST questions"))).toBe(false);
});

test("AC-2: A や B の欄でも同じく止める", async () => {
  const f = await open();
  await type(f.querySelector("#ask-body"), "どっちに連絡する?");
  await type(f.querySelector("#ask-a"), "yoru@example.com");
  await type(f.querySelector("#ask-b"), "電話");
  expect(f.querySelector('[role="alert"]')?.textContent).toBe(
    "個人が分かることは書けません (メールアドレス)",
  );
  expect((button(f, "聞く") as HTMLButtonElement).disabled).toBe(true);
});

test("AC-3: 直すと知らせが消え、聞く が押せる", async () => {
  const f = await open();
  await type(f.querySelector("#ask-body"), "yoru@example.com に送る?");
  await type(f.querySelector("#ask-a"), "送る");
  await type(f.querySelector("#ask-b"), "送らない");
  await type(f.querySelector("#ask-body"), "この LINE 送る?");
  expect(f.querySelector('[role="alert"]')).toBeNull();
  expect((button(f, "聞く") as HTMLButtonElement).disabled).toBe(false);
});
