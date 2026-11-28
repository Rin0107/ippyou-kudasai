// 計画 v0.1 の受け入れテストが使う、App を描く道具 (wk が sha256 で固定する。変えない)
// 使う側のテストは、先頭で "../../../src/passkey" を vi.mock してから、これを import する。
import { act } from "react";
import { createRoot } from "react-dom/client";
import { vi } from "vitest";
import { App } from "../../../src/App";

export type Handler = (method: string, body: unknown, path: string) => [number, unknown];

export const NOW = new Date(2026, 10, 28, 12, 0).getTime();
export const HOUR = 3_600_000;

export const DECK = [
  {
    id: "d1",
    body: "黒のコートか、紺のコートか",
    a: "黒",
    b: "紺",
    closesAt: NOW + 50 * 60_000,
    createdAt: NOW - 3 * 60_000,
  },
  {
    id: "d2",
    body: "この LINE 送る? 送らない?",
    a: "送る",
    b: "送らない",
    closesAt: NOW + 5 * HOUR,
    createdAt: NOW - HOUR,
  },
  {
    id: "d3",
    body: "ラーメンかカレー",
    a: "ラーメン",
    b: "カレー",
    closesAt: NOW + 20 * HOUR,
    createdAt: NOW - 4 * HOUR,
  },
];

export const MINE = [
  {
    id: "m1",
    body: "週末は海か山か",
    a: "海",
    b: "山",
    closesAt: NOW + 2 * HOUR,
    votesA: 12,
    votesB: 5,
    decided: null,
  },
  {
    id: "m2",
    body: "髪を切るか伸ばすか",
    a: "切る",
    b: "伸ばす",
    closesAt: NOW - HOUR,
    votesA: 3,
    votesB: 7,
    decided: "b",
  },
  {
    id: "m3",
    body: "朝ごはんはパンかごはん",
    a: "パン",
    b: "ごはん",
    closesAt: NOW + HOUR,
    votesA: 4,
    votesB: 4,
    decided: null,
  },
];

export const VOTED = [
  {
    id: "v1",
    body: "傘を持っていくか",
    a: "持つ",
    b: "持たない",
    closesAt: NOW - HOUR,
    mine: "a",
    votesA: 9,
    votesB: 3,
    decided: "a",
  },
];

export interface World {
  routes: Record<string, Handler>;
  calls: string[];
}

/** 2026-11-28 12:00。ログインして同意済みの人として始める。 */
export function setup(): World {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  const world: World = {
    calls: [],
    routes: {
      me: () => [200, { signedIn: true }],
      profile: () => [200, { agreedVersion: 1, termsVersion: 1 }],
      agree: () => [200, { ok: true }],
      deck: () => [200, { questions: DECK }],
      mine: () => [200, { questions: MINE }],
      voted: () => [200, { questions: VOTED }],
      questions: () => [201, { id: "new" }],
      "auth/logout": () => [200, { ok: true }],
      account: () => [200, { ok: true }],
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
      const m = init?.method ?? "GET";
      const path = url.replace("/api/", "");
      world.calls.push(`${m} ${path}${init?.body ? " " + init.body : ""}`);
      const key = path.split("?")[0] as string;
      const vote = /^questions\/[^/]+\/vote$/.test(key)
        ? (): [number, unknown] => [200, { a: 3, b: 1 }]
        : undefined;
      const other = /^questions\/[^/]+(\/(decide|report))?$/.test(key)
        ? (): [number, unknown] => [200, { ok: true }]
        : undefined;
      const h = world.routes[key] ?? vote ?? other;
      const [status, body] = h
        ? h(m, init?.body ? JSON.parse(init.body) : undefined, key)
        : [404, { error: "見つからない" }];
      return new Response(JSON.stringify(body), { status });
    }),
  );
  vi.stubGlobal(
    "confirm",
    vi.fn(() => true),
  );
  return world;
}

export function teardown() {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  localStorage.clear();
  document.body.replaceChildren();
}

export const settle = async () => {
  for (let i = 0; i < 8; i++) await act(async () => {});
};

export async function render(): Promise<HTMLElement> {
  const el = document.createElement("div");
  document.body.appendChild(el);
  await act(async () => createRoot(el).render(<App />));
  await settle();
  return el;
}

export async function click(el: Element | null | undefined) {
  if (!el) throw new Error("押すものがない");
  await act(async () => (el as HTMLElement).click());
  await settle();
}

/** React の制御された入力欄に文字を入れる。 */
export async function type(el: Element | null | undefined, text: string) {
  if (!el) throw new Error("入力欄がない");
  const input = el as HTMLInputElement;
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input) as object, "value")?.set;
  await act(async () => {
    setter?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

export const buttons = (root: Element) => [...root.querySelectorAll("button")];
export const button = (root: Element, text: string) =>
  buttons(root).find((b) => b.textContent?.trim() === text || b.getAttribute("aria-label") === text);

/** 下のタブ (nav[aria-label="画面"]) で画面を変える。 */
export const tab = async (el: Element, name: "答える" | "聞く" | "マイページ") =>
  click(button(el.querySelector('nav[aria-label="画面"]') as Element, name));

export const dialog = (name: string) => document.querySelector(`[role="dialog"][aria-label="${name}"]`);
export const section = (el: Element, name: string) =>
  el.querySelector(`section[aria-label="${name}"]`) as HTMLElement | null;
