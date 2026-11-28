// 計画 v0.1 の受け入れテスト (wk が sha256 で固定する。変えない)
// ホーム画面に追加したときの名前と色 (manifest・index.html)、下のタブが端末の切り欠きに重ならない。
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("AC-1: manifest の名前は「一票ください」、短い名前は「一票」、色は #fff8f0", () => {
  const m = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as Record<string, unknown>;
  expect(m.name).toBe("一票ください");
  expect(m.short_name).toBe("一票");
  expect(m.background_color).toBe("#fff8f0");
  expect(m.theme_color).toBe("#fff8f0");
});

test("AC-2: index.html の title・apple-mobile-web-app-title は「一票ください」、theme-color は #fff8f0、status-bar-style は default", () => {
  const h = readFileSync("index.html", "utf8");
  expect(h).toContain("<title>一票ください</title>");
  expect(h).toContain('<meta name="apple-mobile-web-app-title" content="一票ください" />');
  expect(h).toContain('<meta name="theme-color" content="#fff8f0" />');
  expect(h).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="default" />');
});

test("AC-3: 下のタブ (.tabs) は env(safe-area-inset-bottom) の分だけ上げる。外からフォントを読まない", () => {
  const css = readFileSync("src/style.css", "utf8").replace(/\s+/g, " ");
  expect(css.match(/\.tabs\s*\{([^}]*)\}/)?.[1]).toMatch(/env\(safe-area-inset-bottom\)/);
  expect(css).not.toMatch(/@import|fonts\.googleapis/);
});
