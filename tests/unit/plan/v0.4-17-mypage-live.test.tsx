// @vitest-environment happy-dom
// 計画 v0.4 の受け入れテスト (前の計画の #38 から引き継ぎ) (wk が sha256 で固定する。変えない)
// わくわくポイント:「投げると、数分で 12 対 5 になる」。マイページを開いているあいだは 30 秒ごとに mine と voted を読み直し、票が増えるのが見える。
import { act } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { MINE, NOW, render, section, settle, setup, tab, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(NOW);
});
afterEach(teardown);

const pass = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
  await settle();
};
const count = (p: string) => w.calls.filter((c) => c === p).length;
const item = (el: Element, id: string) =>
  section(el, "マイページ")?.querySelector(`ul[aria-label="聞いたこと"] li[data-id="${id}"]`) as HTMLElement;

test("AC-1: マイページを開いて 30 秒たつと mine と voted をもう一度読み、増えた人数が出る", async () => {
  const el = await render();
  await tab(el, "マイページ");
  expect(item(el, "m1").textContent).toContain("17 人");
  const [m, v] = [count("GET mine"), count("GET voted")];
  w.routes.mine = () => [200, { questions: MINE.map((q) => (q.id === "m1" ? { ...q, votesA: 15 } : q)) }];
  await pass(30_000);
  expect(count("GET mine")).toBe(m + 1);
  expect(count("GET voted")).toBe(v + 1);
  expect(item(el, "m1").textContent).toContain("20 人");
});

test("AC-2: 30 秒より前には読み直さない", async () => {
  const el = await render();
  await tab(el, "マイページ");
  const m = count("GET mine");
  await pass(29_000);
  expect(count("GET mine")).toBe(m);
});

test("AC-3: ほかのタブに移ったら読み直さない (止める)", async () => {
  const el = await render();
  await tab(el, "マイページ");
  await tab(el, "答える");
  const m = count("GET mine");
  await pass(90_000);
  expect(count("GET mine")).toBe(m);
});
