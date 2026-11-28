// D1 に触れてよいのはこのファイルだけ (scripts/db-guard.mjs が CI で止める)。守りの部分 (wakuwaku guard で書き換え禁止)。
// 利用者のデータを読む・書く関数は全部 userId を受け取り、必ず `WHERE user_id = ?` を付ける (他人のデータを読めない・消せない)。
// 利用者をまたいで引くのは、ログインの途中 (パスキーの ID・セッションの指紋から誰かを知る) だけ。
// 二択は利用者をまたいで読む (deck)。返すのは PublicQuestion だけで、user_id は返さない (持ち主の許可 2026-11-28)。

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** ほかの人に見せてよい二択 (誰が出したかは入れない)。 */
export interface PublicQuestion {
  id: string;
  body: string;
  a: string;
  b: string;
  closesAt: number;
  createdAt: number;
}

export interface NewQuestion {
  id: string;
  body: string;
  a: string;
  b: string;
  closesAt: number;
}

export type Choice = "a" | "b";

/** 自分の二択と、その集計。 */
export interface MyQuestion {
  id: string;
  body: string;
  a: string;
  b: string;
  closesAt: number;
  votesA: number;
  votesB: number;
  decided: Choice | null;
}

/** 自分が票を入れた二択と、自分の票。 */
export type VotedQuestion = MyQuestion & { mine: Choice };

interface TallyRow {
  id: string;
  body: string;
  a: string;
  b: string;
  closes_at: number;
  votes_a: number;
  votes_b: number;
  decided: Choice | null;
}

const TALLY_COLS =
  "q.id, q.body, q.a, q.b, q.closes_at, q.decided, " +
  "(SELECT count(*) FROM votes v WHERE v.question_id = q.id AND v.choice = 'a') AS votes_a, " +
  "(SELECT count(*) FROM votes v WHERE v.question_id = q.id AND v.choice = 'b') AS votes_b";

function toMine(r: TallyRow): MyQuestion {
  return {
    id: r.id,
    body: r.body,
    a: r.a,
    b: r.b,
    closesAt: r.closes_at,
    votesA: r.votes_a,
    votesB: r.votes_b,
    decided: r.decided,
  };
}

export interface DbEnv {
  DB: D1Database;
}

/** 1 人が持てる量の上限 (無料枠と、壊れたクライアントからサーバーを守る)。 */
export const LIMITS = { clothes: 500, outfits: 5000, itemsPerOutfit: 12 } as const;

export interface Passkey {
  userId: string;
  publicKey: Uint8Array<ArrayBuffer>;
  counter: number;
  transports: string[];
}

export interface Challenge {
  challenge: string;
  pendingUser: string | null;
}

export interface Clothing {
  id: string;
  kind: string;
  warmth: number;
  label: string;
  createdAt: number;
}

export interface NewClothing {
  id: string;
  kind: string;
  warmth: number;
  label: string;
  photo: Uint8Array;
  photoType: string;
}

export interface ClothingPatch {
  kind?: string | undefined;
  warmth?: number | undefined;
  label?: string | undefined;
}

export interface Outfit {
  id: string;
  wornOn: string;
  tempMax: number;
  tempMin: number;
  humidity: number;
  precip: number;
  itemIds: string[];
}

/** D1 の BLOB は、版によって ArrayBuffer・Uint8Array・数の配列で返る。どれでも Uint8Array にする。 */
export function toBytes(v: unknown): Uint8Array<ArrayBuffer> {
  if (v instanceof Uint8Array) return new Uint8Array(v);
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (Array.isArray(v)) return Uint8Array.from(v as number[]);
  throw new Error("BLOB でない");
}

interface ClothingRow {
  id: string;
  kind: string;
  warmth: number;
  label: string;
  created_at: number;
}

interface OutfitRow {
  id: string;
  worn_on: string;
  temp_max: number;
  temp_min: number;
  humidity: number;
  precip: number;
}

export class Store {
  readonly #db: D1Database;

  constructor(env: DbEnv) {
    this.#db = env.DB;
  }

  // ---- ログイン (利用者をまたぐのはここだけ) ----

  async putChallenge(
    id: string,
    challenge: string,
    purpose: string,
    pendingUser: string | null,
    expiresAt: number,
  ) {
    await this.#db
      .prepare(
        "INSERT INTO challenges (id, challenge, purpose, pending_user, expires_at) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(id, challenge, purpose, pendingUser, expiresAt)
      .run();
  }

  /** 問題を取り出して消す (1 回しか使えない)。期限切れ・用途違いは null。古い問題もここで掃除する。 */
  async takeChallenge(id: string, purpose: string, now: number): Promise<Challenge | null> {
    const row = await this.#db
      .prepare("SELECT challenge, purpose, pending_user, expires_at FROM challenges WHERE id = ?")
      .bind(id)
      .first<{ challenge: string; purpose: string; pending_user: string | null; expires_at: number }>();
    await this.#db.batch([
      this.#db.prepare("DELETE FROM challenges WHERE id = ?").bind(id),
      this.#db.prepare("DELETE FROM challenges WHERE expires_at <= ?").bind(now),
    ]);
    if (row === null || row.purpose !== purpose || row.expires_at <= now) return null;
    return { challenge: row.challenge, pendingUser: row.pending_user };
  }

  async createUserWithPasskey(
    userId: string,
    credentialId: string,
    key: Omit<Passkey, "userId">,
    now: number,
  ) {
    await this.#db.batch([
      this.#db.prepare("INSERT INTO users (id, created_at) VALUES (?, ?)").bind(userId, now),
      this.#db
        .prepare(
          "INSERT INTO passkeys (credential_id, user_id, public_key, counter, transports, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(credentialId, userId, key.publicKey, key.counter, JSON.stringify(key.transports), now),
    ]);
  }

  async findPasskey(credentialId: string): Promise<Passkey | null> {
    const row = await this.#db
      .prepare("SELECT user_id, public_key, counter, transports FROM passkeys WHERE credential_id = ?")
      .bind(credentialId)
      .first<{ user_id: string; public_key: unknown; counter: number; transports: string }>();
    if (row === null) return null;
    return {
      userId: row.user_id,
      publicKey: toBytes(row.public_key),
      counter: row.counter,
      transports: JSON.parse(row.transports) as string[],
    };
  }

  async updateCounter(userId: string, credentialId: string, counter: number) {
    await this.#db
      .prepare("UPDATE passkeys SET counter = ? WHERE credential_id = ? AND user_id = ?")
      .bind(counter, credentialId, userId)
      .run();
  }

  async putLogin(userId: string, sidHash: string, expiresAt: number, now: number) {
    await this.#db
      .prepare("INSERT INTO logins (sid_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .bind(sidHash, userId, expiresAt, now)
      .run();
  }

  /** セッションの指紋から利用者を引く。期限切れは null (消す)。 */
  async findLogin(sidHash: string, now: number): Promise<string | null> {
    const row = await this.#db
      .prepare("SELECT user_id, expires_at FROM logins WHERE sid_hash = ?")
      .bind(sidHash)
      .first<{ user_id: string; expires_at: number }>();
    if (row === null) return null;
    if (row.expires_at <= now) {
      await this.deleteLogin(sidHash);
      return null;
    }
    return row.user_id;
  }

  async deleteLogin(sidHash: string) {
    await this.#db.prepare("DELETE FROM logins WHERE sid_hash = ?").bind(sidHash).run();
  }

  /** アカウントと全データを消す。 */
  async deleteUser(userId: string) {
    const own = "SELECT id FROM questions WHERE user_id = ?";
    await this.#db.batch([
      // その人の二択に入った票と通報 (外部キーに頼らず消す)
      this.#db.prepare(`DELETE FROM votes WHERE question_id IN (${own})`).bind(userId),
      this.#db.prepare(`DELETE FROM reports WHERE question_id IN (${own})`).bind(userId),
      ...["votes", "reports", "actions", "questions", "profiles"].map((t) =>
        this.#db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(userId),
      ),
      ...["outfit_items", "outfits", "clothes", "logins", "passkeys"].map((t) =>
        this.#db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(userId),
      ),
      this.#db.prepare("DELETE FROM users WHERE id = ?").bind(userId),
    ]);
  }

  // ---- プロフィール (同意した規約の版だけ。名前は持たない) ----

  /** なければ作り、今のプロフィールを返す。 */
  async ensureProfile(userId: string, now: number): Promise<{ agreedVersion: number }> {
    await this.#db
      .prepare("INSERT OR IGNORE INTO profiles (user_id, agreed_version, created_at) VALUES (?, 0, ?)")
      .bind(userId, now)
      .run();
    return (await this.getProfile(userId)) as { agreedVersion: number };
  }

  async getProfile(userId: string): Promise<{ agreedVersion: number } | null> {
    const row = await this.#db
      .prepare("SELECT agreed_version FROM profiles WHERE user_id = ?")
      .bind(userId)
      .first<{ agreed_version: number }>();
    return row === null ? null : { agreedVersion: row.agreed_version };
  }

  /** 同意した規約の版を書く。プロフィールがなければ false。 */
  async agree(userId: string, version: number): Promise<boolean> {
    const r = await this.#db
      .prepare("UPDATE profiles SET agreed_version = ? WHERE user_id = ?")
      .bind(version, userId)
      .run();
    return r.meta.changes === 1;
  }

  // ---- 二択と票 ----

  async addQuestion(userId: string, q: NewQuestion, now: number) {
    await this.#db
      .prepare(
        "INSERT INTO questions (id, user_id, body, a, b, closes_at, decided, hidden, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, 0, ?)",
      )
      .bind(q.id, userId, q.body, q.a, q.b, q.closesAt, now)
      .run();
  }

  /** 自分の、締め切り前の二択の数。 */
  async countOpen(userId: string, now: number): Promise<number> {
    const row = await this.#db
      .prepare("SELECT count(*) AS n FROM questions WHERE user_id = ? AND closes_at > ?")
      .bind(userId, now)
      .first<{ n: number }>();
    return (row as { n: number }).n;
  }

  /** 答えるのカード。自分のでない・締め切り前・非表示でない・まだ票も通報もしていない二択。24 時間に票を多く返した人のものほど先。 */
  async deck(userId: string, now: number, limit: number): Promise<PublicQuestion[]> {
    const { results } = await this.#db
      .prepare(
        "SELECT q.id, q.body, q.a, q.b, q.closes_at, q.created_at FROM questions q " +
          "WHERE q.user_id <> ? AND q.closes_at > ? AND q.hidden = 0 " +
          "AND NOT EXISTS (SELECT 1 FROM votes v WHERE v.question_id = q.id AND v.user_id = ?) " +
          "AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.question_id = q.id AND r.user_id = ?) " +
          "ORDER BY (SELECT count(*) FROM votes v WHERE v.user_id = q.user_id AND v.created_at > ?) DESC, " +
          "q.created_at ASC, q.id ASC LIMIT ?",
      )
      .bind(userId, now, userId, userId, now - DAY_MS, limit)
      .all<{ id: string; body: string; a: string; b: string; closes_at: number; created_at: number }>();
    return results.map((r) => ({
      id: r.id,
      body: r.body,
      a: r.a,
      b: r.b,
      closesAt: r.closes_at,
      createdAt: r.created_at,
    }));
  }

  /** 票を入れる。ない・自分の・締め切りずみ・非表示は missing、もう入れていれば dup。 */
  async vote(userId: string, qid: string, choice: Choice, now: number): Promise<"ok" | "dup" | "missing"> {
    const q = await this.#db
      .prepare("SELECT user_id, closes_at, hidden FROM questions WHERE id = ?")
      .bind(qid)
      .first<{ user_id: string; closes_at: number; hidden: number }>();
    if (q === null || q.user_id === userId || q.closes_at <= now || q.hidden !== 0) return "missing";
    const r = await this.#db
      .prepare("INSERT OR IGNORE INTO votes (question_id, user_id, choice, created_at) VALUES (?, ?, ?, ?)")
      .bind(qid, userId, choice, now)
      .run();
    return r.meta.changes === 1 ? "ok" : "dup";
  }

  /** 票の数だけ (誰が入れたかは返さない)。 */
  async tally(qid: string): Promise<{ a: number; b: number }> {
    const row = await this.#db
      .prepare(
        "SELECT coalesce(sum(choice = 'a'), 0) AS a, coalesce(sum(choice = 'b'), 0) AS b FROM votes WHERE question_id = ?",
      )
      .bind(qid)
      .first<{ a: number; b: number }>();
    const t = row as { a: number; b: number };
    return { a: t.a, b: t.b };
  }

  /** 自分の二択 (まだ片付けていないもの) を新しい順に、票の数と「こっちにした」つきで。 */
  async mine(userId: string, now: number): Promise<MyQuestion[]> {
    const { results } = await this.#db
      .prepare(
        `SELECT ${TALLY_COLS} FROM questions q WHERE q.user_id = ? AND q.closes_at > ? ORDER BY q.created_at DESC, q.id DESC`,
      )
      .bind(userId, now - DAY_MS)
      .all<TallyRow>();
    return results.map(toMine);
  }

  /** 自分が票を入れた二択 (まだ片付けていないもの) を、入れた新しい順に。 */
  async voted(userId: string, now: number): Promise<VotedQuestion[]> {
    const { results } = await this.#db
      .prepare(
        `SELECT ${TALLY_COLS}, my.choice AS mine FROM votes my JOIN questions q ON q.id = my.question_id ` +
          "WHERE my.user_id = ? AND q.closes_at > ? ORDER BY my.created_at DESC, q.id DESC",
      )
      .bind(userId, now - DAY_MS)
      .all<TallyRow & { mine: Choice }>();
    return results.map((r) => ({ ...toMine(r), mine: r.mine }));
  }

  /** 「こっちにした」。持ち主だけ。 */
  async decide(userId: string, qid: string, choice: Choice): Promise<boolean> {
    const r = await this.#db
      .prepare("UPDATE questions SET decided = ? WHERE id = ? AND user_id = ?")
      .bind(choice, qid, userId)
      .run();
    return r.meta.changes === 1;
  }

  /** 自分の二択を、票と通報ごと消す。持ち主だけ。 */
  async deleteQuestion(userId: string, qid: string): Promise<boolean> {
    const own = "SELECT id FROM questions WHERE id = ? AND user_id = ?";
    const res = await this.#db.batch([
      this.#db.prepare(`DELETE FROM votes WHERE question_id IN (${own})`).bind(qid, userId),
      this.#db.prepare(`DELETE FROM reports WHERE question_id IN (${own})`).bind(qid, userId),
      this.#db.prepare("DELETE FROM questions WHERE id = ? AND user_id = ?").bind(qid, userId),
    ]);
    return (res[2] as D1Result).meta.changes === 1;
  }

  /** 通報する (1 人 1 回)。3 人で非表示。ないか自分の二択なら false。 */
  async report(userId: string, qid: string, now: number): Promise<boolean> {
    const q = await this.#db
      .prepare("SELECT user_id FROM questions WHERE id = ?")
      .bind(qid)
      .first<{ user_id: string }>();
    if (q === null || q.user_id === userId) return false;
    await this.#db.batch([
      this.#db
        .prepare("INSERT OR IGNORE INTO reports (question_id, user_id, created_at) VALUES (?, ?, ?)")
        .bind(qid, userId, now),
      this.#db
        .prepare(
          "UPDATE questions SET hidden = 1 WHERE id = ? AND (SELECT count(*) FROM reports WHERE question_id = ?) >= 3",
        )
        .bind(qid, qid),
    ]);
    return true;
  }

  /** 締め切りから 24 時間たった二択を、票と通報ごと消す。 */
  async sweep(now: number) {
    const old = "SELECT id FROM questions WHERE closes_at <= ?";
    const cutoff = now - DAY_MS;
    await this.#db.batch([
      this.#db.prepare(`DELETE FROM votes WHERE question_id IN (${old})`).bind(cutoff),
      this.#db.prepare(`DELETE FROM reports WHERE question_id IN (${old})`).bind(cutoff),
      this.#db.prepare("DELETE FROM questions WHERE closes_at <= ?").bind(cutoff),
    ]);
  }

  /** したことを記録する (回数の上限のため)。1 時間より古い記録は先に消す。 */
  async recordAction(userId: string, action: string, now: number) {
    await this.#db.batch([
      this.#db.prepare("DELETE FROM actions WHERE created_at < ?").bind(now - HOUR_MS),
      this.#db
        .prepare("INSERT INTO actions (user_id, action, created_at) VALUES (?, ?, ?)")
        .bind(userId, action, now),
    ]);
  }

  async countActions(userId: string, action: string, since: number): Promise<number> {
    const row = await this.#db
      .prepare("SELECT count(*) AS n FROM actions WHERE user_id = ? AND action = ? AND created_at >= ?")
      .bind(userId, action, since)
      .first<{ n: number }>();
    return (row as { n: number }).n;
  }

  // ---- 利用者のデータ (全部 user_id で絞る) ----

  async listClothes(userId: string): Promise<Clothing[]> {
    const { results } = await this.#db
      .prepare(
        "SELECT id, kind, warmth, label, created_at FROM clothes WHERE user_id = ? ORDER BY created_at, id",
      )
      .bind(userId)
      .all<ClothingRow>();
    return results.map((r) => ({
      id: r.id,
      kind: r.kind,
      warmth: r.warmth,
      label: r.label,
      createdAt: r.created_at,
    }));
  }

  /** 服を足す。上限に達していれば false。 */
  async addClothing(userId: string, c: NewClothing, now: number): Promise<boolean> {
    const n = await this.#count("clothes", userId);
    if (n >= LIMITS.clothes) return false;
    await this.#db
      .prepare(
        "INSERT INTO clothes (id, user_id, kind, warmth, label, photo, photo_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(c.id, userId, c.kind, c.warmth, c.label, c.photo, c.photoType, now)
      .run();
    return true;
  }

  async getPhoto(
    userId: string,
    id: string,
  ): Promise<{ photo: Uint8Array<ArrayBuffer>; photoType: string } | null> {
    const row = await this.#db
      .prepare("SELECT photo, photo_type FROM clothes WHERE id = ? AND user_id = ?")
      .bind(id, userId)
      .first<{ photo: unknown; photo_type: string }>();
    return row === null ? null : { photo: toBytes(row.photo), photoType: row.photo_type };
  }

  async updateClothing(userId: string, id: string, p: ClothingPatch): Promise<boolean> {
    const r = await this.#db
      .prepare(
        "UPDATE clothes SET kind = coalesce(?, kind), warmth = coalesce(?, warmth), label = coalesce(?, label) WHERE id = ? AND user_id = ?",
      )
      .bind(p.kind ?? null, p.warmth ?? null, p.label ?? null, id, userId)
      .run();
    return r.meta.changes > 0;
  }

  async deleteClothing(userId: string, id: string): Promise<boolean> {
    const res = await this.#db.batch([
      this.#db.prepare("DELETE FROM outfit_items WHERE item_id = ? AND user_id = ?").bind(id, userId),
      this.#db.prepare("DELETE FROM clothes WHERE id = ? AND user_id = ?").bind(id, userId),
    ]);
    return (res[1] as D1Result).meta.changes > 0;
  }

  async listOutfits(userId: string, limit: number): Promise<Outfit[]> {
    const { results } = await this.#db
      .prepare(
        "SELECT id, worn_on, temp_max, temp_min, humidity, precip FROM outfits WHERE user_id = ? ORDER BY worn_on DESC, created_at DESC LIMIT ?",
      )
      .bind(userId, limit)
      .all<OutfitRow>();
    const items = await this.#db
      .prepare("SELECT outfit_id, item_id FROM outfit_items WHERE user_id = ? ORDER BY item_id")
      .bind(userId)
      .all<{ outfit_id: string; item_id: string }>();
    const byOutfit = new Map<string, string[]>();
    for (const it of items.results)
      byOutfit.set(it.outfit_id, [...(byOutfit.get(it.outfit_id) ?? []), it.item_id]);
    return results.map((r) => ({
      id: r.id,
      wornOn: r.worn_on,
      tempMax: r.temp_max,
      tempMin: r.temp_min,
      humidity: r.humidity,
      precip: r.precip,
      itemIds: byOutfit.get(r.id) ?? [],
    }));
  }

  /** コーデを足す。上限なら "limit"、自分の服でない ID があれば "unknown-item"。 */
  async addOutfit(userId: string, o: Outfit, now: number): Promise<"ok" | "limit" | "unknown-item"> {
    if ((await this.#count("outfits", userId)) >= LIMITS.outfits) return "limit";
    const marks = o.itemIds.map(() => "?").join(", ");
    const own = await this.#db
      .prepare(`SELECT count(*) AS n FROM clothes WHERE user_id = ? AND id IN (${marks})`)
      .bind(userId, ...o.itemIds)
      .first<{ n: number }>();
    if ((own as { n: number }).n !== o.itemIds.length) return "unknown-item";
    await this.#db.batch([
      this.#db
        .prepare(
          "INSERT INTO outfits (id, user_id, worn_on, temp_max, temp_min, humidity, precip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(o.id, userId, o.wornOn, o.tempMax, o.tempMin, o.humidity, o.precip, now),
      ...o.itemIds.map((item) =>
        this.#db
          .prepare("INSERT INTO outfit_items (outfit_id, item_id, user_id) VALUES (?, ?, ?)")
          .bind(o.id, item, userId),
      ),
    ]);
    return "ok";
  }

  async deleteOutfit(userId: string, id: string): Promise<boolean> {
    const res = await this.#db.batch([
      this.#db.prepare("DELETE FROM outfit_items WHERE outfit_id = ? AND user_id = ?").bind(id, userId),
      this.#db.prepare("DELETE FROM outfits WHERE id = ? AND user_id = ?").bind(id, userId),
    ]);
    return (res[1] as D1Result).meta.changes > 0;
  }

  /** 書き出し用に、自分の服を写真つきで全部。 */
  async exportClothes(
    userId: string,
  ): Promise<(Clothing & { photo: Uint8Array<ArrayBuffer>; photoType: string })[]> {
    const { results } = await this.#db
      .prepare(
        "SELECT id, kind, warmth, label, created_at, photo, photo_type FROM clothes WHERE user_id = ? ORDER BY created_at, id",
      )
      .bind(userId)
      .all<ClothingRow & { photo: unknown; photo_type: string }>();
    return results.map((r) => ({
      id: r.id,
      kind: r.kind,
      warmth: r.warmth,
      label: r.label,
      createdAt: r.created_at,
      photo: toBytes(r.photo),
      photoType: r.photo_type,
    }));
  }

  async #count(table: "clothes" | "outfits", userId: string): Promise<number> {
    const row = await this.#db
      .prepare(`SELECT count(*) AS n FROM ${table} WHERE user_id = ?`)
      .bind(userId)
      .first<{ n: number }>();
    return (row as { n: number }).n;
  }
}
