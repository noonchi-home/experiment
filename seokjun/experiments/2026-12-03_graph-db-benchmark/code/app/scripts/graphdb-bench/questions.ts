/**
 * 질문 8개(설계 4절)의 넣는 값·답 모양, 저장소 질문 글이 내는 행 → 답 변환, 답 비교.
 * 세 저장소의 질문 글은 모두 COLUMNS의 열을 내고, toAnswer가 그 행을 답으로 바꾼다.
 */
import type { Ms } from "./records";

export type QName = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";
export interface Params {
  A: { object: string; t: Ms }; B: { object: string; t: Ms };
  C: { from: string; to: string; withinSec: number; t: Ms }; D: { activity: string; t: Ms };
  E: { t: Ms }; F: { t: Ms }; G: { activity: string; action: string; t: Ms };
  H: { object: string; t: Ms; unseenMin: number };
}
export interface Answers {
  A: { container: string } | null;
  B: { chain: string[]; room: string | null } | null;          // chain: 안쪽 칸 → 바깥 칸(방 제외), room: 앞말 없는 방 이름
  C: number;
  D: { n: number; meanSec: number | null; medianSec: number | null };
  E: { t: Ms; activity: string; action: string; object: string | null }[];   // t, activity, object 오름차순
  F: { version: number; arrow: string; fires: number; falseFires: number }[]; // version, arrow 오름차순
  G: { dropVersion: number; hops: number; evidence: number[] } | null;        // evidence 오름차순
  H: { object: string; overlapSec: number; container: string | null }[];      // overlapSec 내림차순, object 오름차순, 최대 3개
}
export type Row = Record<string, unknown>;

/** 질문 글이 내야 하는 열(모든 저장소 공통) */
export const COLUMNS: { [Q in QName]: string[] } = {
  A: ["container"],
  B: ["depth", "container", "room"],
  C: ["n"],
  D: ["n", "mean_sec", "median_sec"],
  E: ["t", "activity", "action", "object"],
  F: ["version", "arrow", "fires", "false_fires"],
  G: ["drop_version", "hops", "evidence"],
  H: ["object", "overlap_sec", "container"],
};

/** 낮에 쓰는 질문(시간 예산 50밀리초) */
export const DAY_QUESTIONS: readonly QName[] = ["A", "B", "H"];

/** 없으면 안 되는 칸의 값. null·undefined·빈 글이면 던진다(틀린 질문 글이 0이나 "null"로 맞는 답처럼 보이지 않게) */
const need = (v: unknown, col: string): unknown => {
  if (v === null || v === undefined || v === "") throw new Error(`${col} 칸이 비었다: ${JSON.stringify(v)}`);
  return v;
};
const num = (v: unknown, col: string): number => Number(need(v, col));
const str = (v: unknown, col: string): string => String(need(v, col));
const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const strOrNull = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
/** 글자 비교는 코드 단위 순서(SQLite 기본 BINARY와 같다) */
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** 행 → 답. 순서가 있는 답은 여기서 정해진 순서로 다시 줄 세운다(H의 상위 3개 고르기는 질문 글이 한다). */
export const toAnswer: { [Q in QName]: (rows: Row[]) => Answers[Q] } = {
  A: (rows) => (rows.length ? { container: str(rows[0].container, "container") } : null),
  B: (rows) => {
    if (!rows.length) return null;
    const r = rows.map((x) => ({ depth: num(x.depth, "depth"), container: str(x.container, "container"), room: strOrNull(x.room) }))
      .sort((a, b) => a.depth - b.depth);
    return { chain: r.map((x) => x.container), room: r[r.length - 1].room };
  },
  C: (rows) => (rows.length ? num(rows[0].n, "n") : 0),
  D: (rows) => {
    const r = rows[0] ?? { n: 0, mean_sec: null, median_sec: null };
    return { n: num(r.n, "n"), meanSec: numOrNull(r.mean_sec), medianSec: numOrNull(r.median_sec) };
  },
  E: (rows) => rows
    .map((x) => ({ t: num(x.t, "t"), activity: str(x.activity, "activity"), action: str(x.action, "action"), object: strOrNull(x.object) }))
    .sort((a, b) => a.t - b.t || cmp(a.activity, b.activity) || cmp(a.object ?? "", b.object ?? "")),
  F: (rows) => rows
    .map((x) => ({ version: num(x.version, "version"), arrow: str(x.arrow, "arrow"), fires: num(x.fires, "fires"), falseFires: num(x.false_fires, "false_fires") }))
    .sort((a, b) => a.version - b.version || cmp(a.arrow, b.arrow)),
  G: (rows) => {
    if (!rows.length) return null;
    // 근거가 없는 뺀 화살표는 근거 null인 행 하나로 온다
    const evidence = rows.map((x) => x.evidence).filter((e) => e !== null && e !== undefined).map((e) => num(e, "evidence")).sort((a, b) => a - b);
    return { dropVersion: num(rows[0].drop_version, "drop_version"), hops: num(rows[0].hops, "hops"), evidence };
  },
  // 초 값은 1e-6으로 반올림한 뒤 줄 세운다(소수 오차로 같은 값의 이름 순서가 바뀌지 않게)
  H: (rows) => rows
    .map((x) => ({ object: str(x.object, "object"), overlapSec: Math.round(num(x.overlap_sec, "overlap_sec") * 1e6) / 1e6, container: strOrNull(x.container) }))
    .sort((a, b) => b.overlapSec - a.overlapSec || cmp(a.object, b.object)),
};

/** 같은 답인가. 숫자는 1e-6 차이까지 같다고 본다(초 값의 소수 오차. 정수 값은 그대로 같아야 한다). */
export function sameAnswer<Q extends QName>(_q: Q, a: Answers[Q], b: Answers[Q]): boolean {
  return same(a, b);
}

function same(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) <= 1e-6;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return a === b;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => k in b && same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}
