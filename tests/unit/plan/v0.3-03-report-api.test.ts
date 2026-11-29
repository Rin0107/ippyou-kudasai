// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)。v0.2 の計画の写し
// POST /api/questions/:id/report (通報)。3 人の通報で自動で非表示 (idea.md ## 守り)。誰が通報したかは出さない。
import { beforeEach, expect, test, vi } from "vitest";

const sw = vi.hoisted(() => ({
  generateRegistrationOptions: vi.fn(async () => ({ challenge: "c" })),
  generateAuthenticationOptions: vi.fn(async () => ({ challenge: "c" })),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}));
vi.mock("@simplewebauthn/server", () => sw);

import { world } from "./worker-harness";

let w: ReturnType<typeof world>;
beforeEach(() => {
  w = world(sw);
});

test("AC-1: 通報は {ok: true}。同じ人の 2 回目も ok だが数えない。自分の二択は 404", async () => {
  const [ua, ub] = [await w.member(), await w.member()];
  const q = await w.ask(ua);
  expect((await w.call("POST", `questions/${q}/report`, { cookie: ub })).body).toEqual({ ok: true });
  expect((await w.call("POST", `questions/${q}/report`, { cookie: ub })).body).toEqual({ ok: true });
  expect(w.d1.rows("SELECT count(*) AS n FROM reports")).toEqual([{ n: 1 }]);
  expect((await w.call("POST", `questions/${q}/report`, { cookie: ua })).status).toBe(404);
});

test("AC-2: 3 人が通報すると、ほかの人の deck から消える。通報した人の deck からはすぐ消える", async () => {
  const ua = await w.member();
  const others = [await w.member(), await w.member(), await w.member(), await w.member()];
  const q = await w.ask(ua);
  const deck = async (c: string) =>
    ((await w.call("GET", "deck", { cookie: c })).body.questions as unknown[]).length;
  await w.call("POST", `questions/${q}/report`, { cookie: others[0] as string });
  expect(await deck(others[0] as string)).toBe(0);
  expect(await deck(others[3] as string)).toBe(1);
  await w.call("POST", `questions/${q}/report`, { cookie: others[1] as string });
  await w.call("POST", `questions/${q}/report`, { cookie: others[2] as string });
  expect(await deck(others[3] as string)).toBe(0);
});

test("AC-3: 通報は規約に同意していなければ 403、ログインしていなければ 401", async () => {
  const ua = await w.member();
  const q = await w.ask(ua);
  expect((await w.call("POST", `questions/${q}/report`, { cookie: await w.signUp() })).status).toBe(403);
  expect((await w.call("POST", `questions/${q}/report`)).status).toBe(401);
});
