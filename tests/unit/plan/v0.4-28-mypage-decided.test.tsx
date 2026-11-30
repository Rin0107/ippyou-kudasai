// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 2 (2026-11-30): マイページの「聞いたこと」に、締めたあとも「〜にした」が出ない (票を入れた人の側には出る)。
// 「票を入れた二択」が 0 件のとき、見出しの下が空白だけになる。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { render, section, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const item = (el: Element, id: string) =>
  section(el, "マイページ")?.querySelector(`ul[aria-label="聞いたこと"] li[data-id="${id}"]`) as HTMLElement;

test("AC-1: 決めた二択 (m2 は B) の行に「伸ばすにした」(.decided.choice-b)。決めていない行には出ない", async () => {
  const el = await render();
  await tab(el, "マイページ");
  const d = item(el, "m2").querySelector(".decided") as HTMLElement;
  expect(d?.textContent).toBe("伸ばすにした");
  expect(d?.classList.contains("choice-b")).toBe(true);
  expect(item(el, "m1").querySelector(".decided")).toBeNull();
});

test("AC-2: 票を入れた二択が 0 件なら「まだ票を入れていません」", async () => {
  w.routes.voted = () => [200, { questions: [] }];
  const el = await render();
  await tab(el, "マイページ");
  expect(section(el, "マイページ")?.textContent).toContain("まだ票を入れていません");
});

test("AC-3: 票を入れた二択があるときは、その文を出さない", async () => {
  const el = await render();
  await tab(el, "マイページ");
  expect(section(el, "マイページ")?.textContent).not.toContain("まだ票を入れていません");
});
