// 計画 v0.3 の受け入れテスト (wk が sha256 で固定する。変えない)
// [security] 評価 1 (2026-11-29): 着せ替えの名残の /api/clothes (写真を受け取って保存)・/api/outfits・/api/export が本番で生きている。
// このアプリの守りは「文字だけ (写真なし)」。持たないものは道も表も消す。
import { existsSync, readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";

const sw = vi.hoisted(() => ({
  generateRegistrationOptions: vi.fn(async () => ({ challenge: "c" })),
  generateAuthenticationOptions: vi.fn(async () => ({ challenge: "c" })),
  verifyRegistrationResponse: vi.fn(),
  verifyAuthenticationResponse: vi.fn(),
}));
vi.mock("@simplewebauthn/server", () => sw);

import { ROUTES } from "../../../src/worker/api";
import { fakeEnv } from "../fake-d1";
import { world } from "./worker-harness";

let w: ReturnType<typeof world>;
beforeEach(() => {
  w = world(sw);
});

test("AC-1: 服・コーデ・写真・書き出しの道は ROUTES にない。二択の道 (profile・agree・questions) は残る", () => {
  const keys = [...ROUTES.keys()];
  expect(keys.filter((k) => /clothes|outfits|photo|export/.test(k))).toEqual([]);
  for (const k of ["GET profile", "POST agree", "POST questions"]) expect(keys, k).toContain(k);
});

test("AC-2: ログインした人が /api/clothes・/api/outfits・/api/export を呼んでも 404 (写真を受け取らない)", async () => {
  const u = await w.member();
  const photo = { kind: "top", warmth: 3, label: "x", photo: "AAAA" };
  expect((await w.call("GET", "clothes", { cookie: u })).status).toBe(404);
  expect((await w.call("POST", "clothes", { cookie: u, body: photo })).status).toBe(404);
  expect((await w.call("GET", "outfits", { cookie: u })).status).toBe(404);
  expect((await w.call("GET", "export", { cookie: u })).status).toBe(404);
});

test("AC-3: 服とコーデの表は migrations/0003_drop_clothes.sql で消える。ログインと二択の表は残る", () => {
  expect(existsSync("migrations/0003_drop_clothes.sql")).toBe(true);
  const { d1 } = fakeEnv();
  const tables = (d1.rows("SELECT name FROM sqlite_master WHERE type = 'table'") as { name: string }[]).map(
    (t) => t.name,
  );
  for (const t of ["clothes", "outfits", "outfit_items"]) expect(tables, t).not.toContain(t);
  for (const t of ["users", "passkeys", "logins", "questions", "votes", "profiles"])
    expect(tables, t).toContain(t);
});

test("AC-4: api.ts は写真の検査 (./photo) を読まない。db.ts に服・コーデ・写真の関数がない", () => {
  expect(readFileSync("src/worker/api.ts", "utf8")).not.toMatch(/from "\.\/photo"|clothes|outfit|photo/i);
  expect(readFileSync("src/worker/db.ts", "utf8")).not.toMatch(/clothes|outfit|photo/i);
});

test("AC-5: DATA.md に服・コーデ・写真の行が残っていない", () => {
  const data = readFileSync("DATA.md", "utf8");
  for (const word of ["`clothes`", "`outfits`", "`outfit_items`", "写真"])
    expect(data, word).not.toContain(word);
});
