// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: 見本 (案 C を詳しく) の「答える」には、右端に今のカードの位置を示す点 (.dots) がある。
// カード 1 枚に点 1 つ。今のカードの点は縦に長い墨 (.on)。上にスワイプしてカードが変わると、点も動く。
import { act } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rules } from "./v0.4-css";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { render, section, setup, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const dots = (el: Element) => [...(section(el, "答える")?.querySelectorAll(".dots i") ?? [])];

test("AC-1: カード 3 枚に点 3 つ (.dots は aria-hidden)。初めは 1 つ目が .on", async () => {
  const el = await render();
  expect(section(el, "答える")?.querySelector(".dots")?.getAttribute("aria-hidden")).toBe("true");
  expect(dots(el).map((d) => d.classList.contains("on"))).toEqual([true, false, false]);
});

test("AC-2: .deck を 1 枚分 (clientHeight) 下へ動かすと、2 つ目の点が .on になる", async () => {
  const el = await render();
  const deck = section(el, "答える")?.querySelector(".deck") as HTMLElement;
  Object.defineProperty(deck, "clientHeight", { configurable: true, value: 500 });
  deck.scrollTop = 500;
  await act(async () => {
    deck.dispatchEvent(new Event("scroll"));
  });
  expect(dots(el).map((d) => d.classList.contains("on"))).toEqual([false, true, false]);
});

test("AC-3: 点は 4px の丸で #cfccc4 (--dot)、.on は墨で高さ 12px。右端の真ん中に縦に並ぶ", () => {
  expect(rules(":root").toLowerCase()).toContain("--dot: #cfccc4");
  const i = rules(".dots i");
  expect(i).toMatch(/width: 4px/);
  expect(i).toMatch(/background: var\(--dot\)/);
  const on = rules(".dots i.on");
  expect(on).toMatch(/background: var\(--ink\)/);
  expect(on).toMatch(/height: 12px/);
  const d = rules(".dots");
  expect(d).toMatch(/position: absolute/);
  expect(d).toMatch(/flex-direction: column/);
});
