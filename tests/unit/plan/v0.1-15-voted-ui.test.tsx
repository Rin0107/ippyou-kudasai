// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 票を入れた人にも結果が届く (体験の核 3)。マイページの「票を入れた二択」に、自分の票・割合・どちらにしたか。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { render, section, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

test("AC-1: マイページの「票を入れた二択」に、問い・自分の票・割合・「持つにした」", async () => {
  const el = await render();
  await tab(el, "マイページ");
  const list = section(el, "マイページ")?.querySelector('ul[aria-label="票を入れた二択"]') as Element;
  const li = list.querySelector('li[data-id="v1"]') as Element;
  expect(li.textContent).toContain("傘を持っていくか");
  expect(li.textContent).toContain("あなた: 持つ");
  expect(li.textContent).toContain("75%");
  expect(li.textContent).toContain("持つにした");
});

test("AC-2: まだ決めていない二択は「まだ決めていません」", async () => {
  w.routes.voted = () => [
    200,
    {
      questions: [
        {
          id: "v2",
          body: "問い",
          a: "A",
          b: "B",
          closesAt: Date.now() + 1,
          mine: "b",
          votesA: 1,
          votesB: 1,
          decided: null,
        },
      ],
    },
  ];
  const el = await render();
  await tab(el, "マイページ");
  const li = section(el, "マイページ")?.querySelector('li[data-id="v2"]') as Element;
  expect(li.textContent).toContain("あなた: B");
  expect(li.textContent).toContain("まだ決めていません");
});

test("AC-3: マイページを開くたびに voted と mine を読み直す", async () => {
  const el = await render();
  await tab(el, "マイページ");
  await tab(el, "答える");
  await tab(el, "マイページ");
  expect(w.calls.filter((c) => c === "GET voted").length).toBeGreaterThanOrEqual(2);
  expect(w.calls.filter((c) => c === "GET mine").length).toBeGreaterThanOrEqual(2);
});
