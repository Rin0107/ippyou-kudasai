// 計画 v0.6 の受け入れテスト (wk が sha256 で固定する。変えない)
// 評価 4: 結果のシート (マイページで聞いたことを押すと出る) が下のタブの裏に潜り、「閉じる」「この二択を消す」が押せない。
// 幕 (.veil) もシート (.sheet) も下のタブ (.tabs) より上に重ね、シートの下はホームバーの分あける。
import { expect, test } from "vitest";
import { rules } from "./v0.4-css";

const z = (sel: string) => Number(rules(sel).match(/z-index: (\d+)/)?.[1] ?? "0");

test("AC-1: .veil と .sheet の z-index が .tabs より大きく、.sheet は .veil より上", () => {
  expect(z(".tabs")).toBeGreaterThan(0);
  expect(z(".veil")).toBeGreaterThan(z(".tabs"));
  expect(z(".sheet")).toBeGreaterThan(z(".veil"));
});

test("AC-2: シートの下の余白にホームバーの分 (env(safe-area-inset-bottom)) を足す", () => {
  expect(rules(".sheet")).toMatch(/padding(-bottom)?:[^;]*env\(safe-area-inset-bottom/);
});
