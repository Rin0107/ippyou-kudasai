// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: 下のタブを見本 (ui-mock.html の「案 C を詳しく」の .tab) のとおりに。
// 3 つの言葉の上に小さな角丸の印 (i)。今の画面は墨の字・太字・墨の印、ほかは薄い字と薄い印。上に var(--line) の線。
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rules } from "./v0.4-css";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { render, setup, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

test('AC-1: タブのボタンの中に、印 <i aria-hidden="true"> と言葉。言葉は「答える」「聞く」「マイページ」のまま', async () => {
  const el = await render();
  const bs = [...el.querySelectorAll('nav[aria-label="画面"] button')];
  expect(bs.map((b) => b.textContent?.trim())).toEqual(["答える", "聞く", "マイページ"]);
  for (const b of bs) expect(b.querySelector('i[aria-hidden="true"]')).not.toBeNull();
});

test("AC-2: .tabs は var(--bg) の地・上に 1px var(--line) の線。Canvas と GrayText を使わない", () => {
  const t = rules(".tabs");
  expect(t).toMatch(/background: var\(--bg\)/);
  expect(t).toMatch(/border-top: 1px solid var\(--line\)/);
  expect(t).not.toMatch(/Canvas|GrayText/);
});

test("AC-3: タブのボタンは枠も地もなく、言葉は小さく薄い (#9a9aa6 の --tab-off)。印は 18px の角丸で var(--line)", () => {
  const b = rules(".tabs button");
  expect(b).toMatch(/border: 0/);
  expect(b).toMatch(/background: none/);
  expect(b).toMatch(/color: var\(--tab-off\)/);
  expect(rules(":root").toLowerCase()).toContain("--tab-off: #9a9aa6");
  const i = rules(".tabs button i");
  expect(i).toMatch(/width: 18px/);
  expect(i).toMatch(/height: 18px/);
  expect(i).toMatch(/border-radius: 6px/);
  expect(i).toMatch(/background: var\(--line\)/);
});

test('AC-4: 今の画面 (aria-current="page") は墨の字で太字、印も墨', () => {
  const cur = rules('.tabs button[aria-current="page"]');
  expect(cur).toMatch(/color: var\(--ink\)/);
  expect(cur).toMatch(/font-weight: (bold|700)/);
  expect(rules('.tabs button[aria-current="page"] i')).toMatch(/background: var\(--ink\)/);
});

// 評価 2: ログインしたあとの画面で、大きな見出し「一票ください」がカードの高さを奪っている (見本にはない)。
test("AC-5: ログインしたあとの見出し (main.home h1) は小さく (1rem)、上下の余白なし", async () => {
  const el = await render();
  expect(el.querySelector("main.home h1")?.textContent).toBe("一票ください");
  const h = rules(".home h1");
  expect(h).toMatch(/font-size: 1rem/);
  expect(h).toMatch(/margin: 0/);
});
