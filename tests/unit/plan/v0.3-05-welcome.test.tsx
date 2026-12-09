// @vitest-environment happy-dom
// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 1 (2026-11-29): はじめの画面に開発用の goal の文がそのまま出ていて、見出しもローマ字の「ippyou-kudasai」。
// 見出しは「一票ください」、説明は idea.md の一言「迷った二択に、知らない誰かが数分で票をくれる」。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../../src/google", () => pk);

import { render, setup, teardown, type World } from "./app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

test("AC-1: ログインの前の画面: 見出しは「一票ください」、説明は「迷った二択に、知らない誰かが数分で票をくれる」。goal の文はない", async () => {
  w.routes.me = () => [401, { error: "ログインしていない" }];
  const el = await render();
  expect(el.querySelector("h1")?.textContent).toBe("一票ください");
  expect(el.textContent).toContain("迷った二択に、知らない誰かが数分で票をくれる");
  expect(el.querySelector('[data-testid="goal"]')).toBeNull();
  expect(el.textContent).not.toContain("ippyou-kudasai");
  expect(el.textContent).not.toContain("自分の二択が先に回り、票の割合を見て");
});

test("AC-2: ログインしたあとの画面 (下のタブがある画面) の見出しも「一票ください」", async () => {
  const el = await render();
  expect(el.querySelector('nav[aria-label="画面"]')).not.toBeNull();
  expect(el.querySelector("h1")?.textContent).toBe("一票ください");
  expect(el.textContent).not.toContain("ippyou-kudasai");
});

test("AC-3: 読み込めなかったときの画面の見出しも「一票ください」", async () => {
  w.routes.profile = () => [500, { error: "壊れた" }];
  const el = await render();
  expect(el.querySelector('[role="alert"]')).not.toBeNull();
  expect(el.querySelector("h1")?.textContent).toBe("一票ください");
});
