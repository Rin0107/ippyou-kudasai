// Worker の入口と API を、通しで確かめる (D1 はテスト用の SQLite、Google の公開鍵はテストの鍵に差し替え)。
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { CLIENT_ID, mint, stubGoogleCerts } from "./google-key";

import { TERMS_VERSION } from "../../src/terms";
import { MAX_BODY_BYTES, readJson } from "../../src/worker/api";
import { Store } from "../../src/worker/db";
import worker, { route, type Env } from "../../src/worker/index";
import { fakeEnv } from "./fake-d1";

const ORIGIN = "https://closet.example.workers.dev";
const NOW = 1_800_000_000_000;
let env: Env;
let d1: ReturnType<typeof fakeEnv>["d1"];

beforeEach(() => {
  const f = fakeEnv();
  d1 = f.d1;
  env = {
    ...f.env,
    ORIGIN,
    GOOGLE_CLIENT_ID: CLIENT_ID,
    ASSETS: {
      fetch: async (r: Request) => new Response(`asset ${new URL(r.url).pathname}`),
    } as unknown as Fetcher,
  };
  stubGoogleCerts();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function req(
  method: string,
  path: string,
  opts: { body?: unknown; cookie?: string; origin?: string | null; type?: string } = {},
) {
  const headers: Record<string, string> = {};
  if (opts.origin !== null) headers.Origin = opts.origin ?? ORIGIN;
  if (opts.cookie) headers.Cookie = opts.cookie;
  if (opts.body !== undefined) headers["Content-Type"] = opts.type ?? "application/json";
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers,
    body:
      opts.body === undefined
        ? undefined
        : typeof opts.body === "string"
          ? opts.body
          : JSON.stringify(opts.body),
  });
}

async function call(method: string, path: string, opts: Parameters<typeof req>[2] = {}) {
  const res = await worker.fetch(req(method, path, opts), env);
  return { res, body: (await res.json()) as Record<string, unknown> };
}

let subs = 0;

/** Google から戻った id_token を渡すところまで。 */
async function googleIn(sub: string, cookie?: string) {
  const s = await call("POST", "/api/auth/google/start", cookie === undefined ? {} : { cookie });
  const q = new URL(s.body.url as string).searchParams;
  const idToken = await mint({ sub, nonce: q.get("nonce") });
  return call("POST", "/api/auth/google/finish", {
    body: { state: q.get("state"), idToken },
    ...(cookie === undefined ? {} : { cookie }),
  });
}

/** Google で入った Cookie を返す (sub を変えれば別の人)。 */
async function signUp(sub = `sub-${++subs}`): Promise<string> {
  const v = await googleIn(sub);
  expect(v.body).toEqual({ ok: true });
  return (v.res.headers.get("Set-Cookie") as string).split(";")[0] as string;
}

describe("入口", () => {
  test("/api/ の外は静的ファイルに守りのヘッダーを付けて返す", async () => {
    const res = await worker.fetch(new Request(`${ORIGIN}/a/b`), env);
    expect(await res.text()).toBe("asset /a/b");
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect(res.headers.get("Cache-Control")).toBeNull();
  });

  test("GET 以外は Origin が同じときだけ (ないとき・違うときは 403)", async () => {
    for (const origin of [null, "https://evil.example", "http://closet.example.workers.dev"]) {
      const { res, body } = await call("POST", "/api/auth/google/start", { origin });
      expect(res.status).toBe(403);
      expect(body).toEqual({ error: "origin が違う" });
    }
    expect((await call("POST", "/api/auth/google/start")).res.status).toBe(200);
  });

  test("ログインしていなければ 401 で、Cookie を消す", async () => {
    for (const [m, p] of [
      ["GET", "/api/me"],
      ["GET", "/api/profile"],
      ["DELETE", "/api/account"],
    ] as const) {
      const { res, body } = await call(m, p, { cookie: "__Host-sid=" + "A".repeat(43) });
      expect(res.status).toBe(401);
      expect(body).toEqual({ error: "ログインしていない" });
      expect(res.headers.get("Set-Cookie")).toBe(
        "__Host-sid=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Strict",
      );
      expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    }
  });

  test("中で失敗すれば中身を出さず 500 (ログは固定の文だけ)", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    env.DB = {
      prepare: () => {
        throw new Error("secret detail");
      },
    } as never;
    const cookie = "__Host-sid=" + "A".repeat(43);
    const { res, body } = await call("GET", "/api/me", { cookie });
    expect(res.status).toBe(500);
    expect(body).toEqual({ error: "失敗した" });
    expect(err).toHaveBeenCalledWith("api: 処理に失敗した");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    err.mockRestore();
  });
});

describe("ログイン (Google だけ)", () => {
  test("Google で入ると、セッションの Cookie が付き、me が通る。sub はそのまま残さない", async () => {
    const cookie = await signUp("google-sub-1");
    expect(cookie).toMatch(/^__Host-sid=[A-Za-z0-9_-]{43}$/);
    expect((await call("GET", "/api/me", { cookie })).body).toEqual({ signedIn: true });
    expect(JSON.stringify(d1.rows("SELECT * FROM google_logins"))).not.toContain("google-sub-1");
    expect(d1.rows("SELECT * FROM google_logins")).toHaveLength(1);
  });

  test("start は Google の URL (openid だけ・戻り先は ORIGIN の /・nonce と state)", async () => {
    const { body } = await call("POST", "/api/auth/google/start");
    const u = new URL(body.url as string);
    expect(`${u.origin}${u.pathname}`).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      client_id: CLIENT_ID,
      redirect_uri: `${ORIGIN}/`,
      response_type: "id_token",
      scope: "openid",
      prompt: "select_account",
    });
    expect(u.searchParams.get("nonce")).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(u.searchParams.get("state")).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  test("同じ Google ならいつも同じ人。ログアウトで消える", async () => {
    const a = await signUp("same");
    const out = await call("POST", "/api/auth/logout", { cookie: a });
    expect(out.res.headers.get("Set-Cookie")).toContain("Max-Age=0");
    expect((await call("GET", "/api/me", { cookie: a })).body).not.toEqual({ signedIn: true });
    const b = await signUp("same");
    expect(b).not.toBe(a);
    expect(d1.rows("SELECT * FROM users")).toHaveLength(1);
  });

  test("パスキーのころのセッションが残っていれば、その人に Google をつなぐ (引き継ぎ)。2 つ目の Google はつながない", async () => {
    const old = await signUp("first");
    d1.db.exec("DELETE FROM google_logins"); // パスキーのころの人 (Google がつながっていない) にする
    const v = await googleIn("second", old);
    expect(v.body).toEqual({ ok: true });
    expect(d1.rows("SELECT * FROM users")).toHaveLength(1);
    const again = await googleIn("third", old);
    expect(again.body).toEqual({ ok: true });
    expect(d1.rows("SELECT * FROM users")).toHaveLength(2);
  });

  test("確かめられなければ 401 (Cookie なし)。state は 1 回だけ。形が違えば 400", async () => {
    const s = await call("POST", "/api/auth/google/start");
    const q = new URL(s.body.url as string).searchParams;
    const wrongNonce = await call("POST", "/api/auth/google/finish", {
      body: { state: q.get("state"), idToken: await mint({ sub: "x", nonce: "other" }) },
    });
    expect(wrongNonce.res.status).toBe(401);
    expect(wrongNonce.body).toEqual({ error: "Google でのログインを確かめられない" });
    expect(wrongNonce.res.headers.get("Set-Cookie")).toBeNull();
    const reuse = await call("POST", "/api/auth/google/finish", {
      body: { state: q.get("state"), idToken: await mint({ sub: "x", nonce: q.get("nonce") }) },
    });
    expect(reuse.res.status).toBe(401);
    for (const body of [
      {},
      { state: "a/b", idToken: "a.b.c" },
      { state: "a", idToken: "a.b" },
      { state: "a", idToken: `a.b.${"c".repeat(4096)}` },
    ])
      expect((await call("POST", "/api/auth/google/finish", { body })).res.status).toBe(400);
    expect(
      (await call("POST", "/api/auth/google/finish", { body: "{", type: "application/json" })).res.status,
    ).toBe(400);
  });

  test("クライアント ID がなければ 503 (準備ができていない)", async () => {
    for (const id of [undefined, ""]) {
      env.GOOGLE_CLIENT_ID = id;
      for (const p of ["start", "finish"]) {
        const { res, body } = await call("POST", `/api/auth/google/${p}`);
        expect(res.status).toBe(503);
        expect(body).toEqual({ error: "Google のログインの準備ができていない" });
      }
    }
  });

  test("パスキーの道はもうない", async () => {
    const cookie = await signUp();
    for (const p of [
      "auth/register/options",
      "auth/login/options",
      "auth/register/verify",
      "auth/login/verify",
    ])
      expect((await call("POST", `/api/${p}`, { cookie, body: {} })).res.status, p).toBe(404);
  });
});

describe("利用者の API", () => {
  test("Spec_OwnerOnly: API でも、ほかの人のプロフィールには届かない (同意は本人の分だけ)", async () => {
    const a = await signUp();
    const b = await signUp();
    expect((await call("POST", "/api/agree", { cookie: a, body: { version: TERMS_VERSION } })).body).toEqual({
      ok: true,
    });
    expect((await call("GET", "/api/profile", { cookie: b })).body).toEqual({
      agreedVersion: 0,
      termsVersion: TERMS_VERSION,
    });
    expect((await call("GET", "/api/profile", { cookie: a })).body).toEqual({
      agreedVersion: TERMS_VERSION,
      termsVersion: TERMS_VERSION,
    });
    // 利用者 ID を道に入れても、ほかの人のプロフィールは引けない
    const ua = (d1.rows("SELECT id FROM users ORDER BY created_at, id")[0] as { id: string }).id;
    expect((await call("GET", `/api/profile/${ua}`, { cookie: b })).res.status).toBe(404);
  });

  test("アカウントを消すと全部消え、Cookie も消える", async () => {
    const cookie = await signUp();
    await call("POST", "/api/agree", { cookie, body: { version: TERMS_VERSION } });
    expect(
      (await call("POST", "/api/questions", { cookie, body: { body: "問い", a: "A", b: "B", hours: 1 } })).res
        .status,
    ).toBe(201);
    const del = await call("DELETE", "/api/account", { cookie });
    expect(del.body).toEqual({ ok: true });
    expect(del.res.headers.get("Set-Cookie")).toContain("Max-Age=0");
    for (const t of ["users", "google_logins", "logins", "profiles", "questions"])
      expect(d1.rows(`SELECT * FROM ${t}`)).toHaveLength(0);
  });

  test("知らない道・形の違う ID・深すぎる道は 404", async () => {
    const cookie = await signUp();
    for (const [m, p] of [
      ["GET", "/api/nope"],
      ["GET", "/api/profile/a"],
      ["PUT", "/api/questions"],
      ["GET", "/api/questions/a/other/x"],
      ["POST", "/api/agree/a"],
      ["POST", "/api/me"],
    ] as const) {
      expect((await call(m, p, { cookie })).res.status, `${m} ${p}`).toBe(404);
    }
  });
});

describe("二択と票", () => {
  const T = Date.now(); // signUp のセッションは今の時刻で作られる
  const at = async (method: string, path: string, opts: Parameters<typeof req>[2] = {}) => {
    const res = await route(req(method, path, opts), env, T);
    return { status: res.status, text: await res.text() };
  };
  const userIds = () => (d1.rows("SELECT id FROM users") as { id: string }[]).map((u) => u.id);

  /** 登録して同意した Cookie と、その利用者 ID */
  async function member(): Promise<{ cookie: string; id: string }> {
    const before = new Set(userIds());
    const cookie = await signUp();
    const id = userIds().find((u) => !before.has(u)) as string;
    const p = JSON.parse((await at("GET", "/api/profile", { cookie })).text) as { termsVersion: string };
    await at("POST", "/api/agree", { cookie, body: { version: p.termsVersion } });
    return { cookie, id };
  }

  test("Spec_VoteOwnerOnly: deck・mine・voted のどの答えにも、ほかの人の票の choice と利用者 ID が出ない", async () => {
    const users = [await member(), await member(), await member()];
    const qs: string[] = [];
    for (const [i, u] of users.entries()) {
      const r = await at("POST", "/api/questions", {
        cookie: u.cookie,
        body: { body: `問い${i}`, a: "右", b: "左", hours: 1 },
      });
      qs.push((JSON.parse(r.text) as { id: string }).id);
    }
    const others = (me: string) => users.filter((u) => u.id !== me).map((u) => u.id);
    const decks = [];
    for (const u of users) decks.push({ u, text: (await at("GET", "/api/deck", { cookie: u.cookie })).text });
    // 3 人がそれぞれ、ほかの 2 人の二択に入れる (1 人めは a、ほかは b)
    for (const [i, u] of users.entries())
      for (const [j, q] of qs.entries())
        if (i !== j)
          expect(
            (
              await at("POST", `/api/questions/${q}/vote`, {
                cookie: u.cookie,
                body: { choice: i === 0 ? "a" : "b" },
              })
            ).status,
          ).toBe(200);
    for (const u of users) decks.push({ u, text: (await at("GET", "/api/deck", { cookie: u.cookie })).text });
    const store = new Store(env);
    for (const u of users) {
      const mine = await store.mine(u.id, T);
      const voted = await store.voted(u.id, T);
      expect(mine).toHaveLength(1);
      expect(Object.keys(mine[0] as object).sort()).toEqual(
        ["a", "b", "body", "closesAt", "decided", "id", "votesA", "votesB"].sort(),
      );
      // 自分の票だけ (mine) が付く
      expect(voted.map((v) => v.mine)).toEqual([u === users[0] ? "a" : "b", u === users[0] ? "a" : "b"]);
      for (const text of [JSON.stringify(mine), JSON.stringify(voted)])
        for (const o of [...others(u.id), u.id]) expect(text).not.toContain(o);
    }
    for (const { u, text } of decks) {
      for (const o of [...others(u.id), u.id]) expect(text).not.toContain(o);
      expect(text).not.toMatch(/choice|votes|user/i);
    }
  });
});

describe("本文", () => {
  test("JSON でなければ・上限を超えれば・壊れていれば null。上限ちょうどは読む", async () => {
    const mk = (body: string, type = "application/json") =>
      new Request(ORIGIN, { method: "POST", body, headers: { "Content-Type": type } });
    expect(await readJson(mk('{"a":1}'))).toEqual({ a: 1 });
    expect(await readJson(mk('{"a":1}', "text/plain"))).toBeNull();
    expect(await readJson(new Request(ORIGIN, { method: "POST", body: "{}" }))).toBeNull();
    expect(await readJson(new Request(ORIGIN, { method: "POST" }))).toBeNull();
    expect(await readJson(mk("{"))).toBeNull();
    const at = `"${"a".repeat(MAX_BODY_BYTES - 2)}"`;
    expect(await readJson(mk(at))).toBe("a".repeat(MAX_BODY_BYTES - 2));
    expect(await readJson(mk(`"${"a".repeat(MAX_BODY_BYTES - 1)}"`))).toBeNull();
  });
  test("route は時刻を受け取る (期限の切れたセッションは通らない)", async () => {
    const cookie = await signUp();
    expect(
      (await route(req("GET", "/api/me", { cookie }), env, Date.now() + 31 * 24 * 3600 * 1000)).status,
    ).toBe(401);
    expect(NOW).toBeGreaterThan(0);
  });
});
