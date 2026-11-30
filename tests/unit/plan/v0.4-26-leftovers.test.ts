// 計画 v0.5 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 2 (2026-11-30): 着せ替えの名残。送れる大きさ (MAX_BODY_BYTES) が写真用の 512KB のまま。README の「データについて」も服・コーデ・気温の説明のまま。
// src/worker/photo.ts は守りの部分 (wk.json の protected) なので消さない。どこからも使わないことだけを確かめる。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { MAX_BODY_BYTES } from "../../../src/worker/api";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

test("AC-1: src/ のどこからも写真の検査 (./photo) を読み込まない (photo.ts は守りの部分なので残す)", () => {
  for (const f of files("src").filter((p) => /\.tsx?$/.test(p) && !p.endsWith("photo.ts")))
    expect(readFileSync(f, "utf8"), f).not.toMatch(/from\s+["'][./]*(worker\/)?photo["']/);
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
