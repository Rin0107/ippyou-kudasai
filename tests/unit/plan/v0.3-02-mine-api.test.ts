// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)。v0.2 の計画の写し
// 体験の核 3: GET /api/mine (聞いたこと)・POST questions/:id/decide (こっちにした)・DELETE questions/:id・GET /api/voted (票を入れた人にも結果が届く)。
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

test("AC-1: mine は自分の二択を新しい順に、票の数とこっちにしたつきで", async () => {
  const [ua, ub, uc] = [await w.member(), await w.member(), await w.member()];
  const q1 = await w.ask(ua, "一つめ", "A", "B", 1, NOW);
  const q2 = await w.ask(ua, "二つめ", "C", "D", 24, NOW + 1);
  await w.vote(ub, q1, "a");
  await w.vote(uc, q1, "a");
  const r = await w.call("GET", "mine", { cookie: ua, now: NOW + 2 });
  expect(r.body).toEqual({
    questions: [
      {
        id: q2,
        body: "二つめ",
        a: "C",
        b: "D",
        closesAt: NOW + 1 + 24 * HOUR,
        votesA: 0,
        votesB: 0,
        decided: null,
      },
      { id: q1, body: "一つめ", a: "A", b: "B", closesAt: NOW + HOUR, votesA: 2, votesB: 0, decided: null },
    ],
  });
  expect((await w.call("GET", "mine", { cookie: ub })).body).toEqual({ questions: [] });
});

test("AC-2: decide は持ち主だけ (ほかの人は 404)。締め切りの前でも後でも決められる", async () => {
  const [ua, ub] = [await w.member(), await w.member()];
  const q = await w.ask(ua);
  expect((await w.call("POST", `questions/${q}/decide`, { cookie: ub, body: { choice: "a" } })).status).toBe(
    404,
  );
  expect((await w.call("POST", `questions/${q}/decide`, { cookie: ua, body: { choice: "x" } })).status).toBe(
    400,
  );
  const r = await w.call("POST", `questions/${q}/decide`, {
    cookie: ua,
    now: NOW + 2 * HOUR,
    body: { choice: "b" },
  });
  expect(r.body).toEqual({ ok: true });
});

test("AC-3: voted は票を入れた人に結果 (自分の票・数・こっちにした) を返す", async () => {
  const [ua, ub, uc] = [await w.member(), await w.member(), await w.member()];
  const q = await w.ask(ua);
  await w.vote(ub, q, "b");
  await w.vote(uc, q, "a");
  await w.call("POST", `questions/${q}/decide`, { cookie: ua, body: { choice: "b" } });
  const r = await w.call("GET", "voted", { cookie: ub });
  expect(r.body).toEqual({
    questions: [
      {
        id: q,
        body: "黒のコートか、紺のコートか",
        a: "黒",
        b: "紺",
        closesAt: NOW + HOUR,
        mine: "b",
        votesA: 1,
        votesB: 1,
        decided: "b",
      },
    ],
  });
});

test("AC-4: DELETE は持ち主だけ。消すと票ごと消え、voted にも出ない", async () => {
  const [ua, ub] = [await w.member(), await w.member()];
  const q = await w.ask(ua);
  await w.vote(ub, q, "a");
  expect((await w.call("DELETE", `questions/${q}`, { cookie: ub })).status).toBe(404);
  expect((await w.call("DELETE", `questions/${q}`, { cookie: ua })).body).toEqual({ ok: true });
  expect(w.d1.rows("SELECT * FROM votes")).toEqual([]);
  expect((await w.call("GET", "voted", { cookie: ub })).body).toEqual({ questions: [] });
});

test("AC-5: 締め切りから 24 時間たった二択は、どの API を呼んでも消えている (sweep)", async () => {
  const [ua, ub] = [await w.member(), await w.member()];
  const q = await w.ask(ua);
  await w.vote(ub, q, "a");
  await w.call("GET", "mine", { cookie: ua, now: NOW + 25 * HOUR + 1 });
  expect(w.d1.rows("SELECT id FROM questions")).toEqual([]);
  expect(w.d1.rows("SELECT * FROM votes")).toEqual([]);
});
