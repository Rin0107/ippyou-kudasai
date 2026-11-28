// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 二択と票の Store 関数 (src/worker/db.ts)。体験の核 2:「票を返すと自分のが先に回る」順番で答えるのカードを出す。
// 持ち主の許可 (2026-11-28): 締め切り前の二択と票の数は誰でも読める。誰がどちらに入れたかは本人と集計にしか使わない。
import { expect, test } from "vitest";
import { Store } from "../../../src/worker/db";
import { fakeEnv } from "../fake-d1";

const NOW = 1_800_000_000_000;
const HOUR = 3_600_000;
const KEY = { publicKey: new Uint8Array([1]), counter: 0, transports: [] };

async function setup() {
  const { d1, env } = fakeEnv();
  const s = new Store(env);
  for (const u of ["ua", "ub", "uc", "ud"]) await s.createUserWithPasskey(u, `cred-${u}`, KEY, NOW);
  const q = (id: string, user: string, at = NOW, hours = 1) =>
    s.addQuestion(user, { id, body: `問い${id}`, a: "A", b: "B", closesAt: at + hours * HOUR }, at);
  return { d1, s, q };
}

test("AC-1: deck は締め切り前の、自分のでない・まだ票を入れていない二択。利用者 ID は返さない", async () => {
  const { s, q } = await setup();
  await q("q1", "ua");
  await q("q2", "ub");
  await q("q3", "ub", NOW - 2 * HOUR); // 締め切りずみ
  const deck = await s.deck("uc", NOW, 20);
  expect(deck.map((x) => x.id)).toEqual(["q1", "q2"]);
  expect(deck[0]).toEqual({ id: "q1", body: "問いq1", a: "A", b: "B", closesAt: NOW + HOUR, createdAt: NOW });
  expect(JSON.stringify(deck)).not.toMatch(/"u[a-d]"/);
  expect((await s.deck("ua", NOW, 20)).map((x) => x.id)).toEqual(["q2"]);
  expect(await s.vote("uc", "q1", "a", NOW)).toBe("ok");
  expect((await s.deck("uc", NOW, 20)).map((x) => x.id)).toEqual(["q2"]);
});

test("AC-2: 票を多く返した人 (24 時間の票の数) の二択ほど先。同じなら古い順", async () => {
  const { s, q } = await setup();
  await q("qa", "ua", NOW);
  await q("qb", "ub", NOW + 1);
  await q("qd", "ud", NOW + 2);
  await q("x1", "uc", NOW + 3);
  await q("x2", "uc", NOW + 4);
  expect(await s.vote("ub", "x1", "a", NOW + 10)).toBe("ok");
  expect(await s.vote("ub", "x2", "b", NOW + 11)).toBe("ok");
  expect(await s.vote("ud", "x1", "b", NOW + 12)).toBe("ok");
  expect((await s.deck("uc", NOW + 20, 20)).map((x) => x.id)).toEqual(["qb", "qd", "qa"]);
  expect(await s.deck("uc", NOW + 20, 2)).toHaveLength(2);
});

test("AC-3: vote は ok・dup (2 回目)・missing (ない・自分の・締め切りずみ・非表示)。tally は数だけ", async () => {
  const { d1, s, q } = await setup();
  await q("q1", "ua");
  expect(await s.vote("ub", "q1", "b", NOW)).toBe("ok");
  expect(await s.vote("ub", "q1", "a", NOW)).toBe("dup");
  expect(await s.vote("ua", "q1", "a", NOW)).toBe("missing");
  expect(await s.vote("ub", "nope", "a", NOW)).toBe("missing");
  expect(await s.vote("uc", "q1", "a", NOW + HOUR)).toBe("missing");
  d1.db.exec("UPDATE questions SET hidden = 1 WHERE id = 'q1'");
  expect(await s.vote("ud", "q1", "a", NOW)).toBe("missing");
  expect(await s.tally("q1")).toEqual({ a: 0, b: 1 });
});

test("AC-4: mine は自分の二択を新しい順に、票の数と「こっちにした」つきで。decide・deleteQuestion は持ち主だけ", async () => {
  const { d1, s, q } = await setup();
  await q("q1", "ua", NOW);
  await q("q2", "ua", NOW + 1);
  await s.vote("ub", "q1", "a", NOW);
  await s.vote("uc", "q1", "a", NOW);
  await s.vote("ud", "q1", "b", NOW);
  expect(await s.decide("ub", "q1", "a")).toBe(false);
  expect(await s.decide("ua", "q1", "a")).toBe(true);
  const mine = await s.mine("ua", NOW);
  expect(mine.map((x) => x.id)).toEqual(["q2", "q1"]);
  expect(mine[1]).toEqual({
    id: "q1",
    body: "問いq1",
    a: "A",
    b: "B",
    closesAt: NOW + HOUR,
    votesA: 2,
    votesB: 1,
    decided: "a",
  });
  expect(await s.deleteQuestion("ub", "q1")).toBe(false);
  expect(await s.deleteQuestion("ua", "q1")).toBe(true);
  expect(d1.rows("SELECT * FROM votes")).toEqual([]);
  expect((await s.mine("ua", NOW)).map((x) => x.id)).toEqual(["q2"]);
});

test("AC-5: voted は自分が票を入れた二択の結果 (自分の票・数・こっちにした)。ほかの人の票は誰のか分からない", async () => {
  const { s, q } = await setup();
  await q("q1", "ua");
  await s.vote("ub", "q1", "b", NOW);
  await s.vote("uc", "q1", "a", NOW);
  await s.decide("ua", "q1", "b");
  expect(await s.voted("ub", NOW)).toEqual([
    {
      id: "q1",
      body: "問いq1",
      a: "A",
      b: "B",
      closesAt: NOW + HOUR,
      mine: "b",
      votesA: 1,
      votesB: 1,
      decided: "b",
    },
  ]);
  expect(JSON.stringify(await s.voted("ub", NOW))).not.toContain("uc");
  expect(await s.voted("ud", NOW)).toEqual([]);
});

test("AC-6: report は 1 人 1 回。3 人で非表示 (deck に出ない)。自分の二択は通報できない", async () => {
  const { s, q } = await setup();
  await q("q1", "ua");
  expect(await s.report("ua", "q1", NOW)).toBe(false);
  expect(await s.report("ub", "q1", NOW)).toBe(true);
  expect(await s.report("ub", "q1", NOW)).toBe(true);
  expect(await s.report("uc", "q1", NOW)).toBe(true);
  expect((await s.deck("ud", NOW, 20)).map((x) => x.id)).toEqual(["q1"]);
  expect(await s.report("ud", "q1", NOW)).toBe(true);
  expect(await s.deck("ud", NOW, 20)).toEqual([]);
  expect(await s.deck("ub", NOW, 20)).toEqual([]);
});

test("AC-7: sweep は締め切りから 24 時間たった二択を票と通報ごと消す", async () => {
  const { d1, s, q } = await setup();
  await q("old", "ua", NOW - 26 * HOUR);
  await q("new", "ua", NOW - 2 * HOUR);
  await s.vote("ub", "new", "a", NOW - 2 * HOUR);
  d1.db.exec(`INSERT INTO votes VALUES ('old', 'ub', 'a', ${NOW - 26 * HOUR})`);
  await s.sweep(NOW);
  expect(d1.rows("SELECT id FROM questions")).toEqual([{ id: "new" }]);
  expect(d1.rows("SELECT question_id FROM votes")).toEqual([{ question_id: "new" }]);
});

test("AC-8: 回数の記録。1 時間より古い記録は消える", async () => {
  const { d1, s } = await setup();
  await s.recordAction("ua", "ask", NOW - 70 * 60_000);
  await s.recordAction("ua", "ask", NOW - 5 * 60_000);
  await s.recordAction("ub", "ask", NOW - 4 * 60_000);
  expect(await s.countActions("ua", "ask", NOW - HOUR)).toBe(1);
  expect((d1.rows("SELECT * FROM actions") as unknown[]).length).toBe(2);
});
