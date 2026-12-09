// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: 結果のシートを見本 (案 C を詳しく の「マイページ」で聞いたことを押したとき) のとおりに。
// うしろを暗くする幕 (.veil) の上に、下から出るシート (地 var(--bg)・上の角 var(--r-sheet)・上に小さなつまみ .grab)。
// A と B の行は、答えるのカードと同じく割合の幅の .fill が満ちる (A は --a、B は --b)。
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rules } from "./v0.4-css";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, dialog, render, section, setup, tab, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const open = async () => {
  const el = await render();
  await tab(el, "マイページ");
  await click(section(el, "マイページ")?.querySelector('li[data-id="m1"] button'));
  return { el, d: dialog("結果") as HTMLElement };
};

test("AC-1: シートの前に幕 (.veil、aria-hidden) があり、押すとシートが閉じる", async () => {
  const { el } = await open();
  const veil = document.querySelector(".veil") as HTMLElement;
  expect(veil?.getAttribute("aria-hidden")).toBe("true");
  await click(veil);
  expect(dialog("結果")).toBeNull();
  expect(section(el, "マイページ")).not.toBeNull();
});

test("AC-2: シートの最初につまみ (.grab)。A と B の行に割合の幅の .fill (m1 は 12 対 5 で 71% と 29%)", async () => {
  const { d } = await open();
  expect(d.firstElementChild?.classList.contains("grab")).toBe(true);
  expect((d.querySelector('[data-choice="a"] .fill') as HTMLElement)?.style.width).toBe("71%");
  expect((d.querySelector('[data-choice="b"] .fill') as HTMLElement)?.style.width).toBe("29%");
});

test("AC-3: こっちにした は .ghost、この二択を消す は .link.danger、閉じる は .ghost", async () => {
  const { d } = await open();
  expect(button(d, "こっちにした")?.classList.contains("ghost")).toBe(true);
  const del = button(d, "この二択を消す");
  expect(del?.classList.contains("link")).toBe(true);
  expect(del?.classList.contains("danger")).toBe(true);
  expect(button(d, "閉じる")?.classList.contains("ghost")).toBe(true);
});

test("AC-4: 幕・シート・行の見た目 (Canvas と GrayText を使わない)", () => {
  const v = rules(".veil");
  expect(v).toMatch(/position: fixed/);
  expect(v).toMatch(/background: rgba\(20, 20, 24, 0?\.45\)/);
  const s = rules(".sheet");
  expect(s).toMatch(/background: var\(--bg\)/);
  expect(s).toMatch(/border-radius: var\(--r-sheet\) var\(--r-sheet\) 0 0/);
  expect(s).not.toMatch(/Canvas|GrayText/);
  const row = rules(".sheet .row");
  expect(row).toMatch(/border: 2px solid var\(--ink\)/);
  expect(row).toMatch(/border-radius: var\(--r-btn\)/);
  expect(row).toMatch(/position: relative/);
  expect(row).toMatch(/overflow: hidden/);
  expect(rules('.sheet [data-choice="a"] .fill')).toMatch(/background: var\(--a\)/);
  expect(rules('.sheet [data-choice="b"] .fill')).toMatch(/background: var\(--b\)/);
  expect(rules(".grab")).toMatch(/width: 36px/);
});
