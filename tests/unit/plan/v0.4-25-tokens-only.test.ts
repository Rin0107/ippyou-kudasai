// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47・docs/design-system.md「部品は生の値を書かず、変数だけを使う」: 画面を全部見本 (案 C) に写したあとの仕上げ。
// :root の外に生の色 (#…)・システムの色 (GrayText・Canvas・CanvasText) を残さない。古い --color-bg・--color-text も消す。
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { css, outsideRoot } from "./v0.4-css";

test("AC-1: :root の外の規則に #… の色がない", () => {
  expect(outsideRoot().match(/#[0-9a-f]{3,8}\b/gi) ?? []).toEqual([]);
});

test("AC-2: システムの色 (GrayText・Canvas・CanvasText) を使わない", () => {
  expect(css().match(/\b(GrayText|CanvasText|Canvas)\b/g) ?? []).toEqual([]);
});

test("AC-3: 古い変数 (--color-bg・--color-text) を使わない", () => {
  expect(css()).not.toMatch(/--color-bg|--color-text/);
});

test("AC-4: 画面のコード (src/*.tsx) に style で色を書かない (幅だけ)", () => {
  for (const f of ["App", "Home", "Deck", "AskForm", "MyPage", "ResultSheet", "Agree", "Legal"]) {
    const src = readFileSync(`src/${f}.tsx`, "utf8");
    expect(src, f).not.toMatch(/style=\{\{[^}]*(color|background)/);
  }
});
