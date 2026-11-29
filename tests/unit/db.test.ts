import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { Store, toBytes } from "../../src/worker/db";
import { fakeEnv } from "./fake-d1";
import { runs } from "./fc";

const NOW = 1_800_000_000_000;
const KEY = { publicKey: new Uint8Array([1, 2, 3]), counter: 0, transports: ["internal"] };

async function setup(...users: string[]) {
  return setupWith(true, ...users);
}

async function setupWith(foreignKeys: boolean, ...users: string[]) {
  const { d1, env } = fakeEnv(foreignKeys);
  const s = new Store(env);
  for (const u of users) await s.createUserWithPasskey(u, `cred-${u}`, KEY, NOW);
  return { d1, s };
}

describe("toBytes", () => {
  test("ArrayBuffer・Uint8Array・数の配列を同じ中身の Uint8Array にする", () => {
    for (const v of [new Uint8Array([1, 2]), new Uint8Array([1, 2]).buffer, [1, 2]]) {
      expect(Array.from(toBytes(v))).toEqual([1, 2]);
    }
  });
  test("BLOB でなければ止まる", () => {
    expect(() => toBytes("x")).toThrow("BLOB でない");
  });
});

describe("ログインの問題 (challenge)", () => {
  test("1 回だけ取り出せ、用途・期限が合わなければ null", async () => {
    const { s, d1 } = await setup();
    await s.putChallenge("c1", "abc", "login", null, NOW + 10);
    expect(await s.takeChallenge("c1", "login", NOW)).toEqual({ challenge: "abc", pendingUser: null });
    expect(await s.takeChallenge("c1", "login", NOW)).toBeNull();
    await s.putChallenge("c2", "x", "register", "u", NOW + 10);
    expect(await s.takeChallenge("c2", "login", NOW)).toBeNull(); // 用途違いでも消える
    expect(d1.rows("SELECT * FROM challenges")).toHaveLength(0);
    await s.putChallenge("c3", "x", "register", "u", NOW + 10);
    expect(await s.takeChallenge("c3", "register", NOW + 10)).toBeNull(); // 期限ちょうどは切れている
    await s.putChallenge("c4", "y", "register", "u", NOW + 11);
    expect(await s.takeChallenge("c4", "register", NOW + 10)).toEqual({ challenge: "y", pendingUser: "u" });
  });
  test("取り出すたびに、期限の切れた問題を掃除する", async () => {
    const { s, d1 } = await setup();
    await s.putChallenge("old", "x", "login", null, NOW);
    await s.putChallenge("live", "y", "login", null, NOW + 1);
    await s.takeChallenge("none", "login", NOW);
    expect(d1.rows("SELECT id FROM challenges")).toEqual([{ id: "live" }]);
  });
});

describe("パスキー", () => {
  test("ID から持ち主・公開鍵・回数・つなぎ方を引き、回数は持ち主のものだけ変わる", async () => {
    const { s } = await setup("a", "b");
    const k = await s.findPasskey("cred-a");
    expect(k).toEqual({
      userId: "a",
      publicKey: new Uint8Array([1, 2, 3]),
      counter: 0,
      transports: ["internal"],
    });
    await s.updateCounter("b", "cred-a", 9); // 持ち主でなければ変わらない
    expect((await s.findPasskey("cred-a"))?.counter).toBe(0);
    await s.updateCounter("a", "cred-a", 9);
    expect((await s.findPasskey("cred-a"))?.counter).toBe(9);
    expect(await s.findPasskey("nope")).toBeNull();
  });
});

describe("セッション", () => {
  test("Spec_NoExpiredAccess: 期限の前だけ利用者が分かり、期限ちょうどからは消える", async () => {
    const { s, d1 } = await setup("a");
    await s.putLogin("a", "h", NOW + 100, NOW);
    expect(await s.findLogin("h", NOW + 99)).toBe("a");
    expect(await s.findLogin("h", NOW + 100)).toBeNull();
    expect(d1.rows("SELECT * FROM logins")).toHaveLength(0);
    expect(await s.findLogin("none", NOW)).toBeNull();
    await s.putLogin("a", "h2", NOW + 100, NOW);
    await s.deleteLogin("h2");
    expect(await s.findLogin("h2", NOW)).toBeNull();
  });
});

describe("持ち主だけ", () => {
  test("Spec_OwnerOnly: ほかの人の二択は「こっちにした」にできず、消せない。ほかの人のプロフィールは変わらない", async () => {
    const { s } = await setup("a", "b");
    await s.addQuestion("a", { id: "q1", body: "問い", a: "A", b: "B", closesAt: NOW + 3_600_000 }, NOW);
    await s.ensureProfile("a", NOW);
    expect(await s.decide("b", "q1", "a")).toBe(false);
    expect(await s.deleteQuestion("b", "q1")).toBe(false);
    expect(await s.mine("b", NOW)).toEqual([]);
    expect(await s.getProfile("b")).toBeNull();
    // a のものは残っている
    expect((await s.mine("a", NOW)).map((q) => [q.id, q.decided])).toEqual([["q1", null]]);
    expect(await s.getProfile("a")).toEqual({ agreedVersion: 0 });
  });

  test("アカウントを消すと、その人の行は全部消え、ほかの人は残る", async () => {
    // 外部キーに頼らない (D1 の設定がどうでも、自分で全部消す)
    const { s, d1 } = await setupWith(false, "a", "b");
    for (const u of ["a", "b"]) {
      await s.putLogin(u, `h${u}`, NOW + 1, NOW);
      await s.ensureProfile(u, NOW);
      await s.addQuestion(u, { id: `q${u}`, body: "問い", a: "A", b: "B", closesAt: NOW + 3_600_000 }, NOW);
    }
    await s.deleteUser("a");
    for (const t of ["users", "passkeys", "logins", "profiles", "questions"]) {
      const col = t === "users" ? "id" : "user_id";
      expect(d1.rows(`SELECT * FROM ${t} WHERE ${col} = 'a'`)).toHaveLength(0);
      expect(d1.rows(`SELECT * FROM ${t} WHERE ${col} = 'b'`)).toHaveLength(1);
    }
  });
});

describe("プロフィール (#5)", () => {
  test("AC-5-1: agree はプロフィールがある人だけ書ける。ほかの人の版は変わらない", async () => {
    const { s } = await setup("ua", "ub");
    await s.ensureProfile("ua", NOW);
    await s.ensureProfile("ub", NOW);
    expect(await s.agree("ua", 3)).toBe(true);
    expect(await s.getProfile("ub")).toEqual({ agreedVersion: 0 });
  });
});

describe("二択の deck (#6)", () => {
  test("AC-6-1: PBT — deck は自分の二択をけっして返さない", async () => {
    const users = ["ua", "ub", "uc"] as const;
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.tuple(fc.constantFrom(...users), fc.integer({ min: -2, max: 3 })), { maxLength: 12 }),
        fc.constantFrom(...users),
        async (qs, me) => {
          const { s } = await setup(...users);
          for (const [i, [owner, hours]] of qs.entries())
            await s.addQuestion(
              owner,
              { id: `q${i}`, body: "問い", a: "A", b: "B", closesAt: NOW + hours * 3_600_000 },
              NOW,
            );
          const mineIds = new Set(qs.flatMap(([owner], i) => (owner === me ? [`q${i}`] : [])));
          for (const q of await s.deck(me, NOW, 50)) expect(mineIds.has(q.id)).toBe(false);
        },
      ),
      runs(),
    );
  });
});
