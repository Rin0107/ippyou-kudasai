// ログインした利用者の API (/api/ の下、認証のあと)。工場が機能を足してよい側。
// 決まり: D1 には直接触れない (src/worker/db.ts の Store だけを使う。scripts/db-guard.mjs)。入力は全部 zod で検査し、大きさの上限をかける。
// 利用者 ID は index.ts がセッションから決めて渡す。クライアントから受け取らない。
import { z } from "zod";
import { findPersonalInfo } from "../pii";
import { TERMS_VERSION } from "../terms";
import type { Store } from "./db";
import { randomId } from "./session";

export const MAX_BODY_BYTES = 16_384; // 16KB: 文字だけの二択と Google の id_token (4KB まで) に足りる
const Id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

const notFound = () => json({ error: "見つからない" }, 404);
const bad = (error: string) => json({ error }, 400);

/** JSON の本文を、大きさの上限つきで読む。形が違えば null。 */
export async function readJson(req: Request): Promise<unknown> {
  const type = req.headers.get("Content-Type");
  if (type === null || !type.startsWith("application/json")) return null;
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** 道の形 (例: "POST questions/:id/vote")。ID は :id に置きかえる。形の違う ID は null。 */
export function routeKey(method: string, path: string): string | null {
  const [top, id, ...rest] = path.split("/");
  if (id === undefined) return `${method} ${top}`;
  if (!Id.safeParse(id).success) return null;
  return [`${method} ${top}`, ":id", ...rest].join("/");
}

type Ctx = { req: Request; id: string; store: Store; userId: string; now: number };
type Handler = (c: Ctx) => Promise<Response>;

const AgreeInput = z.object({ version: z.literal(TERMS_VERSION) });

export const MAX_BODY_CHARS = 30;
export const MAX_CHOICE_CHARS = 15;
export const MAX_OPEN = 5;
/** 同じ人が 1 時間に投げられる二択の数 */
export const MAX_ASKS_PER_HOUR = 10;
const HOUR_MS = 3_600_000;

/** 一度に返す、答えるのカードの数 */
export const DECK_SIZE = 20;
/** 同じ人が 1 時間に入れられる票の数 */
export const MAX_VOTES_PER_HOUR = 300;
/** 同じ人が 1 時間にできる通報の数 */
export const MAX_REPORTS_PER_HOUR = 30;

const VoteInput = z.object({ choice: z.enum(["a", "b"]) });
const DecideInput = z.object({ choice: z.enum(["a", "b"]) });

const Ask = z.object({
  body: z.string().max(200),
  a: z.string().max(100),
  b: z.string().max(100),
  hours: z.union([z.literal(1), z.literal(6), z.literal(24)]),
});

/** 字数 (サロゲートペアも 1 字) */
const chars = (s: string) => [...s].length;

/** 改行など制御文字 (U+0000〜U+001F・U+007F) があるか */
function hasControl(s: string): boolean {
  for (const ch of s) {
    const code = ch.codePointAt(0) as number;
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** 今の版の規約に同意しているか (同意が要る機能の前に確かめる)。 */
export async function agreed(c: Ctx): Promise<boolean> {
  const p = await c.store.getProfile(c.userId);
  return p?.agreedVersion === TERMS_VERSION;
}

/** 機能はここに足す。ハンドラーは Store の関数を呼ぶだけ (利用者 ID は c.userId)。 */
export const ROUTES = new Map<string, Handler>(
  Object.entries({
    "GET profile": async (c) => {
      const p = await c.store.ensureProfile(c.userId, c.now);
      return json({ agreedVersion: p.agreedVersion, termsVersion: TERMS_VERSION });
    },
    "POST agree": async (c) => {
      const p = AgreeInput.safeParse(await readJson(c.req));
      if (!p.success) return bad("版が違う");
      await c.store.ensureProfile(c.userId, c.now);
      await c.store.agree(c.userId, p.data.version);
      return json({ ok: true });
    },
    "POST questions": async (c) => {
      const p = Ask.safeParse(await readJson(c.req));
      if (!p.success) return bad("形が違う");
      if (!(await agreed(c))) return json({ error: "規約に同意していない" }, 403);
      const body = p.data.body.trim();
      const a = p.data.a.trim();
      const b = p.data.b.trim();
      if (body === "" || a === "" || b === "") return bad("形が違う");
      if (chars(body) > MAX_BODY_CHARS) return bad(`問いは ${MAX_BODY_CHARS} 字まで`);
      if (chars(a) > MAX_CHOICE_CHARS || chars(b) > MAX_CHOICE_CHARS)
        return bad(`選択肢は ${MAX_CHOICE_CHARS} 字まで`);
      if (a === b) return bad("A と B が同じ");
      if ([body, a, b].some(hasControl)) return bad("改行は使えません");
      for (const text of [body, a, b]) {
        const kind = findPersonalInfo(text);
        if (kind !== null) return bad(`個人が分かることは書けません (${kind})`);
      }
      if ((await c.store.countOpen(c.userId, c.now)) >= MAX_OPEN)
        return bad(`聞いている二択は ${MAX_OPEN} つまで`);
      if ((await c.store.countActions(c.userId, "ask", c.now - HOUR_MS)) >= MAX_ASKS_PER_HOUR)
        return json({ error: "少し待ってください" }, 429);
      await c.store.recordAction(c.userId, "ask", c.now);
      const id = randomId(16);
      const closesAt = c.now + p.data.hours * HOUR_MS;
      await c.store.addQuestion(c.userId, { id, body, a, b, closesAt }, c.now);
      return json({ id }, 201);
    },
    "GET deck": async (c) => {
      if (!(await agreed(c))) return json({ error: "規約に同意していない" }, 403);
      return json({ questions: await c.store.deck(c.userId, c.now, DECK_SIZE) });
    },
    "POST questions/:id/vote": async (c) => {
      const p = VoteInput.safeParse(await readJson(c.req));
      if (!p.success) return bad("形が違う");
      if (!(await agreed(c))) return json({ error: "規約に同意していない" }, 403);
      if ((await c.store.countActions(c.userId, "vote", c.now - HOUR_MS)) >= MAX_VOTES_PER_HOUR)
        return json({ error: "少し待ってください" }, 429);
      const r = await c.store.vote(c.userId, c.id, p.data.choice, c.now);
      if (r === "missing") return notFound();
      if (r === "dup") return json({ error: "もう票を入れました" }, 409);
      await c.store.recordAction(c.userId, "vote", c.now);
      return json(await c.store.tally(c.id));
    },
    "POST questions/:id/report": async (c) => {
      if (!(await agreed(c))) return json({ error: "規約に同意していない" }, 403);
      if ((await c.store.countActions(c.userId, "report", c.now - HOUR_MS)) >= MAX_REPORTS_PER_HOUR)
        return json({ error: "少し待ってください" }, 429);
      if (!(await c.store.report(c.userId, c.id, c.now))) return notFound();
      await c.store.recordAction(c.userId, "report", c.now);
      return json({ ok: true });
    },
    "GET mine": async (c) => json({ questions: await c.store.mine(c.userId, c.now) }),
    "GET voted": async (c) => json({ questions: await c.store.voted(c.userId, c.now) }),
    "POST questions/:id/decide": async (c) => {
      const p = DecideInput.safeParse(await readJson(c.req));
      if (!p.success) return bad("形が違う");
      if (!(await c.store.decide(c.userId, c.id, p.data.choice))) return notFound();
      return json({ ok: true });
    },
    "DELETE questions/:id": async (c) => {
      if (!(await c.store.deleteQuestion(c.userId, c.id))) return notFound();
      return json({ ok: true });
    },
  } satisfies Record<string, Handler>),
);

/** /api/ の下の、ログインが要る道。path は "/api/" を外したもの (例: "questions/abc/vote")。 */
export async function handleApi(
  req: Request,
  path: string,
  store: Store,
  userId: string,
  now: number,
): Promise<Response> {
  // 締め切りから 24 時間たった二択と票は、どの API を呼んだときにも片付ける
  await store.sweep(now);
  const key = routeKey(req.method, path);
  if (key === null) return bad("ID の形が違う");
  const h = ROUTES.get(key);
  if (h === undefined) return notFound();
  return h({ req, id: path.split("/")[1] as string, store, userId, now });
}
