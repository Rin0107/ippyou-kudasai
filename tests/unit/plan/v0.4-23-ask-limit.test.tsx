// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (前の計画の #44 から引き継ぎ) (wk が sha256 で固定する。変えない)
// 聞いている二択は 5 つまで (サーバーが 400 で止める)。止まったら、締めるか消せば聞けることと「マイページへ」を出す。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, tab, teardown, type, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

async function ask(el: Element) {
  await tab(el, "聞く");
  const f = section(el, "聞く")?.querySelector("form") as HTMLFormElement;
  const [body, a, b] = [...f.querySelectorAll('input:not([type="radio"])')];
  await type(body, "週末は海か山か");
  await type(a, "海");
  await type(b, "山");
  await click(button(f, "聞く"));
}

test("AC-1: 5 つまでで止まったら、理由の下に「マイページで締めるか消すと、また聞けます」と「マイページへ」", async () => {
  w.routes.questions = () => [400, { error: "聞いている二択は 5 つまで" }];
  const el = await render();
  await ask(el);
  const s = section(el, "聞く") as HTMLElement;
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("聞いている二択は 5 つまで");
  expect(s.textContent).toContain("マイページで締めるか消すと、また聞けます");
  await click(button(s, "マイページへ"));
  expect(el.querySelector('nav[aria-label="画面"] [aria-current="page"]')?.textContent?.trim()).toBe(
    "マイページ",
  );
});

test("AC-2: ほかの理由 (429) では「マイページへ」を出さない。入れた文は消さない", async () => {
  w.routes.questions = () => [429, { error: "少し待ってください" }];
  const el = await render();
  await ask(el);
  const s = section(el, "聞く") as HTMLElement;
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("少し待ってください");
  expect(button(s, "マイページへ")).toBeUndefined();
  expect((s.querySelector('input:not([type="radio"])') as HTMLInputElement).value).toBe("週末は海か山か");
});
