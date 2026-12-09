// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (前の計画の #43 から引き継ぎ) (wk が sha256 で固定する。変えない)
// 通報したら、カードを外すだけでなく「通報しました。この二択はもう出ません」と伝える (黙って消えると、壊れたように見える)。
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

async function report(el: Element, id: string) {
  const c = card(el, id) as HTMLElement;
  await click(button(c, "その他"));
  await click(c.querySelector('[role="menuitem"]'));
}

test("AC-1: 通報すると、そのカードが消え、答えるの画面の [role=status] に「通報しました。この二択はもう出ません」", async () => {
  const el = await render();
  await report(el, "d1");
  expect(w.calls).toContain("POST questions/d1/report");
  expect(card(el, "d1")).toBeNull();
  expect(section(el, "答える")?.querySelector('[role="status"].notice')?.textContent).toBe(
    "通報しました。この二択はもう出ません",
  );
});

test("AC-2: 通報する前は、その知らせ (.notice) は空", async () => {
  const el = await render();
  expect(section(el, "答える")?.querySelector('[role="status"].notice')?.textContent ?? "").toBe("");
});

test("AC-3: 最後のカードを通報して 0 枚になっても、知らせは出たまま (空の画面と一緒に)", async () => {
  w.routes.deck = () => [
    200,
    { questions: [{ id: "d1", body: "黒か紺か", a: "黒", b: "紺", closesAt: 9e15, createdAt: 0 }] },
  ];
  const el = await render();
  await report(el, "d1");
  const s = section(el, "答える") as HTMLElement;
  expect(s.textContent).toContain("いまは二択がありません");
  expect(s.querySelector('[role="status"].notice')?.textContent).toBe("通報しました。この二択はもう出ません");
});
