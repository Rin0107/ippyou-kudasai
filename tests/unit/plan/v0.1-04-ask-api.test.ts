// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// POST /api/questions: 二択を投げる (体験の核 1)。持ち主:「30文字まで」(問い)・選択肢 15 字・時間は 1・6・24 時間。
// 規約に同意していなければ 403。個人が分かることは 400 (最重要の指定)。1 時間に 10 件・聞いている二択は 5 つまで。
import { beforeEach, expect, test, vi } from "vitest";

const sw = vi.hoisted(() => ({
  generateRegistrationOptions: vi.fn(async () => ({ challenge: "c" })),
  generateAuthenticationOptions: vi.fn(async () => ({ challenge: "c" })),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}));
vi.mock("@simplewebauthn/server", () => sw);

import { HOUR, NOW, world } from "./worker-harness";

let w: ReturnType<typeof world>;
beforeEach(() => {
  w = world(sw);
});
const ok = { body: "黒のコートか、紺のコートか", a: "黒", b: "紺", hours: 6 };
const post = (cookie: string, body: unknown, now = NOW) => w.call("POST", "questions", { cookie, now, body });

test("AC-1: 投げた二択は 201 で ID を返し、締め切りは時間のあと。前後の空白は落とす", async () => {
  const cookie = await w.member();
  const r = await post(cookie, { ...ok, body: "  黒のコートか、紺のコートか ", a: " 黒 " });
  expect(r.status).toBe(201);
  expect(r.body).toEqual({ id: expect.stringMatching(/^[A-Za-z0-9_-]{8,64}$/) });
  expect(w.d1.rows("SELECT body, a, b, closes_at FROM questions")).toEqual([
    { body: "黒のコートか、紺のコートか", a: "黒", b: "紺", closes_at: NOW + 6 * HOUR },
  ]);
});

test("AC-2: 問いは 30 字・選択肢は 15 字まで。空・時間が 1・6・24 以外・A と B が同じは 400", async () => {
  const cookie = await w.member();
  expect((await post(cookie, { ...ok, body: "あ".repeat(30) })).status).toBe(201);
  const long = await post(cookie, { ...ok, body: "あ".repeat(31) });
  expect([long.status, long.body]).toEqual([400, { error: "問いは 30 字まで" }]);
  const longA = await post(cookie, { ...ok, a: "い".repeat(16) });
  expect([longA.status, longA.body]).toEqual([400, { error: "選択肢は 15 字まで" }]);
  for (const bad of [
    { ...ok, body: "  " },
    { ...ok, b: "" },
    { ...ok, hours: 2 },
    { ...ok, hours: "6" },
    { body: "x" },
  ])
    expect((await post(cookie, bad)).status, JSON.stringify(bad)).toBe(400);
  const same = await post(cookie, { ...ok, a: "黒", b: " 黒" });
  expect([same.status, same.body]).toEqual([400, { error: "A と B が同じ" }]);
});

test("AC-3: 個人が分かる問い・選択肢は 400 で、何が見つかったかを返す。残らない", async () => {
  const cookie = await w.member();
  const r = await post(cookie, { ...ok, body: "090-1234-5678 にかける?" });
  expect([r.status, r.body]).toEqual([400, { error: "個人が分かることは書けません (電話番号)" }]);
  const r2 = await post(cookie, { ...ok, b: "@taro_123" });
  expect(r2.body).toEqual({ error: "個人が分かることは書けません (SNS の ID)" });
  expect(w.d1.rows("SELECT id FROM questions")).toEqual([]);
});

test("AC-4: 規約に同意していなければ 403。ログインしていなければ 401", async () => {
  const cookie = await w.signUp();
  const r = await post(cookie, ok);
  expect([r.status, r.body]).toEqual([403, { error: "規約に同意していない" }]);
  expect((await w.call("POST", "questions", { body: ok })).status).toBe(401);
});

test("AC-5: 聞いている (締め切り前の) 二択は 5 つまで。締め切れば また聞ける", async () => {
  const cookie = await w.member();
  for (let i = 0; i < 5; i++)
    expect((await post(cookie, { ...ok, hours: 1, body: `問い${i}` }, NOW + i)).status).toBe(201);
  const r = await post(cookie, { ...ok, body: "6 つめ" }, NOW + 10);
  expect([r.status, r.body]).toEqual([400, { error: "聞いている二択は 5 つまで" }]);
  expect((await post(cookie, { ...ok, body: "締め切りのあと" }, NOW + HOUR + 10)).status).toBe(201);
});

test("AC-6: 同じ人は 1 時間に 10 件まで (429)。1 時間たてばまた聞ける", async () => {
  const cookie = await w.member();
  for (let i = 0; i < 10; i++) {
    expect(
      (await post(cookie, { ...ok, hours: 1, body: `問い${i}` }, NOW + i * 60_000)).status,
      String(i),
    ).toBe(201);
    w.d1.db.exec("UPDATE questions SET closes_at = 0");
  }
  const r = await post(cookie, { ...ok, body: "11 件め" }, NOW + 10 * 60_000);
  expect([r.status, r.body]).toEqual([429, { error: "少し待ってください" }]);
  expect((await post(cookie, { ...ok, body: "1 時間あと" }, NOW + HOUR + 60_000)).status).toBe(201);
});
