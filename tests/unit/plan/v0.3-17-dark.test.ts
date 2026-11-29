// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 案 C の色の名前 (ui-mock.html の --ink・--surface・--muted) を使い、暗い画面 (prefers-color-scheme: dark) でもカードが読める。
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const css = () =>
  readFileSync("src/style.css", "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
const rules = (src: string, sel: string) =>
  [...src.matchAll(/(?<=^|[{}])\s*([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => (m[1] as string).trim() === sel)
    .map((m) => m[2])
    .join(";");
const dark = () => {
  const s = css();
  const i = s.indexOf("@media (prefers-color-scheme: dark)");
  return i < 0 ? "" : s.slice(i);
};

test("AC-1: :root に --ink #1e1e24・--surface #ffffff・--muted #62626e", () => {
  const root = rules(css(), ":root");
  expect(root).toMatch(/--ink: #1e1e24/);
  expect(root).toMatch(/--surface: #ffffff/);
  expect(root).toMatch(/--muted: #62626e/);
});

test("AC-2: 暗い画面の :root では --ink #ececef・--surface #1b1b1f・--muted #a3a3ae・--bg 系も暗く (--color-bg #121214)", () => {
  const root = rules(dark(), ":root");
  expect(root).toMatch(/--ink: #ececef/);
  expect(root).toMatch(/--surface: #1b1b1f/);
  expect(root).toMatch(/--muted: #a3a3ae/);
  expect(root).toMatch(/--color-bg: #121214/);
});

test("AC-3: カードの面と枠と影は名前で塗る (.card: background var(--surface)、枠と影の色 var(--ink))。経過時間は var(--muted)", () => {
  const card = rules(css(), ".card");
  expect(card).toMatch(/background: var\(--surface\)/);
  expect(card).toMatch(/border: 2px solid var\(--ink\)/);
  expect(card).toMatch(/box-shadow: 0 [3-6]px 0 var\(--ink\)/);
  expect(rules(css(), ".card .ago")).toMatch(/color: var\(--muted\)/);
});
