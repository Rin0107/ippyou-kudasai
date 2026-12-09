// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: 見本にない「はじめの画面」も、見本 (案 C) の部品で作る。
// 2026-12-09 ログインは Google だけ: 「Google ではじめる」は主のボタン .go (パスキーでログインはない)、規約とポリシーは文字だけの .link。
// 何のアプリかが一目で分かるよう、見本のカードを 1 枚 (押せない見本、aria-hidden) 置く。
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rules } from "./v0.4-css";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, render, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
  w.routes.me = () => [401, { error: "ログインしていない" }];
});
afterEach(teardown);

test("AC-1: Google ではじめる は .go、パスキーでログインはない、利用規約・プライバシーポリシー は .link", async () => {
  const el = await render();
  expect(button(el, "Google ではじめる")?.classList.contains("go")).toBe(true);
  expect(button(el, "パスキーでログイン")).toBeUndefined();
  expect(button(el, "利用規約")?.classList.contains("link")).toBe(true);
  expect(button(el, "プライバシーポリシー")?.classList.contains("link")).toBe(true);
});

test("AC-2: 見本のカードが 1 枚ある (問い「黒のコートか、紺のコートか」、A 黒・B 紺)。読み上げには出さない", async () => {
  const el = await render();
  const sample = el.querySelector(".card.sample") as HTMLElement;
  expect(sample).not.toBeNull();
  expect(sample.getAttribute("aria-hidden")).toBe("true");
  expect(sample.textContent).toContain("黒のコートか、紺のコートか");
  expect(sample.querySelector('[data-choice="a"]')?.textContent).toContain("黒");
  expect(sample.querySelector('[data-choice="b"]')?.textContent).toContain("紺");
  expect(sample.querySelectorAll("button").length).toBe(0);
});

test("AC-3: はじめの画面 (main.welcome) は縦に並べ、見本のカードは高さを持たない (.card.sample は height: auto)", async () => {
  const el = await render();
  expect(el.querySelector("main.welcome")).not.toBeNull();
  expect(rules(".welcome")).toMatch(/display: (grid|flex)/);
  expect(rules(".card.sample")).toMatch(/height: auto/);
});
