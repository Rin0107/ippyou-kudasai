// API の道と答えの形を細かく確かめる (ミューテーションで見つけた抜けを埋める)。
import { beforeEach, describe, expect, test, vi } from "vitest";

const sw = vi.hoisted(() => ({
  generateRegistrationOptions: vi.fn(async (o: unknown) => ({ challenge: "c", o })),
  generateAuthenticationOptions: vi.fn(async () => ({ challenge: "c" })),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}));
vi.mock("@simplewebauthn/server", () => sw);

import { TERMS_VERSION } from "../../src/terms";
import { routeKey } from "../../src/worker/api";
import worker, { type Env } from "../../src/worker/index";
import { fakeEnv } from "./fake-d1";

const ORIGIN = "https://closet.example.workers.dev";
let env: Env;
let d1: ReturnType<typeof fakeEnv>["d1"];

beforeEach(() => {
  const f = fakeEnv();
  d1 = f.d1;
  env = { ...f.env, ORIGIN, ASSETS: { fetch: async () => new Response("asset") } as unknown as Fetcher };
  let n = 0;
  sw.verifyRegistrationResponse.mockImplementation(async () => ({
    verified: true,
    registrationInfo: { credential: { id: `cred-${++n}`, publicKey: new Uint8Array([1]), counter: 0 } },
  }));
});

type Opts = { body?: unknown; cookie?: string; origin?: string | null; type?: string };

async function call(method: string, path: string, opts: Opts = {}) {
  const headers: Record<string, string> = {};
  if (opts.origin !== null) headers.Origin = opts.origin ?? ORIGIN;
  if (opts.cookie) headers.Cookie = opts.cookie;
  if (opts.body !== undefined) headers["Content-Type"] = opts.type ?? "application/json";
  const body = opts.body === undefined ? undefined : JSON.stringify(opts.body);
  const res = await worker.fetch(new Request(`${ORIGIN}${path}`, { method, headers, body }), env);
  return { res, body: (await res.json()) as Record<string, unknown> };
}

async function signUp(displayName = "わたし"): Promise<string> {
  const o = await call("POST", "/api/auth/register/options", { body: { displayName } });
  const v = await call("POST", "/api/auth/register/verify", {
    body: { challengeId: o.body.challengeId, response: { id: "x" } },
  });
  expect(v.body).toEqual({ ok: true });
  return (v.res.headers.get("Set-Cookie") as string).split(";")[0] as string;
}

test("routeKey: ID を :id に。形の違う ID は null", () => {
  expect(routeKey("GET", "profile")).toBe("GET profile");
  expect(routeKey("POST", "questions/abc/vote")).toBe("POST questions/:id/vote");
  expect(routeKey("DELETE", "questions/abc")).toBe("DELETE questions/:id");
  expect(routeKey("GET", "questions/a.b")).toBeNull();
});

describe("道と答えの形", () => {
  test("答えは JSON (charset つき)。知らない道は「見つからない」、形の違う ID は 400", async () => {
    const cookie = await signUp();
    const nf = await call("GET", "/api/nope", { cookie });
    expect(nf.res.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(nf.body).toEqual({ error: "見つからない" });
    for (const id of ["a.b", ".ab", "ab.", "x".repeat(65)]) {
      const r = await call("DELETE", `/api/questions/${id}`, { cookie });
      expect(r.res.status, id).toBe(400);
      expect(r.body).toEqual({ error: "ID の形が違う" });
    }
    expect((await call("DELETE", `/api/questions/${"x".repeat(64)}`, { cookie })).res.status).toBe(404);
  });

  test("道と方法の組が合わなければ 404 (同意も二択も作らない)", async () => {
    const cookie = await signUp();
    const cases: [string, string, unknown][] = [
      ["POST", "/api/profile", { version: TERMS_VERSION }],
      ["GET", "/api/profile/abc", undefined],
      ["GET", "/api/agree", undefined],
      ["POST", "/api/agree/abc", { version: TERMS_VERSION }],
      ["PUT", "/api/questions", { body: "問い", a: "A", b: "B", hours: 1 }],
      ["POST", "/api/questions/abc/x", { body: "問い", a: "A", b: "B", hours: 1 }],
    ];
    for (const [m, p, body] of cases) {
      expect((await call(m, p, { cookie, body })).res.status, `${m} ${p}`).toBe(404);
    }
    expect((await call("GET", "/api/profile", { cookie })).body.agreedVersion).toBe(0);
    expect(d1.rows("SELECT * FROM questions")).toHaveLength(0);
  });

  test("Content-Type: charset つきの JSON は読み、ないときは 400", async () => {
    const cookie = await signUp();
    const r = await call("POST", "/api/agree", {
      cookie,
      body: { version: TERMS_VERSION },
      type: "application/json; charset=utf-8",
    });
    expect(r.body).toEqual({ ok: true });
    const none = await worker.fetch(
      new Request(`${ORIGIN}/api/agree`, { method: "POST", headers: { Origin: ORIGIN, Cookie: cookie } }),
      env,
    );
    expect(none.status).toBe(400);
    expect(await none.json()).toEqual({ error: "版が違う" });
  });

  test("GET は Origin がなくても通る (読むだけ)。ログインの道は POST だけ", async () => {
    const cookie = await signUp();
    expect((await call("GET", "/api/me", { cookie, origin: null })).body).toEqual({ signedIn: true });
    for (const p of [
      "auth/register/options",
      "auth/login/options",
      "auth/register/verify",
      "auth/login/verify",
      "auth/logout",
    ]) {
      expect((await call("GET", `/api/${p}`)).res.status, p).toBe(401);
    }
  });

  test("ログイン・ログアウトの答えは {ok: true}。表示名は前後の空白を落とし、空なら「形が違う」", async () => {
    const cookie = await signUp(" わたし ");
    expect((sw.generateRegistrationOptions.mock.calls as unknown[][]).at(-1)?.[0]).toMatchObject({
      userName: "わたし",
    });
    expect((await call("POST", "/api/auth/logout", { cookie })).body).toEqual({ ok: true });
    const blank = await call("POST", "/api/auth/register/options", { body: { displayName: "   " } });
    expect(blank.body).toEqual({ error: "形が違う" });
    expect((await call("POST", "/api/auth/login/verify", { body: {} })).body).toEqual({ error: "形が違う" });
  });

  test("アカウントを消すのは DELETE だけ", async () => {
    const cookie = await signUp();
    expect((await call("GET", "/api/account", { cookie })).res.status).toBe(404);
    expect((await call("POST", "/api/account", { cookie })).res.status).toBe(404);
    expect(d1.rows("SELECT * FROM users")).toHaveLength(1);
  });
});
