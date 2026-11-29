// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)。v0.2 の計画の写し
// GET /api/deck (答えるのカード) と POST /api/questions/:id/vote (押すだけ。理由はない)。ひとり 1 票。
// 持ち主の許可 (2026-11-28): 締め切り前の二択と票の数は、ログインした誰でも読める。誰が入れたかは出さない。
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

test("AC-1: deck は ほかの人の締め切り前の二択 (id・問い・A・B・締め切り・聞いた時刻)。自分のは出ない。利用者 ID は出ない", async () => {
  const [ua, ub] = [await w.member(), await w.member()];
  const q = await w.ask(ua);
  const r = await w.call("GET", "deck", { cookie: ub });
  expect(r.status).toBe(200);
  expect(r.body).toEqual({
    questions: [
      { id: q, body: "黒のコートか、紺のコートか", a: "黒", b: "紺", closesAt: NOW + HOUR, createdAt: NOW },
    ],
  });
  expect((await w.call("GET", "deck", { cookie: ua })).body).toEqual({ questions: [] });
  const users = (w.d1.rows("SELECT id FROM users") as { id: string }[]).map((u) => u.id);
  for (const u of users) expect(r.text).not.toContain(u);
});

test("AC-2: vote は a か b。答えは今の票の数。同じ人の 2 回目は 409", async () => {
  const [ua, ub, uc] = [await w.member(), await w.member(), await w.member()];
  const q = await w.ask(ua);
  expect((await w.vote(ub, q, "b")).body).toEqual({ a: 0, b: 1 });
  expect((await w.vote(uc, q, "a")).body).toEqual({ a: 1, b: 1 });
  const dup = await w.vote(ub, q, "a");
  expect([dup.status, dup.body]).toEqual([409, { error: "もう票を入れました" }]);
  expect((await w.call("POST", `questions/${q}/vote`, { cookie: uc, body: { choice: "c" } })).status).toBe(
    400,
  );
});

test("AC-3: 自分の二択・ない二択・締め切りずみには 404", async () => {
  const [ua, ub] = [await w.member(), await w.member()];
  const q = await w.ask(ua);
  expect((await w.vote(ua, q, "a")).status).toBe(404);
  expect((await w.vote(ub, "nope1234", "a")).status).toBe(404);
  expect((await w.vote(ub, q, "a", NOW + HOUR)).status).toBe(404);
});

test("AC-4: 票を入れた二択は次の deck に出ない。票を返した人の二択が先に出る", async () => {
  const [ua, ub, uc] = [await w.member(), await w.member(), await w.member()];
  const qa = await w.ask(ua, "Aさんの問い", "A", "B", 1, NOW);
  const qb = await w.ask(ub, "Bさんの問い", "A", "B", 1, NOW + 1);
  const qc = await w.ask(uc, "Cさんの問い", "A", "B", 1, NOW + 2);
  await w.vote(ub, qc, "a", NOW + 3);
  const deck = await w.call("GET", "deck", { cookie: uc, now: NOW + 4 });
  expect((deck.body.questions as { id: string }[]).map((x) => x.id)).toEqual([qb, qa]);
  await w.vote(uc, qb, "a", NOW + 5);
  const next = await w.call("GET", "deck", { cookie: uc, now: NOW + 6 });
  expect((next.body.questions as { id: string }[]).map((x) => x.id)).toEqual([qa]);
});

test("AC-5: 規約に同意していなければ deck も vote も 403", async () => {
  const ua = await w.member();
  const q = await w.ask(ua);
  const ub = await w.signUp();
  expect((await w.call("GET", "deck", { cookie: ub })).status).toBe(403);
  expect((await w.vote(ub, q, "a")).status).toBe(403);
});

test("AC-6: 同じ人の票は 1 時間に 300 回まで (429)", async () => {
  // ub の利用者 ID は、ub の登録で増えた users の行で決める (v0.2 は OFFSET 1 で順序が決まらず半分落ちた)
  const ids = () => (w.d1.rows("SELECT id FROM users") as { id: string }[]).map((u) => u.id);
  const ua = await w.member();
  const before = ids();
  const ub = await w.member();
  const ubId = ids().find((u) => !before.includes(u)) as string;
  for (let i = 0; i < 300; i++) w.d1.db.exec(`INSERT INTO actions VALUES ('${ubId}', 'vote', ${NOW - i})`);
  const q = await w.ask(ua);
  const r = await w.vote(ub, q, "a");
  expect([r.status, r.body]).toEqual([429, { error: "少し待ってください" }]);
});
