// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: マイページの一覧を見本 (案 C を詳しく の「マイページ」) のとおりに。
// 見出し (h2) は小さく var(--muted)。聞いたことは 1 つずつ白い小さなカード (.mini: 2px の墨の枠・角 var(--r-btn))。
// 中は 問い (.body、太字) と、下の行 (.meta: 「N 人 · あと N 時間」は var(--faint)、多かった方は右に色の字)。
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rules } from "./v0.4-css";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { render, section, setup, tab, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const page = async () => {
  const el = await render();
  await tab(el, "マイページ");
  return section(el, "マイページ") as HTMLElement;
};

test("AC-1: 聞いたことのボタンは .mini。中に .body と .st (人数と残り時間の .meta、多かった方の .win)", async () => {
  const p = await page();
  const b = p.querySelector('ul[aria-label="聞いたこと"] li[data-id="m1"] button') as HTMLElement;
  expect(b.classList.contains("mini")).toBe(true);
  const st = b.querySelector(".st") as HTMLElement;
  expect(st.querySelector(".meta")?.textContent).toBe("17 人 · あと 2 時間");
  expect(st.querySelector(".win .lead.choice-a")?.textContent).toBe("海");
});

test("AC-2: 票を入れた二択の行 (li) も .mini", async () => {
  const p = await page();
  expect(
    p.querySelector('ul[aria-label="票を入れた二択"] li[data-id="v1"]')?.classList.contains("mini"),
  ).toBe(true);
});

test("AC-3: .mini は白い地・2px の墨の枠・角 var(--r-btn)。問いは太字、.st は両端に分ける", () => {
  const m = rules(".mini");
  expect(m).toMatch(/background: var\(--surface\)/);
  expect(m).toMatch(/border: 2px solid var\(--ink\)/);
  expect(m).toMatch(/border-radius: var\(--r-btn\)/);
  expect(rules(".mini .body")).toMatch(/font-weight: (bold|700)/);
  const st = rules(".mini .st");
  expect(st).toMatch(/display: flex/);
  expect(st).toMatch(/justify-content: space-between/);
  expect(rules(".mini .meta")).toMatch(/color: var\(--faint\)/);
});

test("AC-4: マイページの見出し (h2) は 0.75rem・太字・var(--muted)。GrayText を使わない", () => {
  const h = rules(".mypage h2");
  expect(h).toMatch(/font-size: 0\.75rem/);
  expect(h).toMatch(/color: var\(--muted\)/);
  expect(rules(".asked .meta, .asked .none") + rules(".lead")).not.toMatch(/GrayText/);
});

test("AC-5: マイページの中身は div.mypage にまとまる", async () => {
  const p = await page();
  expect(p.querySelector(".mypage")).not.toBeNull();
  expect(p.querySelector(".mypage")?.querySelector('ul[aria-label="聞いたこと"]')).not.toBeNull();
});
