// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 1 (2026-11-29): カード型 (案 C) の見た目と A 朱・B 青緑の色分けが、答える画面にない。素のボタンと枠だけ。
// 見本は ideas_wakuwaku/00505-ippyou-kudasai/ui-mock.html の「案 C」: カードは太い枠・角丸・下に影。
// 押すと、選択肢のボタンの中に割合の分だけ色 (A は --a、B は --b) が満ちる。押した方は枠が色になる。
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../../src/passkey", () => pk);

import { click, render, section, setup, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const css = () =>
  readFileSync("src/style.css", "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");
/** その選択子だけの規則の中身を、全部つなげて返す */
const rules = (sel: string) =>
  [...css().matchAll(/(?<=^|[{}])\s*([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => (m[1] as string).trim() === sel)
    .map((m) => m[2])
    .join(";");

const card = (el: Element, id: string) =>
  section(el, "答える")?.querySelector(`article.card[data-id="${id}"]`) as HTMLElement;

test("AC-1: 色の名前 (:root): --a は #e8613f (朱)、--b は #1f9e91 (青緑)。.choice-a・.choice-b はそれを使う", () => {
  const root = rules(":root").toLowerCase();
  expect(root).toMatch(/--a: #e8613f/);
  expect(root).toMatch(/--b: #1f9e91/);
  expect(rules(".choice-a")).toMatch(/color: var\(--a\)/);
  expect(rules(".choice-b")).toMatch(/color: var\(--b\)/);
});

test("AC-2: カード (.card) は 2px の枠・角丸・下の影", () => {
  const c = rules(".card");
  expect(c).toMatch(/border: 2px solid/);
  expect(c).toMatch(/border-radius: (1[2-9]|2\d)px|border-radius: 1(\.\d+)?rem/);
  expect(c).toMatch(/box-shadow: 0 [3-6]px 0/);
});

test('AC-3: 選択肢のボタンは data-choice="a" / "b"。押すと、どちらのボタンにも割合の幅の .fill が出て、押した方に .mine', async () => {
  const el = await render();
  const c = card(el, "d1");
  const a = c.querySelector('button[data-choice="a"]') as HTMLElement;
  const b = c.querySelector('button[data-choice="b"]') as HTMLElement;
  expect(a?.textContent).toBe("黒");
  expect(b?.textContent).toBe("紺");
  expect(c.querySelector(".fill")).toBeNull();
  await click(a);
  const after = card(el, "d1");
  const fa = after.querySelector('button[data-choice="a"] .fill') as HTMLElement;
  const fb = after.querySelector('button[data-choice="b"] .fill') as HTMLElement;
  expect(fa?.style.width).toBe("75%");
  expect(fb?.style.width).toBe("25%");
  expect(after.querySelector('button[data-choice="a"]')?.classList.contains("mine")).toBe(true);
  expect(after.querySelector('button[data-choice="b"]')?.classList.contains("mine")).toBe(false);
});

test("AC-4: .fill の色は A が var(--a)、B が var(--b)。押した方の枠 (.mine) も同じ色", () => {
  expect(rules('.card [data-choice="a"] .fill')).toMatch(/background: var\(--a\)/);
  expect(rules('.card [data-choice="b"] .fill')).toMatch(/background: var\(--b\)/);
  expect(rules('.card [data-choice="a"].mine')).toMatch(/border-color: var\(--a\)/);
  expect(rules('.card [data-choice="b"].mine')).toMatch(/border-color: var\(--b\)/);
});
