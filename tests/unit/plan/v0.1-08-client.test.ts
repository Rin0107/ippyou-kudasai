// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 画面からサーバーを呼ぶ関数 (src/client.ts の api)。答えは zod で検査してから使う。
import { afterEach, expect, test, vi } from "vitest";
import { api } from "../../../src/client";

afterEach(() => vi.unstubAllGlobals());

function stub(body: unknown, status = 200) {
  const f = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", f);
  return f;
}
const sent = (f: ReturnType<typeof stub>) => {
  const [url, init] = f.mock.calls.at(-1) as unknown as [string, { method: string; body?: string }];
  return `${init.method} ${url}${init.body ? " " + init.body : ""}`;
};

const Q = { id: "q1", body: "問い", a: "A", b: "B", closesAt: 5, createdAt: 1 };
const M = { id: "q1", body: "問い", a: "A", b: "B", closesAt: 5, votesA: 1, votesB: 2, decided: null };
const V = { ...M, mine: "a", decided: "b" };

test("AC-1: profile・agree", async () => {
  stub({ agreedVersion: 0, termsVersion: 1 });
  expect(await api.profile()).toEqual({ agreedVersion: 0, termsVersion: 1 });
  const f = stub({ ok: true });
  await api.agree(1);
  expect(sent(f)).toBe('POST /api/agree {"version":1}');
});

test("AC-2: ask は POST questions で ID を返す。deck は二択の一覧", async () => {
  const f = stub({ id: "new" }, 201);
  expect(await api.ask({ body: "問い", a: "A", b: "B", hours: 6 })).toEqual({ id: "new" });
  expect(sent(f)).toBe('POST /api/questions {"body":"問い","a":"A","b":"B","hours":6}');
  stub({ questions: [Q] });
  expect(await api.deck()).toEqual([Q]);
});

test("AC-3: vote は数を返す。409 はサーバーの文で投げる", async () => {
  const f = stub({ a: 3, b: 1 });
  expect(await api.vote("q1", "a")).toEqual({ a: 3, b: 1 });
  expect(sent(f)).toBe('POST /api/questions/q1/vote {"choice":"a"}');
  stub({ error: "もう票を入れました" }, 409);
  await expect(api.vote("q1", "b")).rejects.toThrow("もう票を入れました");
});

test("AC-4: mine・voted・decide・deleteQuestion・report", async () => {
  stub({ questions: [M] });
  expect(await api.mine()).toEqual([M]);
  stub({ questions: [V] });
  expect(await api.voted()).toEqual([V]);
  let f = stub({ ok: true });
  await api.decide("q1", "b");
  expect(sent(f)).toBe('POST /api/questions/q1/decide {"choice":"b"}');
  f = stub({ ok: true });
  await api.deleteQuestion("q1");
  expect(sent(f)).toBe("DELETE /api/questions/q1");
  f = stub({ ok: true });
  await api.report("q1");
  expect(sent(f)).toBe("POST /api/questions/q1/report");
});

test("AC-5: 形の違う答えは投げる (decided が a・b・null 以外など)", async () => {
  stub({ questions: [{ ...M, decided: "c" }] });
  await expect(api.mine()).rejects.toThrow();
  stub({ questions: [{ ...Q, id: 1 }] });
  await expect(api.deck()).rejects.toThrow();
});

test("AC-6: ID は URL の中でエスケープする", async () => {
  const f = stub({ ok: true });
  await api.report("a/b");
  expect(sent(f)).toBe("POST /api/questions/a%2Fb/report");
});
