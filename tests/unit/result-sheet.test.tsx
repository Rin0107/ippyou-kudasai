// @vitest-environment happy-dom
// 結果のシート (src/ResultSheet.tsx) の細かいところ: 0 票・決めたことが一覧にも残る・失敗のとき。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../src/google", () => pk);

import { percent } from "../../src/ResultSheet";
import { button, click, dialog, render, section, setup, tab, teardown, type World } from "./plan/app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

const open = async (el: Element, id: string) => {
  await tab(el, "マイページ");
  await click(section(el, "マイページ")?.querySelector(`li[data-id="${id}"] button`));
  return dialog("結果") as HTMLElement;
};

test("割合は四捨五入。票がなければ 0%", () => {
  expect(percent(0, 0)).toBe(0);
  expect(percent(1, 3)).toBe(33);
  expect(percent(2, 3)).toBe(67);
  expect(percent(1, 2)).toBe(50);
});

test("0 票の二択は A・B とも 0% と 0 人", async () => {
  w.routes.mine = () => [
    200,
    {
      questions: [
        { id: "z", body: "問い", a: "A", b: "B", closesAt: Date.now(), votesA: 0, votesB: 0, decided: null },
      ],
    },
  ];
  const el = await render();
  const d = await open(el, "z");
  for (const c of ["a", "b"]) {
    const row = d.querySelector(`[data-choice="${c}"]`) as HTMLElement;
    expect(row.textContent).toContain("0%");
    expect(row.textContent).toContain("0 人");
  }
});

test("B で決めると「山にした」と出て、閉じて開き直しても決めたまま", async () => {
  const el = await render();
  let d = await open(el, "m1");
  await click(button(d.querySelector('[data-choice="b"]') as Element, "こっちにした"));
  expect(w.calls).toContain('POST questions/m1/decide {"choice":"b"}');
  expect(d.textContent).toContain("山にした");
  await click(button(d, "閉じる"));
  await click(section(el, "マイページ")?.querySelector('li[data-id="m1"] button'));
  d = dialog("結果") as HTMLElement;
  expect(d.textContent).toContain("山にした");
  expect(button(d, "こっちにした")).toBeUndefined();
});

test("決めたことを送れなければサーバーの文を出し、「こっちにした」は残る", async () => {
  w.routes["questions/m1/decide"] = () => [409, { error: "締め切りの前は決められません" }];
  const el = await render();
  const d = await open(el, "m1");
  await click(button(d, "こっちにした"));
  expect(d.querySelector('[role="alert"]')?.textContent).toBe("締め切りの前は決められません");
  expect(button(d, "こっちにした")).toBeDefined();
});

test("消す通信そのものが失敗したら「消せませんでした」と出し、シートも一覧も残す", async () => {
  w.routes["questions/m3"] = () => {
    throw new TypeError("network");
  };
  const el = await render();
  const d = await open(el, "m3");
  await click(button(d, "この二択を消す"));
  expect(dialog("結果")?.querySelector('[role="alert"]')?.textContent).toBe("消せませんでした");
  expect(section(el, "マイページ")?.querySelector('li[data-id="m3"]')).not.toBeNull();
});
