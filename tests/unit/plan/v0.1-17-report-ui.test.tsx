// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 荒らし対策 (idea.md ## 守り): 答えるのカードの「その他」から通報。通報したカードはすぐ消える。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const card = (el: Element, id: string) =>
  section(el, "答える")?.querySelector(`article.card[data-id="${id}"]`) as HTMLElement | null;
const menu = () => document.querySelector('[role="menu"][aria-label="カードのメニュー"]');

test("AC-1: カードの「その他」(⋯) で小さなメニューに「通報する」", async () => {
  const el = await render();
  const more = button(card(el, "d2") as Element, "その他");
  expect(more?.textContent?.trim()).toBe("⋯");
  await click(more);
  expect(
    [...(menu()?.querySelectorAll('[role="menuitem"]') ?? [])].map((b) => b.textContent?.trim()),
  ).toEqual(["通報する"]);
});

test("AC-2: 確かめてから通報を送り、そのカードは消える。止めれば送らない", async () => {
  const el = await render();
  vi.mocked(confirm).mockReturnValueOnce(false);
  await click(button(card(el, "d2") as Element, "その他"));
  await click(menu()?.querySelector('[role="menuitem"]'));
  expect(w.calls.some((c) => c.startsWith("POST questions/d2/report"))).toBe(false);
  await click(button(card(el, "d2") as Element, "その他"));
  await click(menu()?.querySelector('[role="menuitem"]'));
  expect(w.calls.some((c) => c.startsWith("POST questions/d2/report"))).toBe(true);
  expect(card(el, "d2")).toBeNull();
  expect(card(el, "d1")).not.toBeNull();
});
