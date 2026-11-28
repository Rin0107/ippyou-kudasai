// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 一票くださいの表 (migrations/0002_questions.sql) と、利用者ごとのプロフィール (同意した規約の版だけ。名前は持たない)。
// 持ち主の許可 (2026-11-28): 締め切り前の二択と票の数は誰でも読める。誰がどちらに入れたかは本人と集計にしか使わない。
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { Store } from "../../../src/worker/db";
import { fakeEnv } from "../fake-d1";

const NOW = 1_800_000_000_000;
const KEY = { publicKey: new Uint8Array([1]), counter: 0, transports: [] };

async function setup(foreignKeys = true) {
  const { d1, env } = fakeEnv(foreignKeys);
  const s = new Store(env);
  for (const u of ["ua", "ub"]) await s.createUserWithPasskey(u, `cred-${u}`, KEY, NOW);
  return { d1, s };
}

const cols = (d1: ReturnType<typeof fakeEnv>["d1"], t: string) =>
  (d1.rows(`PRAGMA table_info(${t})`) as { name: string }[]).map((c) => c.name).sort();

test("AC-1: 表 profiles・questions・votes・reports・actions がこの欄で作られる", async () => {
  const { d1 } = await setup();
  expect(cols(d1, "profiles")).toEqual(["agreed_version", "created_at", "user_id"]);
  expect(cols(d1, "questions")).toEqual(
    ["a", "b", "body", "closes_at", "created_at", "decided", "hidden", "id", "user_id"].sort(),
  );
  expect(cols(d1, "votes")).toEqual(["choice", "created_at", "question_id", "user_id"]);
  expect(cols(d1, "reports")).toEqual(["created_at", "question_id", "user_id"]);
  expect(cols(d1, "actions")).toEqual(["action", "created_at", "user_id"]);
});

test("AC-2: 同じ人は同じ二択に 2 票入れられない (表の決まり)。choice は a か b だけ", async () => {
  const { d1 } = await setup();
  d1.db.exec(
    `INSERT INTO questions VALUES ('q1', 'ua', '黒か紺か', '黒', '紺', ${NOW + 1}, NULL, 0, ${NOW})`,
  );
  d1.db.exec(`INSERT INTO votes VALUES ('q1', 'ub', 'a', ${NOW})`);
  expect(() => d1.db.exec(`INSERT INTO votes VALUES ('q1', 'ub', 'b', ${NOW})`)).toThrow();
  expect(() => d1.db.exec(`INSERT INTO votes VALUES ('q1', 'ua', 'c', ${NOW})`)).toThrow();
});

test("AC-3: ensureProfile は 1 回目に作り、2 回目は同じものを返す。agree は同意した版を書く", async () => {
  const { s } = await setup();
  expect(await s.ensureProfile("ua", NOW)).toEqual({ agreedVersion: 0 });
  expect(await s.agree("ua", 2)).toBe(true);
  expect(await s.ensureProfile("ua", NOW)).toEqual({ agreedVersion: 2 });
  expect(await s.getProfile("ub")).toBeNull();
  expect(await s.agree("ub", 2)).toBe(false);
});

test("AC-4: アカウントを消すと、その人の行は新しい表からも全部消える (外部キーに頼らない)。その人の二択への票も消える", async () => {
  const { d1, s } = await setup(false);
  await s.ensureProfile("ua", NOW);
  await s.ensureProfile("ub", NOW);
  d1.db.exec(`INSERT INTO questions VALUES ('q1', 'ua', '問い', 'A', 'B', ${NOW + 1}, NULL, 0, ${NOW})`);
  d1.db.exec(`INSERT INTO questions VALUES ('q2', 'ub', '問い', 'A', 'B', ${NOW + 1}, NULL, 0, ${NOW})`);
  d1.db.exec(`INSERT INTO votes VALUES ('q1', 'ub', 'a', ${NOW}), ('q2', 'ua', 'b', ${NOW})`);
  d1.db.exec(`INSERT INTO reports VALUES ('q1', 'ub', ${NOW}), ('q2', 'ua', ${NOW})`);
  d1.db.exec(`INSERT INTO actions VALUES ('ua', 'vote', ${NOW}), ('ub', 'vote', ${NOW})`);
  await s.deleteUser("ua");
  for (const t of ["profiles", "questions", "votes", "reports", "actions"]) {
    const json = JSON.stringify(d1.rows(`SELECT * FROM ${t}`));
    expect(json, t).not.toContain('"ua"');
    expect(json, t).not.toContain('"q1"');
  }
  expect(d1.rows("SELECT id FROM questions")).toEqual([{ id: "q2" }]);
});

test("AC-5: DATA.md に新しい表と、残す期間 (締め切りから 24 時間で消える) が書かれ、IP を持たないことが書かれている", () => {
  const data = readFileSync("DATA.md", "utf8");
  for (const t of ["profiles", "questions", "votes", "reports", "actions"])
    expect(data, t).toContain(`\`${t}\``);
  expect(data).toContain("同意した規約の版");
  expect(data).toContain("締め切りから 24 時間で消える");
  expect(data).toContain("誰がどちらに入れたかは、本人と集計にしか使わない");
  expect(data).toContain("IP アドレス");
});
