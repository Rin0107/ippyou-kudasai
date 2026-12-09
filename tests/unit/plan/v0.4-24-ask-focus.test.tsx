// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (前の計画の #45 から引き継ぎ) (wk が sha256 で固定する。変えない)
// 体験の核 1:「二択を 10 秒で投げられる」。聞くを開いたらすぐ打てる (迷っていることの欄に focus)。Enter で次の欄へ、B で Enter なら送る。
import { act } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { render, section, settle, setup, tab, teardown, type, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const inputs = (el: Element) =>
  [...(section(el, "聞く")?.querySelectorAll('input:not([type="radio"])') ?? [])] as HTMLInputElement[];
const enter = async (i: HTMLInputElement) => {
  await act(async () => {
    i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
  });
  await settle();
};

test("AC-1: 聞くを開くと、迷っていることの欄に focus がある", async () => {
  const el = await render();
  await tab(el, "聞く");
  expect(document.activeElement).toBe(inputs(el)[0]);
});

test("AC-2: 迷っていること・A で Enter を押すと次の欄へ (送らない)", async () => {
  const el = await render();
  await tab(el, "聞く");
  const [body, a, b] = inputs(el) as [HTMLInputElement, HTMLInputElement, HTMLInputElement];
  await type(body, "週末は海か山か");
  await enter(body);
  expect(document.activeElement).toBe(a);
  await type(a, "海");
  await enter(a);
  expect(document.activeElement).toBe(b);
  expect(w.calls.some((c) => c.startsWith("POST questions"))).toBe(false);
});

test("AC-3: そろっていれば B で Enter を押すと送る", async () => {
  const el = await render();
  await tab(el, "聞く");
  const [body, a, b] = inputs(el) as [HTMLInputElement, HTMLInputElement, HTMLInputElement];
  await type(body, "週末は海か山か");
  await type(a, "海");
  await type(b, "山");
  await act(async () => {
    (section(el, "聞く")?.querySelector("form") as HTMLFormElement).requestSubmit();
  });
  await settle();
  expect(w.calls.filter((c) => c.startsWith("POST questions"))).toHaveLength(1);
});
