// 送る前に、個人が分かる文 (電話番号・メールアドレス・URL・SNS の ID・住所らしいもの) を見つけて止めるための関数。
// 端末 (src/AskForm.tsx) とサーバー (src/worker/api.ts) の両方で、同じこの関数を使う。
export type PiiKind = "電話番号" | "メールアドレス" | "URL" | "SNS の ID" | "住所";

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const URL_LIKE =
  /https?:\/\/|www\.|[A-Za-z0-9-]+\.(?:com|net|org|jp|io|co|me|info|xyz|app|dev|test)(?![A-Za-z])/i;
const PHONE_CANDIDATE = /[+(]?\d[\d\s()-]{7,18}\d/g;
const SNS_AT = /(^|[^A-Za-z0-9_.])@[A-Za-z0-9_.]{2,30}/;
const LINE_ID = /(?:line|ライン)\s*id/i;
const POSTAL = /〒\s*\d{3}-?\d{4}/;
const CHOME = /丁目|番地/;
const BLOCK = /[市区町村][^\s、。]{0,12}\d{1,4}[-−ー]\d{1,4}/;

function hasPhone(s: string): boolean {
  for (const c of s.match(PHONE_CANDIDATE) ?? []) {
    let d = c.replace(/\D/g, "");
    if (c.startsWith("+81")) d = "0" + d.slice(2);
    if (/^0\d{9,10}$/.test(d)) return true;
  }
  return false;
}

export function findPersonalInfo(text: string): PiiKind | null {
  const s = text.normalize("NFKC");
  if (EMAIL.test(s)) return "メールアドレス";
  if (URL_LIKE.test(s)) return "URL";
  if (hasPhone(s)) return "電話番号";
  if (SNS_AT.test(s) || LINE_ID.test(s)) return "SNS の ID";
  if (POSTAL.test(s) || CHOME.test(s) || BLOCK.test(s)) return "住所";
  return null;
}
