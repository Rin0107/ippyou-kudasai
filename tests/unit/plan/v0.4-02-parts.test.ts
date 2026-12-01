// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: 見本 (ui-mock.html の「案 C を詳しく」) の部品を、どの画面でも使える class にする。
// 主のボタン .go (見本の「聞く」)・副のボタン .ghost (太い枠)・文字だけ .link (見本の「もう 1 つ聞く」)・
// 入力 .field・チップ .chips・行の一覧 .rows・知らせ .notice。ブラウザの既定の灰色のボタンを残さない。
import { expect, test } from "vitest";
import { rules } from "./v0.4-css";

test("AC-1: ボタンの土台 (button) は字を受け継ぎ、押せる大きさ (2.75rem 以上)", () => {
  const b = rules("button");
  expect(b).toMatch(/font: inherit/);
  expect(b).toMatch(/color: inherit/);
  expect(b).toMatch(/min-height: 2\.75rem|min-height: 3rem/);
  expect(b).toMatch(/cursor: pointer/);
});

test("AC-2: 主のボタン .go は墨の地に白い字、角は var(--r-btn)、下に朱の影。押せないときは薄く影なし", () => {
  const go = rules(".go");
  expect(go).toMatch(/background: var\(--ink\)/);
  expect(go).toMatch(/color: var\(--surface\)/);
  expect(go).toMatch(/border: 0/);
  expect(go).toMatch(/border-radius: var\(--r-btn\)/);
  expect(go).toMatch(/box-shadow: 0 4px 0 var\(--a\)/);
  expect(go).toMatch(/font-weight: (800|bold)/);
  const off = rules(".go:disabled");
  expect(off).toMatch(/opacity: 0?\.35/);
  expect(off).toMatch(/box-shadow: none/);
});

test("AC-3: 副のボタン .ghost は 2px の墨の枠・白い地・角 var(--r-btn)。文字だけ .link は枠も地もない", () => {
  const g = rules(".ghost");
  expect(g).toMatch(/border: 2px solid var\(--ink\)/);
  expect(g).toMatch(/background: var\(--surface\)/);
  expect(g).toMatch(/border-radius: var\(--r-btn\)/);
  const l = rules(".link");
  expect(l).toMatch(/border: 0/);
  expect(l).toMatch(/background: none/);
  expect(l).toMatch(/color: var\(--faint\)/);
});

test("AC-4: 入力 .field input は 2px の墨の枠・角 var(--r-input)・幅に収まる。見出し .field label は小さく var(--muted)", () => {
  const i = rules(".field input");
  expect(i).toMatch(/border: 2px solid var\(--ink\)/);
  expect(i).toMatch(/border-radius: var\(--r-input\)/);
  expect(i).toMatch(/background: var\(--surface\)/);
  expect(i).toMatch(/min-width: 0/);
  expect(i).toMatch(/width: 100%/);
  const lab = rules(".field label");
  expect(lab).toMatch(/color: var\(--muted\)/);
});

test("AC-5: チップ .chips label は丸い (var(--r-pill)) 2px の枠。選んだもの .on は墨の地に白い字", () => {
  const c = rules(".chips label");
  expect(c).toMatch(/border: 2px solid var\(--ink\)/);
  expect(c).toMatch(/border-radius: var\(--r-pill\)/);
  const on = rules(".chips label.on");
  expect(on).toMatch(/background: var\(--ink\)/);
  expect(on).toMatch(/color: var\(--surface\)/);
});

test("AC-6: 行の一覧 .rows は 2px の墨の枠でまとめ、行の間は var(--line) の線。知らせ .notice は var(--soft) の地", () => {
  const r = rules(".rows");
  expect(r).toMatch(/border: 2px solid var\(--ink\)/);
  expect(r).toMatch(/border-radius: var\(--r-btn\)/);
  expect(r).toMatch(/overflow: hidden/);
  expect(rules(".rows > *")).toMatch(/border-bottom: 1px solid var\(--line\)/);
  const n = rules(".notice");
  expect(n).toMatch(/background: var\(--soft\)/);
  expect(n).toMatch(/border-radius: var\(--r-btn\)/);
});

test('AC-7: 失敗の知らせ ([role="alert"]) は var(--danger) の字', () => {
  expect(rules('[role="alert"]')).toMatch(/color: var\(--danger\)/);
});
