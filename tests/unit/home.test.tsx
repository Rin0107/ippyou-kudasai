// @vitest-environment happy-dom
// 同意の画面と本体の、失敗と送信中の扱い (#14 のレビューの指摘)。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../src/google", () => pk);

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
  expect(button(el, "Google ではじめる")).toBeUndefined();
});

test("ログインが切れている (401) ときは、はじめの画面に戻す", async () => {
  w.routes.profile = () => [401, { error: "ログインしていない" }];
  const el = await render();
  expect(button(el, "Google ではじめる")).toBeDefined();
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

test("はじめの画面は「Google ではじめる」だけ。押すと Google の画面へ移り、押しているあいだは押せない", async () => {
  w.routes.me = () => [401, { error: "ログインしていない" }];
  pk.startGoogle.mockReturnValueOnce(new Promise(() => {}));
  const el = await render();
  expect(el.textContent).not.toContain("パスキー");
  await click(button(el, "Google ではじめる"));
  expect(pk.startGoogle).toHaveBeenCalledTimes(1);
  expect((button(el, "Google ではじめる") as HTMLButtonElement).disabled).toBe(true);
});

test("Google の画面へ移れなければ理由を出し、もう一度押せる", async () => {
  w.routes.me = () => [401, { error: "ログインしていない" }];
  pk.startGoogle.mockRejectedValueOnce(new Error("Google のログインの準備ができていない"));
  const el = await render();
  await click(button(el, "Google ではじめる"));
  expect(el.querySelector('[role="alert"]')?.textContent).toBe("Google のログインの準備ができていない");
  expect((button(el, "Google ではじめる") as HTMLButtonElement).disabled).toBe(false);
  pk.startGoogle.mockRejectedValueOnce("x");
  await click(button(el, "Google ではじめる"));
  expect(el.querySelector('[role="alert"]')?.textContent).toBe("失敗した");
});

test("Google から戻ったら先にログインを済ませる。失敗したら、はじめの画面に理由を出す", async () => {
  pk.finishGoogle.mockResolvedValueOnce(true);
  await render();
  expect(pk.finishGoogle).toHaveBeenCalled();
  document.body.replaceChildren();
  w.routes.me = () => [401, { error: "ログインしていない" }];
  pk.finishGoogle.mockRejectedValueOnce(new Error("Google でのログインを確かめられない"));
  const el = await render();
  expect(el.querySelector('[role="alert"]')?.textContent).toBe("Google でのログインを確かめられない");
});
