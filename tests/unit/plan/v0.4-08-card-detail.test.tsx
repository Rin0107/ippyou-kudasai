// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: カードの中身を見本 (案 C を詳しく) のとおりに。
// 問いは 1.125rem の太字、その下に経過時間を小さく var(--faint)。割合 (.pct) は選択肢のボタンの右端に重ねて太字。
// 「⋯」は枠のない .link。メニューは白い地・2px の墨の枠・角 var(--r-btn)。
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

test("AC-1: 経過時間 (.ago) は問い (h2) のすぐ下 (h2 の次の要素)", async () => {
  const el = await render();
  const c = card(el, "d1");
  expect(c.querySelector("h2")?.nextElementSibling?.classList.contains("ago")).toBe(true);
  expect(c.querySelector(".ago")?.textContent).toBe("3 分前");
});

test("AC-2: 問いは 1.125rem の太字、経過時間は 0.6875rem で var(--faint)", () => {
  const h = rules(".card h2");
  expect(h).toMatch(/font-size: 1\.125rem/);
  expect(h).toMatch(/font-weight: (bold|700)/);
  expect(h).toMatch(/margin: 0/);
  const a = rules(".card .ago");
  expect(a).toMatch(/font-size: 0\.6875rem/);
  expect(a).toMatch(/color: var\(--faint\)/);
});

test("AC-3: 割合 (.pct) は選択肢のボタンの右端に重ねる (.option は position: relative、.pct は absolute で右寄せ・太字・押せない)", async () => {
  expect(rules(".card .option")).toMatch(/position: relative/);
  const p = rules(".card .pct");
  expect(p).toMatch(/position: absolute/);
  expect(p).toMatch(/right: 0\.75rem/);
  expect(p).toMatch(/font-weight: (800|bold)/);
  expect(p).toMatch(/pointer-events: none/);
  const el = await render();
  await click(card(el, "d1").querySelector('button[data-choice="a"]'));
  expect([...card(el, "d1").querySelectorAll(".pct")].map((x) => x.textContent)).toEqual(["75%", "25%"]);
});

test("AC-4: 人数 (.total) は 0.6875rem で var(--faint)、右寄せ", () => {
  const t = rules(".card .total");
  expect(t).toMatch(/font-size: 0\.6875rem/);
  expect(t).toMatch(/color: var\(--faint\)/);
  expect(t).toMatch(/text-align: right/);
});

test("AC-5: 「⋯」は .link、メニューは白い地・2px の墨の枠・角 var(--r-btn)。Canvas と GrayText を使わない", async () => {
  const el = await render();
  expect(card(el, "d1").querySelector('button[aria-label="その他"]')?.classList.contains("link")).toBe(true);
  const m = rules(".menu");
  expect(m).toMatch(/background: var\(--surface\)/);
  expect(m).toMatch(/border: 2px solid var\(--ink\)/);
  expect(m).toMatch(/border-radius: var\(--r-btn\)/);
  expect(m).not.toMatch(/Canvas|GrayText/);
});
