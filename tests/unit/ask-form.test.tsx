// @vitest-environment happy-dom
// 聞くの画面 (src/AskForm.tsx) の細かいところ: 空白だけ・前後の空白・時間の選び方・A と B の個人の情報・送れない失敗。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../src/google", () => pk);

import { button, click, render, section, setup, tab, teardown, type, type World } from "./plan/app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const form = (el: Element) => section(el, "聞く")?.querySelector("form") as HTMLFormElement;
const field = (el: Element, name: string) =>
  form(el).querySelector(`[aria-label="${name}"]`) as HTMLInputElement;
const go = (el: Element) => button(form(el), "聞く") as HTMLButtonElement;

async function fill(el: Element, body: string, a: string, b: string) {
  await type(field(el, "迷っていること"), body);
  await type(field(el, "A"), a);
  await type(field(el, "B"), b);
}

test("空白だけの欄があると「聞く」は押せない", async () => {
  const el = await render();
  await tab(el, "聞く");
  await fill(el, "海か山か", "海", "   ");
  expect(go(el).disabled).toBe(true);
});

test("前後の空白を落とし、選んだ時間で送る。送ったら入力は空になる", async () => {
  const el = await render();
  await tab(el, "聞く");
  await fill(el, "  海か山か ", " 海", "山  ");
  const radios = [...form(el).querySelectorAll('input[type="radio"]')] as HTMLInputElement[];
  expect(radios.map((r) => r.checked)).toEqual([true, false, false]);
  await click(radios[2]);
  await click(go(el));
  expect(w.calls).toContain('POST questions {"body":"海か山か","a":"海","b":"山","hours":24}');
  await tab(el, "聞く");
  expect(field(el, "迷っていること").value).toBe("");
});

test("B に個人が分かる文があれば、その種類を出して送らない", async () => {
  const el = await render();
  await tab(el, "聞く");
  await fill(el, "どっちに聞く?", "友だち", "090-1234-5678");
  await click(go(el));
  expect(w.calls.some((c) => c.startsWith("POST questions"))).toBe(false);
  expect(el.querySelector('[role="alert"]')?.textContent).toBe("個人が分かることは書けません (電話番号)");
});

test("通信そのものが失敗したら「送れませんでした」と出し、入力は残す", async () => {
  w.routes.questions = () => {
    throw new TypeError("network");
  };
  const el = await render();
  await tab(el, "聞く");
  await fill(el, "海か山か", "海", "山");
  await click(go(el));
  expect(el.querySelector('[role="alert"]')?.textContent).toBe("送れませんでした");
  expect(field(el, "A").value).toBe("海");
  expect(go(el).disabled).toBe(false);
});
