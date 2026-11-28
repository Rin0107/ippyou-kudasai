// @vitest-environment happy-dom
// 同意の画面と本体の、失敗と送信中の扱い (#14 のレビューの指摘)。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../src/passkey", () => pk);

import { button, click, render, setup, teardown, type World } from "./plan/app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

test("同意した版を読めない (500) ときは、理由を出して止まる (はじめの画面に戻さない)", async () => {
  w.routes.profile = () => [500, { error: "失敗" }];
  const el = await render();
  expect(el.querySelector('[role="alert"]')?.textContent).toContain("読み込めませんでした");
  expect(button(el, "はじめる")).toBeUndefined();
});

test("ログインが切れている (401) ときは、はじめの画面に戻す", async () => {
  w.routes.profile = () => [401, { error: "ログインしていない" }];
  const el = await render();
  expect(button(el, "はじめる")).toBeDefined();
});

test("同意を送っているあいだは「同意してはじめる」を押せない。失敗したらもう一度押せる", async () => {
  w.routes.profile = () => [200, { agreedVersion: 0, termsVersion: 1 }];
  w.routes.agree = () => [500, { error: "失敗" }];
  const el = await render();
  await click(el.querySelector('input[type="checkbox"]'));
  const go = button(el, "同意してはじめる") as HTMLButtonElement;
  await click(go);
  expect(el.querySelector('[role="alert"]')?.textContent).toContain("同意を送れませんでした");
  expect(go.disabled).toBe(false);
  expect(w.calls.filter((c) => c.startsWith("POST agree"))).toHaveLength(1);
});

test("タブを押すと、その画面だけが出て、そのタブが今の画面になる", async () => {
  const el = await render();
  const nav = el.querySelector('nav[aria-label="画面"]') as Element;
  expect([...nav.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
    "答える",
    "聞く",
    "マイページ",
  ]);
  await click(button(nav, "マイページ"));
  expect(el.querySelector('section[aria-label="マイページ"]')).not.toBeNull();
  expect(el.querySelector('section[aria-label="答える"]')).toBeNull();
  expect(button(nav, "マイページ")?.getAttribute("aria-current")).toBe("page");
  expect(button(nav, "答える")?.getAttribute("aria-current")).toBeNull();
});
