// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// マイページ (体験の核 3)。持ち主:「聞いたことの一覧 (問い・人数・残り時間と、票が多かった方の選択肢をそのまま色付きで)」
// 「ここは、多かった方の選択肢をそのまま、色付きで」「なにこの色、。いらない」(色の帯は置かない)。A は朱・B は青緑、同数なら両方。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { readFileSync } from "node:fs";
import { render, section, setup, tab, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const item = (el: Element, id: string) =>
  section(el, "マイページ")?.querySelector(`li[data-id="${id}"]`) as HTMLElement;

test("AC-1: 聞いたことが新しい順に並び、問い・人数・残り時間が出る", async () => {
  const el = await render();
  await tab(el, "マイページ");
  const list = section(el, "マイページ")?.querySelector('ul[aria-label="聞いたこと"]') as Element;
  expect([...list.querySelectorAll("li")].map((li) => li.getAttribute("data-id"))).toEqual([
    "m1",
    "m2",
    "m3",
  ]);
  expect(item(el, "m1").textContent).toContain("週末は海か山か");
  expect(item(el, "m1").textContent).toContain("17 人");
  expect(item(el, "m1").textContent).toContain("あと 2 時間");
  expect(item(el, "m2").textContent).toContain("締め切り");
});

test("AC-2: 票が多かった方の選択肢をそのまま色付きで (.lead.choice-a / .choice-b)。同数なら両方", async () => {
  const el = await render();
  await tab(el, "マイページ");
  const lead = (id: string) =>
    [...item(el, id).querySelectorAll(".lead")].map((x) => [x.textContent?.trim(), x.className]);
  expect(lead("m1")).toEqual([["海", "lead choice-a"]]);
  expect(lead("m2")).toEqual([["伸ばす", "lead choice-b"]]);
  expect(lead("m3")).toEqual([
    ["パン", "lead choice-a"],
    ["ごはん", "lead choice-b"],
  ]);
});

test("AC-3: 色の帯は置かない。A は朱 (var(--a))・B は青緑 (var(--b)) の文字の色", async () => {
  const el = await render();
  await tab(el, "マイページ");
  expect(section(el, "マイページ")?.querySelector(".band, .bar, [class*=stripe]")).toBeNull();
  const css = readFileSync("src/style.css", "utf8").replace(/\s+/g, " ");
  expect(css.match(/\.choice-a\s*\{([^}]*)\}/)?.[1]).toMatch(/color: var\(--a\)/);
  expect(css.match(/\.choice-b\s*\{([^}]*)\}/)?.[1]).toMatch(/color: var\(--b\)/);
});

test("AC-4: まだ票がない二択は「まだ票がありません」", async () => {
  const w = setup();
  w.routes.mine = () => [
    200,
    {
      questions: [
        {
          id: "z",
          body: "問い",
          a: "A",
          b: "B",
          closesAt: Date.now() + 3_600_000,
          votesA: 0,
          votesB: 0,
          decided: null,
        },
      ],
    },
  ];
  const el = await render();
  await tab(el, "マイページ");
  expect(item(el, "z").textContent).toContain("まだ票がありません");
  expect(item(el, "z").querySelectorAll(".lead").length).toBe(0);
});
