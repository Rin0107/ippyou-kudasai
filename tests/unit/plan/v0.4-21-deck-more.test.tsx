// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (前の計画の #42 から引き継ぎ) (wk が sha256 で固定する。変えない)
// わくわくポイント:「暇なときは他人の迷いに次々と一票を返せる」。最後のカードに票を入れたら deck を読み直し、新しい二択を後ろに足す (同じ ID は足さない)。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, DECK, NOW, render, section, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const ids = (el: Element) =>
  [...(section(el, "答える")?.querySelectorAll("article.card") ?? [])].map(
    (c) => (c as HTMLElement).dataset.id,
  );
const card = (el: Element, id: string) =>
  section(el, "答える")?.querySelector(`article.card[data-id="${id}"]`) as HTMLElement;

const D4 = {
  id: "d4",
  body: "映画か読書か",
  a: "映画",
  b: "読書",
  closesAt: NOW + 3_600_000,
  createdAt: NOW,
};

test("AC-1: 最後のカードに票を入れると deck を読み直し、新しい二択だけを後ろに足す", async () => {
  const el = await render();
  w.routes.deck = () => [200, { questions: [DECK[2], D4] }];
  const before = w.calls.filter((c) => c === "GET deck").length;
  await click(button(card(el, "d3"), "ラーメン"));
  expect(w.calls.filter((c) => c === "GET deck").length).toBe(before + 1);
  expect(ids(el)).toEqual(["d1", "d2", "d3", "d4"]);
});

test("AC-2: 最後でないカードに票を入れても deck は読み直さない", async () => {
  const el = await render();
  const before = w.calls.filter((c) => c === "GET deck").length;
  await click(button(card(el, "d1"), "黒"));
  expect(w.calls.filter((c) => c === "GET deck").length).toBe(before);
});

test("AC-3: 読み直しても新しい二択がなければ、カードはそのまま (票を入れたカードの割合も消えない)", async () => {
  const el = await render();
  w.routes.deck = () => [200, { questions: [] }];
  await click(button(card(el, "d3"), "カレー"));
  expect(ids(el)).toEqual(["d1", "d2", "d3"]);
  expect(card(el, "d3").textContent).toContain("4 人");
});
