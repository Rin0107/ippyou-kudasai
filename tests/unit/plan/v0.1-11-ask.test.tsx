// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 下のタブ (答える・聞く・マイページ、案 C カード) と「聞く」の画面 (体験の核 1:「二択を 10 秒で投げられる」)。
// 持ち主:「30文字まで」「ひとこといらない」「そろうまで「聞く」は押せない」「入力欄は画面の幅に収める」。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { readFileSync } from "node:fs";
import { button, click, render, section, setup, tab, teardown, type, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const form = (el: Element) => section(el, "聞く")?.querySelector("form") as HTMLFormElement;
const field = (el: Element, name: string) =>
  form(el).querySelector(`[aria-label="${name}"]`) as HTMLInputElement;

test("AC-1: 下のタブは「答える」「聞く」「マイページ」の 3 つ。初めは答える", async () => {
  const el = await render();
  const nav = el.querySelector('nav[aria-label="画面"]') as Element;
  expect([...nav.querySelectorAll("button")].map((b) => b.textContent?.trim())).toEqual([
    "答える",
    "聞く",
    "マイページ",
  ]);
  expect(section(el, "答える")).not.toBeNull();
  await tab(el, "聞く");
  expect(section(el, "聞く")).not.toBeNull();
  expect(section(el, "答える")).toBeNull();
});

test("AC-2: 聞くの欄は 迷っていること (30 字)・A (15 字)・B (15 字)・時間 (1・6・24 時間)。ひとことの欄はない", async () => {
  const el = await render();
  await tab(el, "聞く");
  expect(field(el, "迷っていること").maxLength).toBe(30);
  expect(field(el, "A").maxLength).toBe(15);
  expect(field(el, "B").maxLength).toBe(15);
  const hours = [
    ...form(el).querySelectorAll('fieldset[aria-label="時間"] input[type="radio"]'),
  ] as HTMLInputElement[];
  expect(hours.map((r) => r.closest("label")?.textContent?.trim())).toEqual(["1 時間", "6 時間", "24 時間"]);
  expect(form(el).querySelectorAll("input:not([type=radio]), textarea").length).toBe(3);
});

test("AC-3: そろうまで「聞く」は押せない。押すと POST questions を送り、マイページに移る", async () => {
  const el = await render();
  await tab(el, "聞く");
  const go = () => button(form(el), "聞く") as HTMLButtonElement;
  expect(go().disabled).toBe(true);
  await type(field(el, "迷っていること"), "黒のコートか、紺のコートか");
  await type(field(el, "A"), "黒");
  expect(go().disabled).toBe(true);
  await type(field(el, "B"), "紺");
  expect(go().disabled).toBe(false);
  await click(go());
  expect(w.calls).toContain(
    'POST questions {"body":"黒のコートか、紺のコートか","a":"黒","b":"紺","hours":1}',
  );
  expect(section(el, "マイページ")).not.toBeNull();
});

test("AC-4: 個人が分かる文は送らずに止め、何が見つかったかを出す", async () => {
  const el = await render();
  await tab(el, "聞く");
  await type(field(el, "迷っていること"), "yoru@example.com に送る?");
  await type(field(el, "A"), "送る");
  await type(field(el, "B"), "送らない");
  await click(button(form(el), "聞く"));
  expect(w.calls.some((c) => c.startsWith("POST questions"))).toBe(false);
  expect(el.querySelector('[role="alert"]')?.textContent).toBe(
    "個人が分かることは書けません (メールアドレス)",
  );
});

test("AC-5: サーバーが断ったら、その文を出し、入力は残す", async () => {
  w.routes.questions = () => [400, { error: "聞いている二択は 5 つまで" }];
  const el = await render();
  await tab(el, "聞く");
  await type(field(el, "迷っていること"), "海か山か");
  await type(field(el, "A"), "海");
  await type(field(el, "B"), "山");
  await click(button(form(el), "聞く"));
  expect(el.querySelector('[role="alert"]')?.textContent).toBe("聞いている二択は 5 つまで");
  expect(field(el, "迷っていること").value).toBe("海か山か");
});

test("AC-6: 入力欄は画面の幅に収める (style.css の .ask input に min-width: 0 と width: 100% か flex: 1)", () => {
  const css = readFileSync("src/style.css", "utf8").replace(/\s+/g, " ");
  const rule = css.match(/\.ask input[^{]*\{([^}]*)\}/)?.[1] ?? "";
  expect(rule).toMatch(/min-width: 0/);
  expect(rule).toMatch(/width: 100%|flex: 1/);
  expect(css).toMatch(/box-sizing: border-box/);
});
