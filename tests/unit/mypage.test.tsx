// @vitest-environment happy-dom
// マイページ (src/MyPage.tsx) の細かいところ: 残り時間の境目・開くたびに読む・読めないとき。
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const pk = vi.hoisted(() => ({ startGoogle: vi.fn(), finishGoogle: vi.fn(async () => false) }));
vi.mock("../../src/google", () => pk);

import { remaining, share } from "../../src/MyPage";
import {
  button,
  click,
  dialog,
  HOUR,
  NOW,
  render,
  section,
  setup,
  tab,
  teardown,
  type World,
} from "./plan/app-harness";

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

test("理由のある失敗 (429) ならサーバーの文を出す", async () => {
  w.routes.voted = () => [429, { error: "いまは読めません" }];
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

test("自分が入れた方の割合: 四捨五入、票がなければ 0", () => {
  const q = { id: "x", body: "問い", a: "A", b: "B", closesAt: NOW, decided: null };
  expect(share({ ...q, mine: "a", votesA: 9, votesB: 3 })).toBe(75);
  expect(share({ ...q, mine: "b", votesA: 9, votesB: 3 })).toBe(25);
  expect(share({ ...q, mine: "a", votesA: 1, votesB: 2 })).toBe(33);
  expect(share({ ...q, mine: "b", votesA: 1, votesB: 2 })).toBe(67);
  expect(share({ ...q, mine: "a", votesA: 1, votesB: 7 })).toBe(13);
  expect(share({ ...q, mine: "a", votesA: 0, votesB: 0 })).toBe(0);
});

test("票を入れた二択がなくても、見出しと聞いたことは出る", async () => {
  w.routes.voted = () => [200, { questions: [] }];
  const el = await render();
  await tab(el, "マイページ");
  const page = section(el, "マイページ") as HTMLElement;
  expect([...page.querySelectorAll("h2")].map((h) => h.textContent)).toEqual([
    "票を入れた二択",
    "聞いたこと",
    "設定",
  ]);
  expect(page.querySelectorAll('ul[aria-label="票を入れた二択"] li')).toHaveLength(0);
  expect(page.querySelectorAll('ul[aria-label="聞いたこと"] li')).toHaveLength(3);
});

test("設定: ログアウトに失敗したらサーバーの文を出し、マイページのまま", async () => {
  w.routes["auth/logout"] = () => [429, { error: "いまはできません" }];
  const el = await render();
  await tab(el, "マイページ");
  const s = section(el, "マイページ")?.querySelector('[aria-label="設定"]') as HTMLElement;
  await click(button(s, "ログアウト"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("いまはできません");
  expect(section(el, "マイページ")).not.toBeNull();
});

test("設定: 通信そのものが失敗したら「できませんでした」。お問い合わせは閉じられる", async () => {
  w.routes.account = () => {
    throw new TypeError("network");
  };
  const el = await render();
  await tab(el, "マイページ");
  const s = section(el, "マイページ")?.querySelector('[aria-label="設定"]') as HTMLElement;
  await click(button(s, "アカウントを削除"));
  expect(s.querySelector('[role="alert"]')?.textContent).toBe("できませんでした");
  await click(button(s, "お問い合わせ"));
  await click(button(dialog("お問い合わせ") as Element, "閉じる"));
  expect(dialog("お問い合わせ")).toBeNull();
});

test("パスキーのころの人 (Google がまだ) には、設定に「Google をつなぐ」。移れなければ理由を出す", async () => {
  w.routes["auth/google"] = () => [200, { linked: false }];
  const el = await render();
  await tab(el, "マイページ");
  const set = section(el, "マイページ")?.querySelector('[aria-label="設定"]') as HTMLElement;
  expect(set.textContent).not.toContain("Google でログイン中");
  pk.startGoogle.mockRejectedValueOnce(new Error("x"));
  await click(button(set, "Google をつなぐ"));
  expect(pk.startGoogle).toHaveBeenCalledTimes(1);
  expect(set.textContent).toContain("Google の画面へ移れませんでした");
});
