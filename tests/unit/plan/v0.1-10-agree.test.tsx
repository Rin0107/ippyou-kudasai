// @vitest-environment happy-dom
// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 持ち主の最重要の指定: 初めて使うときに、規約とポリシーへの同意を 1 回だけもらう (読めるリンクつき)。変えたときはもう一度。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { button, click, dialog, render, setup, teardown, type World } from "./app-harness";

let w: World;
let agreed: number;
beforeEach(() => {
  w = setup();
  agreed = 0;
  w.routes.profile = () => [200, { agreedVersion: agreed, termsVersion: 1 }];
  w.routes.agree = () => {
    agreed = 1;
    return [200, { ok: true }];
  };
});
afterEach(teardown);

const agreeScreen = () => document.querySelector('main[aria-label="同意"]');
const box = () => agreeScreen()?.querySelector<HTMLInputElement>('input[type="checkbox"]');

test("AC-1: 同意していなければ同意の画面が出て、下のタブは出ない", async () => {
  const el = await render();
  expect(agreeScreen()).not.toBeNull();
  expect(el.querySelector('nav[aria-label="画面"]')).toBeNull();
  expect(agreeScreen()?.textContent).toContain("利用規約とプライバシーポリシーに同意する");
});

test("AC-2: 同意の画面から規約とポリシーを読める", async () => {
  await render();
  await click(button(agreeScreen() as Element, "利用規約"));
  expect(dialog("利用規約")).not.toBeNull();
  await click(button(dialog("利用規約") as Element, "閉じる"));
  await click(button(agreeScreen() as Element, "プライバシーポリシー"));
  expect(dialog("プライバシーポリシー")).not.toBeNull();
});

test("AC-3: チェックを入れるまで「同意してはじめる」は押せない。押すと今の版で同意を送り、下のタブが出る", async () => {
  const el = await render();
  const go = button(agreeScreen() as Element, "同意してはじめる") as HTMLButtonElement;
  expect(go.disabled).toBe(true);
  await click(box());
  expect(go.disabled).toBe(false);
  await click(go);
  expect(w.calls).toContain('POST agree {"version":1}');
  expect(agreeScreen()).toBeNull();
  expect(el.querySelector('nav[aria-label="画面"]')).not.toBeNull();
});

test("AC-4: 規約の版が上がったら (同意した版 < 今の版)、もう一度同意の画面が出る", async () => {
  w.routes.profile = () => [200, { agreedVersion: 1, termsVersion: 2 }];
  await render();
  expect(agreeScreen()).not.toBeNull();
});
