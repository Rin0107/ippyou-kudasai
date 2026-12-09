// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 答える (体験の核 2)。持ち主:「Youtubeのショート動画や、Ticktokみたいに、一枚ずつスライドのUXにして」「回答側で理由はいらない」。
// 1 画面に 1 枚のカード (scroll-snap で 1 枚ずつ止まる)。押すだけ。カードの補足は経過時間だけ。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { readFileSync } from "node:fs";
import { button, click, render, section, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const cards = (el: Element) =>
  [...(section(el, "答える")?.querySelectorAll("article.card") ?? [])] as HTMLElement[];
const card = (el: Element, id: string) => cards(el).find((c) => c.dataset.id === id) as HTMLElement;

test("AC-1: deck の二択が 1 つずつカード (article.card[data-id]) になる。問い・A・B と、経過時間だけ", async () => {
  const el = await render();
  expect(cards(el).map((c) => c.dataset.id)).toEqual(["d1", "d2", "d3"]);
  const c = card(el, "d1");
  expect(c.querySelector("h2")?.textContent).toBe("黒のコートか、紺のコートか");
  expect(button(c, "黒")).toBeDefined();
  expect(button(c, "紺")).toBeDefined();
  expect(c.querySelector(".ago")?.textContent).toBe("3 分前");
  expect(card(el, "d2").querySelector(".ago")?.textContent).toBe("1 時間前");
  expect(c.querySelectorAll("input, textarea").length).toBe(0);
});

test("AC-2: 1 画面に 1 枚、scroll-snap で 1 枚ずつ止まる (style.css)", () => {
  const css = readFileSync("src/style.css", "utf8").replace(/\s+/g, " ");
  const deck = css.match(/\.deck\s*\{([^}]*)\}/)?.[1] ?? "";
  const one = css.match(/\.card\s*\{([^}]*)\}/)?.[1] ?? "";
  expect(deck).toMatch(/scroll-snap-type: y mandatory/);
  expect(deck).toMatch(/overflow-y: (auto|scroll)/);
  expect(one).toMatch(/scroll-snap-align: start/);
  expect(one).toMatch(/scroll-snap-stop: always/);
  expect(one).toMatch(/height: 100%|min-height: 100%|height: 100dvh/);
});

test("AC-3: A か B を押すと票を送り、そのカードに割合と人数が出て、もう押せない", async () => {
  const el = await render();
  await click(button(card(el, "d1"), "黒"));
  expect(w.calls).toContain('POST questions/d1/vote {"choice":"a"}');
  const c = card(el, "d1");
  expect(c.textContent).toContain("75%");
  expect(c.textContent).toContain("25%");
  expect(c.textContent).toContain("4 人");
  expect((button(c, "黒") as HTMLButtonElement | undefined)?.disabled ?? true).toBe(true);
  expect(c.querySelector('[aria-pressed="true"]')?.textContent).toContain("黒");
});

test("AC-4: もう入れた (409) なら「もう票を入れました」を出す", async () => {
  w.routes["questions/d1/vote"] = () => [409, { error: "もう票を入れました" }];
  const el = await render();
  await click(button(card(el, "d1"), "紺"));
  expect(card(el, "d1").querySelector('[role="alert"]')?.textContent).toBe("もう票を入れました");
});

test("AC-5: カードがなければ「いまは二択がありません」と「もう一度さがす」(押すと deck をもう一度読む)", async () => {
  w.routes.deck = () => [200, { questions: [] }];
  const el = await render();
  expect(section(el, "答える")?.textContent).toContain("いまは二択がありません");
  const before = w.calls.filter((c) => c === "GET deck").length;
  await click(button(section(el, "答える") as Element, "もう一度さがす"));
  expect(w.calls.filter((c) => c === "GET deck").length).toBe(before + 1);
});
