// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 (v0.2・v0.3)・持ち主の issue #47: 答えるのカードが見本 (ui-mock.html の「案 C を詳しく」) の見た目でない。
// カードは白い地・2px の墨の枠・角 var(--r-card)・下に var(--shadow-card)。
// 選択肢のボタンは 2px の枠・角 var(--r-btn)。押すと、どちらのボタンにも割合の幅の .fill が満ち (A は --a、B は --b)、押した方は枠が色になる。
// (前の計画の #34 は、古いテスト v0.1-13 AC-3 の色と食い違って詰まった。色は v0.4-00 の task で先に直す)
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rules } from "./v0.4-css";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { click, render, section, setup, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const card = (el: Element, id: string) =>
  section(el, "答える")?.querySelector(`article.card[data-id="${id}"]`) as HTMLElement;

test("AC-1: カード (.card) は白い地・2px の墨の枠・角 var(--r-card)・影 var(--shadow-card)", () => {
  const c = rules(".card");
  expect(c).toMatch(/background: var\(--surface\)/);
  expect(c).toMatch(/border: 2px solid var\(--ink\)/);
  expect(c).toMatch(/border-radius: var\(--r-card\)/);
  expect(c).toMatch(/box-shadow: var\(--shadow-card\)/);
});

test('AC-2: 選択肢のボタンは data-choice="a" / "b"、字は選択肢そのまま。押すまで .fill はない', async () => {
  const el = await render();
  const c = card(el, "d1");
  expect(c.querySelector('button[data-choice="a"]')?.textContent).toBe("黒");
  expect(c.querySelector('button[data-choice="b"]')?.textContent).toBe("紺");
  expect(c.querySelector(".fill")).toBeNull();
});

test("AC-3: 押すと、どちらのボタンにも割合の幅の .fill (aria-hidden) が出て、押した方に .mine", async () => {
  const el = await render();
  await click(card(el, "d1").querySelector('button[data-choice="a"]'));
  const after = card(el, "d1");
  const fa = after.querySelector('button[data-choice="a"] .fill') as HTMLElement;
  const fb = after.querySelector('button[data-choice="b"] .fill') as HTMLElement;
  expect(fa?.style.width).toBe("75%");
  expect(fb?.style.width).toBe("25%");
  expect(fa?.getAttribute("aria-hidden")).toBe("true");
  expect(after.querySelector('button[data-choice="a"]')?.classList.contains("mine")).toBe(true);
  expect(after.querySelector('button[data-choice="b"]')?.classList.contains("mine")).toBe(false);
});

test("AC-4: 選択肢のボタンの形と、.fill の色 (A は var(--a)、B は var(--b))。押した方の枠も同じ色", () => {
  const b = rules(".card .option button");
  expect(b).toMatch(/border: 2px solid var\(--ink\)/);
  expect(b).toMatch(/border-radius: var\(--r-btn\)/);
  expect(b).toMatch(/position: relative/);
  expect(b).toMatch(/overflow: hidden/);
  expect(rules(".card .option button .fill")).toMatch(/position: absolute/);
  expect(rules('.card [data-choice="a"] .fill')).toMatch(/background: var\(--a\)/);
  expect(rules('.card [data-choice="b"] .fill')).toMatch(/background: var\(--b\)/);
  expect(rules('.card [data-choice="a"].mine')).toMatch(/border-color: var\(--a\)/);
  expect(rules('.card [data-choice="b"].mine')).toMatch(/border-color: var\(--b\)/);
});

test("AC-5: 押せなくなったボタンも薄くしない (opacity: 1)。満ちる動きは 0.5 秒、動きを減らす設定では動かさない", () => {
  expect(rules(".card .option button:disabled")).toMatch(/opacity: 1/);
  expect(rules(".card .option button .fill")).toMatch(/transition: width 0\.5s/);
  expect(rules(".card .option button .fill")).toMatch(/opacity: 0?\.22/);
  expect(rules(".fill")).toMatch(/transition: none/);
});
