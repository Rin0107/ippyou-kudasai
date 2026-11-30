// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: 見本 (ui-mock.html の「案 C を詳しく」) を docs/design-system.md に写す。
// 雛形の <!-- --> を残さず、見本にない画面 (はじめ・同意・規約・設定・失敗・空) で使う部品も決めておく。
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const doc = () => readFileSync("docs/design-system.md", "utf8");

test("AC-1: 雛形のまま (<!--) のところがない", () => {
  expect(doc()).not.toContain("<!--");
});

test("AC-2: トークンに見本の変数がそのままの名前で書いてある", () => {
  const d = doc();
  for (const name of [
    "--bg",
    "--surface",
    "--ink",
    "--muted",
    "--faint",
    "--line",
    "--soft",
    "--a",
    "--b",
    "--danger",
    "--r-card",
    "--r-btn",
    "--r-input",
    "--r-pill",
    "--r-sheet",
    "--shadow-card",
    "--f-body",
  ])
    expect(d).toContain(`\`${name}\``);
});

test("AC-3: 部品の章に、見本にない画面でも使う部品がある (ボタンの段・入力・チップ・行の一覧・シート・知らせ・空と失敗・カード)", () => {
  const d = doc();
  for (const h of [
    "### ボタン",
    "### 入力",
    "### チップ",
    "### 行の一覧",
    "### シート",
    "### 知らせ",
    "### 空と失敗",
    "### カード",
  ])
    expect(d).toContain(h);
  // ボタンの段: 主 (.go)・副 (.ghost)・文字だけ (.link)
  expect(d).toMatch(/`\.go`/);
  expect(d).toMatch(/`\.ghost`/);
  expect(d).toMatch(/`\.link`/);
});

test("AC-4: 古い色・システムの色 (GrayText・Canvas・#e4572e・#139a8f・#fff8f0) を書いていない", () => {
  const d = doc();
  for (const old of ["GrayText", "Canvas", "#e4572e", "#139a8f", "#fff8f0"]) expect(d).not.toContain(old);
});

test("AC-5: 見本の出どころと、外から字を読まないことが書いてある", () => {
  const d = doc();
  expect(d).toContain("ui-mock.html");
  expect(d).toContain("案 C");
  expect(d).toMatch(/外から読まない/);
});
