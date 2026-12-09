// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の issue #47: 聞くの画面を見本 (ui-mock.html の「案 C を詳しく」の「聞く」) のとおりに。
// 入力は .field (見出しの label と入力欄)。A と B は横に並べ、間に「か」(.vs)。A の欄は朱・B は青緑の枠。
// 時間 (1・6・24 時間) はチップ (.chips、選んだものに .on)。聞く は主のボタン .go。
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { rules } from "./v0.4-css";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, render, section, setup, tab, teardown } from "./app-harness";

beforeEach(() => {
  setup();
});
afterEach(teardown);

const form = async () => {
  const el = await render();
  await tab(el, "聞く");
  return section(el, "聞く")?.querySelector("form") as HTMLFormElement;
};

test("AC-1: 3 つの入力欄は、それぞれ .field の中 (見出しの label と一緒)", async () => {
  const f = await form();
  for (const id of ["ask-body", "ask-a", "ask-b"]) {
    const field = f.querySelector(`#${id}`)?.closest(".field");
    expect(field, id).not.toBeNull();
    expect(field?.querySelector(`label[for="${id}"]`), id).not.toBeNull();
  }
});

test("AC-2: A と B は .vs の中に横に並び、間に「か」。A の欄は .a、B の欄は .b", async () => {
  const f = await form();
  const vs = f.querySelector(".vs") as HTMLElement;
  expect(vs?.querySelector("#ask-a")?.classList.contains("a")).toBe(true);
  expect(vs?.querySelector("#ask-b")?.classList.contains("b")).toBe(true);
  expect(vs?.textContent).toContain("か");
  const g = rules(".vs");
  expect(g).toMatch(/display: grid/);
  expect(g).toMatch(/grid-template-columns: minmax\(0, 1fr\) auto minmax\(0, 1fr\)/);
  expect(rules(".field input.a")).toMatch(/border-color: var\(--a\)/);
  expect(rules(".field input.b")).toMatch(/border-color: var\(--b\)/);
});

test("AC-3: 時間はチップ (fieldset.chips)。選んでいる時間の label に .on、押すと移る。ラジオは見えなくする", async () => {
  const f = await form();
  const chips = f.querySelector('fieldset.chips[aria-label="時間"]') as HTMLElement;
  const on = () => [...chips.querySelectorAll("label")].map((l) => l.classList.contains("on"));
  expect(on()).toEqual([true, false, false]);
  await click(chips.querySelectorAll('input[type="radio"]')[2]);
  expect(on()).toEqual([false, false, true]);
  const r = rules(".chips input");
  expect(r).toMatch(/position: absolute/);
  expect(r).toMatch(/opacity: 0/);
});

test("AC-4: 聞く は .go。残りの字数 (.count) は右寄せで var(--faint)", async () => {
  const f = await form();
  expect(button(f, "聞く")?.classList.contains("go")).toBe(true);
  const c = rules(".ask .count");
  expect(c).toMatch(/text-align: right/);
  expect(c).toMatch(/color: var\(--faint\)/);
  expect(c).not.toMatch(/GrayText/);
});
