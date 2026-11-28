import { expect, test } from "vitest";
import { findPersonalInfo } from "../../src/pii";

test("AC-4-1: 境界 — 9 桁の番号は電話番号でない", () => {
  expect(findPersonalInfo("03-1234-567")).toBeNull();
});

test("AC-4-2: 境界 — ハイフンのない郵便番号は住所", () => {
  expect(findPersonalInfo("〒1600023")).toBe("住所");
});
