// @vitest-environment happy-dom
// 答えるの画面 (src/Deck.tsx) の細かいところ: 経過時間の境目・B の割合・読み込みの失敗・票の通信の失敗。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../src/passkey", () => pk);

import { ago } from "../../src/Deck";
import { button, click, HOUR, NOW, render, section, setup, teardown, type World } from "./plan/app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const card = (el: Element, id: string) =>
  section(el, "答える")?.querySelector(`article.card[data-id="${id}"]`) as HTMLElement;

test("経過時間: 1 分未満は「いま」、59 分は「59 分前」、60 分は「1 時間前」、切り捨て", () => {
  expect(ago(NOW, NOW)).toBe("いま");
  expect(ago(NOW - 59_999, NOW)).toBe("いま");
  expect(ago(NOW - 60_000, NOW)).toBe("1 分前");
  expect(ago(NOW - 59 * 60_000 - 59_999, NOW)).toBe("59 分前");
  expect(ago(NOW - HOUR, NOW)).toBe("1 時間前");
  expect(ago(NOW - 24 * HOUR + 1, NOW)).toBe("23 時間前");
});

test("B を押すと B が押された印になり、A と B の割合は足して 100%", async () => {
  w.routes["questions/d2/vote"] = () => [200, { a: 1, b: 2 }];
  const el = await render();
  await click(button(card(el, "d2"), "送らない"));
  const c = card(el, "d2");
  expect(w.calls).toContain('POST questions/d2/vote {"choice":"b"}');
  expect([...c.querySelectorAll(".pct")].map((p) => p.textContent)).toEqual(["33%", "67%"]);
  expect(c.textContent).toContain("3 人");
  expect(c.querySelector('[aria-pressed="true"]')?.textContent).toBe("送らない");
  expect(c.querySelector('[aria-pressed="false"]')?.textContent).toBe("送る");
});

test("票がまだ 0 なら 0% と 0 人 (0 で割らない)", async () => {
  w.routes["questions/d1/vote"] = () => [200, { a: 0, b: 0 }];
  const el = await render();
  await click(button(card(el, "d1"), "黒"));
  expect([...card(el, "d1").querySelectorAll(".pct")].map((p) => p.textContent)).toEqual(["0%", "0%"]);
  expect(card(el, "d1").textContent).toContain("0 人");
});

test("票の通信そのものが失敗したら、カードに「票を送れませんでした」と出て、もう一度押せる", async () => {
  w.routes["questions/d1/vote"] = () => {
    throw new TypeError("network");
  };
  const el = await render();
  await click(button(card(el, "d1"), "黒"));
  const c = card(el, "d1");
  expect(c.querySelector('[role="alert"]')?.textContent).toBe("票を送れませんでした");
  expect((button(c, "黒") as HTMLButtonElement).disabled).toBe(false);
});

test("deck を読めなければサーバーの文を出し、「もう一度さがす」で読み直せる", async () => {
  w.routes.deck = () => [500, { error: "いまは読めません" }];
  const el = await render();
  const s = section(el, "答える") as HTMLElement;
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("いまは読めません");
  w.routes.deck = () => [200, { questions: [] }];
  await click(button(s, "もう一度さがす"));
  expect(s.textContent).toContain("いまは二択がありません");
});

test("deck の通信そのものが失敗したら「読み込めませんでした」", async () => {
  w.routes.deck = () => {
    throw new TypeError("network");
  };
  const el = await render();
  expect(section(el, "答える")?.querySelector('[role="alert"]')?.textContent).toBe("読み込めませんでした");
});
