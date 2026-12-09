// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: マイページの下の設定を見本 (案 C を詳しく の「設定」) のとおりに。
// 1 つの枠 (.rows) に 1 行ずつ。右に「›」(CSS の ::after。言葉は決まった名前のまま)。アカウントを削除 は赤 (.danger = var(--danger))。
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rules } from "./v0.4-css";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { render, section, setup, tab, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const settings = async () => {
  const el = await render();
  await tab(el, "マイページ");
  return section(el, "マイページ")?.querySelector('[aria-label="設定"]') as HTMLElement;
};

test("AC-1: ログイン (Google)・利用規約・プライバシーポリシー・お問い合わせ・ログアウト・アカウントを削除 は、この順で 1 つの .rows の中", async () => {
  const s = await settings();
  const rows = s.querySelector(".rows") as HTMLElement;
  expect([...rows.children].map((c) => c.textContent?.trim())).toEqual([
    "Google でログイン中",
    "利用規約",
    "プライバシーポリシー",
    "お問い合わせ",
    "ログアウト",
    "アカウントを削除",
  ]);
});

test("AC-2: 行のボタンは枠なし・白い地・左寄せ。右の「›」は ::after", () => {
  const b = rules(".rows button");
  expect(b).toMatch(/border: 0/);
  expect(b).toMatch(/background: var\(--surface\)/);
  expect(b).toMatch(/text-align: (start|left)/);
  expect(rules(".rows button::after")).toMatch(/content: "›"/);
});

test("AC-3: .danger は var(--danger)。暗い画面用の赤 (#ff8a80) と #c62828 を残さない", () => {
  expect(rules(".danger")).toMatch(/color: var\(--danger\)/);
  const all = rules(".settings .danger");
  expect(all).not.toMatch(/#c62828|#ff8a80/i);
});
