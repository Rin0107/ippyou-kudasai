// @vitest-environment happy-dom
// マイページ (src/MyPage.tsx) の細かいところ: 残り時間の境目・開くたびに読む・読めないとき。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ register: vi.fn(), login: vi.fn() }));
vi.mock("../../src/passkey", () => pk);

import { remaining } from "../../src/MyPage";
import { HOUR, NOW, render, section, setup, tab, teardown, type World } from "./plan/app-harness";

let w: World;
beforeEach(() => {
  w = setup();
});
afterEach(teardown);

test("残り時間: ちょうど締め切りは「締め切り」、59 分 59 秒は「あと 59 分」、1 時間は「あと 1 時間」、切り捨て", () => {
  expect(remaining(NOW, NOW)).toBe("締め切り");
  expect(remaining(NOW - 1, NOW)).toBe("締め切り");
  expect(remaining(NOW + 59_999, NOW)).toBe("あと 0 分");
  expect(remaining(NOW + HOUR - 1, NOW)).toBe("あと 59 分");
  expect(remaining(NOW + HOUR, NOW)).toBe("あと 1 時間");
  expect(remaining(NOW + 24 * HOUR - 1, NOW)).toBe("あと 23 時間");
});

test("マイページを開くたびに 聞いたこと と 答えたこと を読み直す", async () => {
  const el = await render();
  await tab(el, "マイページ");
  await tab(el, "答える");
  await tab(el, "マイページ");
  expect(w.calls.filter((c) => c === "GET mine")).toHaveLength(2);
  expect(w.calls.filter((c) => c === "GET voted")).toHaveLength(2);
});

test("読めなければサーバーの文を出す", async () => {
  w.routes.voted = () => [500, { error: "いまは読めません" }];
  const el = await render();
  await tab(el, "マイページ");
  expect(section(el, "マイページ")?.querySelector('[role="alert"]')?.textContent).toBe("いまは読めません");
});

test("通信そのものが失敗したら「読み込めませんでした」", async () => {
  w.routes.mine = () => {
    throw new TypeError("network");
  };
  const el = await render();
  await tab(el, "マイページ");
  expect(section(el, "マイページ")?.querySelector('[role="alert"]')?.textContent).toBe(
    "読み込めませんでした",
  );
});
