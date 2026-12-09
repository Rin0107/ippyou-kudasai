// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// マイページの二択を押すと結果 (体験の核 3:「票の割合が見える。決めたら「こっちにした」で締められる」)。自分の二択はいつでも消せる。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, dialog, render, section, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const open = async (el: Element, id: string) => {
  await tab(el, "マイページ");
  await click(section(el, "マイページ")?.querySelector(`li[data-id="${id}"] button`));
  return dialog("結果") as HTMLElement;
};
const row = (d: Element, choice: "a" | "b") => d.querySelector(`[data-choice="${choice}"]`) as HTMLElement;

test("AC-1: 結果に問いと、A・B の割合と人数 (四捨五入の %)", async () => {
  const el = await render();
  const d = await open(el, "m1");
  expect(d.querySelector("h2")?.textContent).toBe("週末は海か山か");
  expect(row(d, "a").textContent).toContain("海");
  expect(row(d, "a").textContent).toContain("71%");
  expect(row(d, "a").textContent).toContain("12 人");
  expect(row(d, "b").textContent).toContain("29%");
  expect(row(d, "b").textContent).toContain("5 人");
});

test("AC-2: それぞれの「こっちにした」で decide を送り、「海にした」と出る。ほかの「こっちにした」は消える", async () => {
  const el = await render();
  const d = await open(el, "m1");
  await click(button(row(d, "a"), "こっちにした"));
  expect(w.calls).toContain('POST questions/m1/decide {"choice":"a"}');
  expect(d.textContent).toContain("海にした");
  expect(button(d, "こっちにした")).toBeUndefined();
});

test("AC-3: もう決めた二択は「伸ばすにした」と出て、「こっちにした」は出ない", async () => {
  const el = await render();
  const d = await open(el, "m2");
  expect(d.textContent).toContain("伸ばすにした");
  expect(button(d, "こっちにした")).toBeUndefined();
});

test("AC-4: 「この二択を消す」は確かめてから消し、一覧からも消える。止めれば消さない", async () => {
  const el = await render();
  let d = await open(el, "m3");
  vi.mocked(confirm).mockReturnValueOnce(false);
  await click(button(d, "この二択を消す"));
  expect(w.calls.some((c) => c.startsWith("DELETE questions/m3"))).toBe(false);
  d = dialog("結果") as HTMLElement;
  await click(button(d, "この二択を消す"));
  expect(w.calls).toContain("DELETE questions/m3");
  expect(dialog("結果")).toBeNull();
  expect(section(el, "マイページ")?.querySelector('li[data-id="m3"]')).toBeNull();
});

test("AC-5: 「閉じる」で結果を閉じる", async () => {
  const el = await render();
  const d = await open(el, "m1");
  await click(button(d, "閉じる"));
  expect(dialog("結果")).toBeNull();
});
