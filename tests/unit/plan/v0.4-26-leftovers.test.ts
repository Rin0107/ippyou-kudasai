// 計画 v0.4 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 2 (2026-11-30): 着せ替えの名残。src/worker/photo.ts と tests/unit/photo.test.ts がどこからも使われずに残り、
// 送れる大きさ (MAX_BODY_BYTES) も写真用の 512KB のまま。README の「データについて」も服・コーデ・気温の説明のまま。
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { MAX_BODY_BYTES } from "../../../src/worker/api";

test("AC-1: 写真の検査のファイルがない", () => {
  expect(existsSync("src/worker/photo.ts")).toBe(false);
  expect(existsSync("tests/unit/photo.test.ts")).toBe(false);
});

test("AC-2: 送れる大きさは 16KB (16_384 バイト)。文字だけの二択とパスキーの応答に足りる", () => {
  expect(MAX_BODY_BYTES).toBe(16_384);
});

test("AC-3: README の「データについて」は二択と票の説明。服・コーデ・写真・気温・書き出すの言葉がない", () => {
  const r = readFileSync("README.md", "utf8");
  const part = r.slice(r.indexOf("## データについて"), r.indexOf("## 開発"));
  expect(part).toContain("二択");
  expect(part).toContain("票");
  expect(part).not.toMatch(/服|コーデ|写真|気温|湿度|書き出/);
});
