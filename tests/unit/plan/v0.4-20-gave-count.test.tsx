// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (前の計画の #41 から引き継ぎ) (wk が sha256 で固定する。変えない)
// 体験の核 2:「票を返すと自分のが先に出る」を、答えるの画面で見せる。開いてから返した票の数 (端末にもサーバーにも残さない、画面の中だけ)。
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
  section(el, "答える")?.querySelector(`article.card[data-id="${id}"]`) as HTMLElement;
const line = (el: Element) => section(el, "答える")?.querySelector("p.gave")?.textContent;

test("AC-1: まだ返していないときは「票を返すと、あなたの二択が先に回ります」", async () => {
  const el = await render();
  expect(line(el)).toBe("票を返すと、あなたの二択が先に回ります");
});

test("AC-2: 票を返すたびに「N 票返しました。あなたの二択が先に回ります」", async () => {
  const el = await render();
  await click(button(card(el, "d1"), "黒"));
  expect(line(el)).toBe("1 票返しました。あなたの二択が先に回ります");
  await click(button(card(el, "d2"), "送る"));
  expect(line(el)).toBe("2 票返しました。あなたの二択が先に回ります");
});

test("AC-3: 票が失敗したら (409) 数えない。数は端末に残さない", async () => {
  w.routes["questions/d2/vote"] = () => [409, { error: "もう票を入れました" }];
  const el = await render();
  await click(button(card(el, "d1"), "黒"));
  await click(button(card(el, "d2"), "送る"));
  expect(line(el)).toBe("1 票返しました。あなたの二択が先に回ります");
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
});
