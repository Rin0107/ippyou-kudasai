// サーバー (/api/) との通信。答えは zod で検査してから使う。
// ログイン (src/google.ts) のあとは Cookie (HttpOnly) が自動で付くので、ここでは何も持たない。
import { z } from "zod";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** 画面に出す失敗の文。人に伝える理由がある失敗 (400・403・409・429) はサーバーの文、
 * 道がない・サーバーが壊れた (404・5xx)・通信の失敗は fallback。 */
export function friendly(e: unknown, fallback: string): string {
  return e instanceof ApiError && [400, 403, 409, 429].includes(e.status) ? e.message : fallback;
}

const ErrorBody = z.object({ error: z.string() });

export async function call<T>(
  path: string,
  schema: z.ZodType<T>,
  init?: { method?: string; body?: unknown },
): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    method: init?.method ?? "GET",
    credentials: "same-origin",
    headers: init?.body === undefined ? {} : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  // 答えが JSON でなければ (Worker の外の失敗など)、状態の番号だけを伝える
  const body: unknown = await res.json().catch(() => ({ error: `失敗した (${res.status})` }));
  if (!res.ok) {
    const e = ErrorBody.safeParse(body);
    throw new ApiError(res.status, e.success ? e.data.error : "答えの形が違う");
  }
  return schema.parse(body);
}

const Choice = z.enum(["a", "b"]);
export type Choice = z.infer<typeof Choice>;

/** 答えるのカード (ほかの人の締め切り前の二択) */
export const PublicQuestionSchema = z.object({
  id: z.string(),
  body: z.string(),
  a: z.string(),
  b: z.string(),
  closesAt: z.number(),
  createdAt: z.number(),
});
export type PublicQuestion = z.infer<typeof PublicQuestionSchema>;

/** 自分の二択と、その集計 */
export const MyQuestionSchema = z.object({
  id: z.string(),
  body: z.string(),
  a: z.string(),
  b: z.string(),
  closesAt: z.number(),
  votesA: z.number(),
  votesB: z.number(),
  decided: Choice.nullable(),
});
export type MyQuestion = z.infer<typeof MyQuestionSchema>;

/** 自分が票を入れた二択と、自分の票 */
export const VotedQuestionSchema = MyQuestionSchema.extend({ mine: Choice });
export type VotedQuestion = z.infer<typeof VotedQuestionSchema>;

const ProfileSchema = z.object({ agreedVersion: z.number(), termsVersion: z.number() });
const TallySchema = z.object({ a: z.number(), b: z.number() });

const Ok = z.object({ ok: z.literal(true) });
const Created = z.object({ id: z.string() });

export const api = {
  me: () => call("me", z.object({ signedIn: z.literal(true) })),
  /** Google がつながっているか (パスキーのころの人は false) */
  googleLinked: () => call("auth/google", z.object({ linked: z.boolean() })).then((r) => r.linked),
  logout: () => call("auth/logout", Ok, { method: "POST" }),
  deleteAccount: () => call("account", Ok, { method: "DELETE" }),
  profile: () => call("profile", ProfileSchema),
  agree: (version: number) => call("agree", Ok, { method: "POST", body: { version } }),
  ask: (q: { body: string; a: string; b: string; hours: 1 | 6 | 24 }) =>
    call("questions", Created, { method: "POST", body: q }),
  deck: async () => (await call("deck", z.object({ questions: z.array(PublicQuestionSchema) }))).questions,
  vote: (id: string, choice: Choice) =>
    call(`questions/${encodeURIComponent(id)}/vote`, TallySchema, { method: "POST", body: { choice } }),
  mine: async () => (await call("mine", z.object({ questions: z.array(MyQuestionSchema) }))).questions,
  voted: async () => (await call("voted", z.object({ questions: z.array(VotedQuestionSchema) }))).questions,
  decide: (id: string, choice: Choice) =>
    call(`questions/${encodeURIComponent(id)}/decide`, Ok, { method: "POST", body: { choice } }),
  deleteQuestion: (id: string) => call(`questions/${encodeURIComponent(id)}`, Ok, { method: "DELETE" }),
  report: (id: string) => call(`questions/${encodeURIComponent(id)}/report`, Ok, { method: "POST" }),
};
