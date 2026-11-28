// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// 雛形から来た天気・おすすめ・写真の縮小を画面の側から片付ける。外への通信 (Open-Meteo) もしない。
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";

test("AC-1: 天気・おすすめ・写真の縮小のコードと、おすすめの仕様はない", () => {
  for (const f of ["src/weather.ts", "src/recommend.ts", "src/shrink.ts", "spec/recommend.smt2"])
    expect(existsSync(f), f).toBe(false);
});

test("AC-2: 画面のコードとサーバーを呼ぶ関数に、天気・服・コーデ・写真が残っていない", () => {
  const files = readdirSync("src", { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && /\.tsx?$/.test(d.name) && !d.parentPath.includes("worker"))
    .map((d) => `${d.parentPath}/${d.name}`);
  for (const f of files)
    expect(readFileSync(f, "utf8"), f).not.toMatch(/open-meteo|weather|clothes|outfit|warmth/i);
});

test("AC-3: DATA.md に天気の通信と市の保存が残っていない", () => {
  const data = readFileSync("DATA.md", "utf8");
  for (const word of ["api.open-meteo.com", "ippyou-kudasai:city"]) expect(data, word).not.toContain(word);
});
