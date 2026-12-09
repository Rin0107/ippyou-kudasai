// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: 見本にない「規約・ポリシー・お問い合わせ」のダイアログも、見本 (案 C) の色と部品で。
// 地は var(--bg)、字は var(--ink)。閉じる は副のボタン .ghost。システムの色 (Canvas) は使わない。
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rules } from "./v0.4-css";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, dialog, render, setup, tab, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

test("AC-1: .dialog の地は var(--bg)、字は var(--ink)。Canvas を使わない", () => {
  const d = rules(".dialog");
  expect(d).toMatch(/background: var\(--bg\)/);
  expect(d).toMatch(/color: var\(--ink\)/);
  expect(d).not.toMatch(/Canvas/);
});

test("AC-2: 利用規約の 閉じる は .ghost", async () => {
  const el = await render();
  await tab(el, "マイページ");
  await click(button(el.querySelector('[aria-label="設定"]') as Element, "利用規約"));
  expect(button(dialog("利用規約") as Element, "閉じる")?.classList.contains("ghost")).toBe(true);
});

test("AC-3: お問い合わせの 閉じる も .ghost", async () => {
  const el = await render();
  await tab(el, "マイページ");
  await click(button(el.querySelector('[aria-label="設定"]') as Element, "お問い合わせ"));
  expect(button(dialog("お問い合わせ") as Element, "閉じる")?.classList.contains("ghost")).toBe(true);
});

test("AC-4: ダイアログの見出し (h2) は 1.25rem・太字、節 (h3) は var(--muted)", () => {
  expect(rules(".dialog h2")).toMatch(/font-size: 1\.25rem/);
  expect(rules(".dialog h3")).toMatch(/color: var\(--muted\)/);
});

// 評価 2 (2026-11-30): 360px で「閉じる」が下のタブに隠れて押せない。閉じるの autoFocus で一番下までスクロールして開き、見出しが見えない。
test("AC-5: ダイアログは下のタブより上に重なる (.dialog の z-index が .tabs より大きい)", () => {
  const z = (sel: string) => Number(rules(sel).match(/z-index: (\d+)/)?.[1] ?? "0");
  expect(z(".dialog")).toBeGreaterThan(z(".tabs"));
});

test("AC-6: 閉じる は見出し (h2) より前 (上) にあり、開いたときに冒頭が見える", async () => {
  const el = await render();
  await tab(el, "マイページ");
  await click(button(el.querySelector('[aria-label="設定"]') as Element, "利用規約"));
  const d = dialog("利用規約") as HTMLElement;
  const close = button(d, "閉じる") as HTMLElement;
  const h2 = d.querySelector("h2") as HTMLElement;
  expect(close.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
