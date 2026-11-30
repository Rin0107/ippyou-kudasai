// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47・評価: 画面が見本 (ideas_wakuwaku/00505-ippyou-kudasai/ui-mock.html の「案 C を詳しく」) と違う。
// まず見本の色・角・影・字を src/style.css の :root の CSS 変数にする。
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { rules } from "./v0.4-css";

const TOKENS: Record<string, string> = {
  "--bg": "#fbfaf7",
  "--surface": "#ffffff",
  "--ink": "#1e1e24",
  "--muted": "#62626e",
  "--faint": "#7a7a86",
  "--line": "#eceae4",
  "--soft": "#efede7",
  "--a": "#e8613f",
  "--b": "#1f9e91",
  "--danger": "#c2412a",
  "--r-card": "20px",
  "--r-btn": "14px",
  "--r-input": "12px",
  "--r-pill": "99px",
  "--r-sheet": "22px",
};

test("AC-1: :root に見本 (案 C) の色・角の変数がある", () => {
  const root = rules(":root").toLowerCase();
  for (const [name, value] of Object.entries(TOKENS)) expect(root).toContain(`${name}: ${value}`);
});

test("AC-2: :root に影 (--shadow-card は 0 5px 0 var(--ink)) と字 (--f-body に丸ゴシック、外から読まない) がある", () => {
  const root = rules(":root");
  expect(root).toMatch(/--shadow-card: 0 5px 0 var\(--ink\)/);
  expect(root).toMatch(/--f-body: [^;]*"Hiragino Maru Gothic ProN"/);
  expect(root).toMatch(/color-scheme: light/);
  const raw = readFileSync("src/style.css", "utf8");
  expect(raw).not.toMatch(/@import|@font-face|fonts\.googleapis/);
});

test("AC-3: body は var(--bg) の地・var(--ink) の字・var(--f-body)。A と B は var(--a)・var(--b)", () => {
  const body = rules("body");
  expect(body).toMatch(/background: var\(--bg\)/);
  expect(body).toMatch(/color: var\(--ink\)/);
  expect(body).toMatch(/font-family: var\(--f-body\)/);
  expect(rules(".choice-a")).toMatch(/color: var\(--a\)/);
  expect(rules(".choice-b")).toMatch(/color: var\(--b\)/);
  expect(rules(".choice-a")).not.toMatch(/#e4572e/i);
});

test("AC-4: ホーム画面から開いたときの地も見本の #fbfaf7 (manifest・index.html)", () => {
  const m = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as Record<string, string>;
  expect(m.background_color).toBe("#fbfaf7");
  expect(m.theme_color).toBe("#fbfaf7");
  expect(readFileSync("index.html", "utf8")).toContain('<meta name="theme-color" content="#fbfaf7" />');
});
