// 計画 v0.4 の受け入れテストが使う、src/style.css を読む道具 (wk が sha256 で固定する。変えない)
import { readFileSync } from "node:fs";

/** コメントを除き、空白を 1 つにつめた src/style.css */
export const css = () =>
  readFileSync("src/style.css", "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ");

/** その選択子 (字のとおり) だけの規則の中身を、全部つなげて返す。@media の中も数える */
export const rules = (sel: string) =>
  [...css().matchAll(/(?<=^|[{}])\s*([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => (m[1] as string).trim() === sel)
    .map((m) => m[2])
    .join(";");

/** :root の外の規則の中身だけ (生の色がないかを見る) */
export const outsideRoot = () =>
  [...css().matchAll(/(?<=^|[{}])\s*([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => (m[1] as string).trim() !== ":root")
    .map((m) => m[2])
    .join(";");
