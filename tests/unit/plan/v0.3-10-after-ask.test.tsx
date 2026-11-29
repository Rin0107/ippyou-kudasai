// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 体験の核 2:「投げた人は、ほかの人の二択に票を返すと自分のが先に出る」。投げた直後に、それを伝えて答えるへ誘う。
// (投げたあとマイページに移るのは v0.2 の受け入れテストのまま)
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { button, click, render, section, setup, tab, teardown, type } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const LINE = "投げました。ほかの人の二択に票を返すと、あなたの二択が先に回ります";

async function ask(el: Element) {
  await tab(el, "聞く");
  const f = section(el, "聞く")?.querySelector("form") as HTMLFormElement;
  const [body, a, b] = [...f.querySelectorAll('input:not([type="radio"])')];
  await type(body, "週末は海か山か");
  await type(a, "海");
  await type(b, "山");
  await click(button(f, "聞く"));
}

test("AC-1: 聞いたあとのマイページに、[role=status] で「投げました。…先に回ります」と「答えにいく」", async () => {
  const el = await render();
  await ask(el);
  const s = section(el, "マイページ") as HTMLElement;
  expect(s.querySelector('[role="status"]')?.textContent).toContain(LINE);
  expect(button(s, "答えにいく")).toBeDefined();
});

test("AC-2: 「答えにいく」を押すと答えるの画面", async () => {
  const el = await render();
  await ask(el);
  await click(button(section(el, "マイページ") as Element, "答えにいく"));
  expect(el.querySelector('nav[aria-label="画面"] [aria-current="page"]')?.textContent?.trim()).toBe(
    "答える",
  );
  expect(section(el, "答える")?.querySelector("article.card")).not.toBeNull();
});

test("AC-3: 聞かずにマイページを開いたときは、その文を出さない", async () => {
  const el = await render();
  await tab(el, "マイページ");
  expect(section(el, "マイページ")?.textContent).not.toContain(LINE);
});
