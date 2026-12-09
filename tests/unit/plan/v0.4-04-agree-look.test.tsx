// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: 見本にない「同意の画面」も、見本 (案 C) の部品で作る。
// 規約とポリシーは .rows (行の一覧) の 2 行、チェックは .check、同意してはじめる は主のボタン .go。
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rules } from "./v0.4-css";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, render, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
  w.routes.profile = () => [200, { agreedVersion: 0, termsVersion: 1 }];
});
afterEach(teardown);

const screen = () => document.querySelector('main[aria-label="同意"]') as HTMLElement;

test("AC-1: 利用規約・プライバシーポリシー は .rows の中の 2 行", async () => {
  await render();
  const rows = screen().querySelector(".rows") as HTMLElement;
  expect(rows).not.toBeNull();
  expect([...rows.querySelectorAll("button")].map((b) => b.textContent?.trim())).toEqual([
    "利用規約",
    "プライバシーポリシー",
  ]);
});

test("AC-2: 同意のチェックは label.check、同意してはじめる は .go", async () => {
  await render();
  const label = screen().querySelector("label.check") as HTMLElement;
  expect(label?.querySelector('input[type="checkbox"]')).not.toBeNull();
  expect(button(screen(), "同意してはじめる")?.classList.contains("go")).toBe(true);
});

test("AC-3: .check のチェックは墨の色 (accent-color: var(--ink))、押しやすい大きさ", () => {
  expect(rules(".check input")).toMatch(/accent-color: var\(--ink\)/);
  expect(rules(".check input")).toMatch(/width: 1\.25rem/);
});
