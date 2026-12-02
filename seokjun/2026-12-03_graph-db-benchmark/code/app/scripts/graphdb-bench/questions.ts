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
  E: { t: Ms; activity: string; action: string; object: string | null }[];   // t, activity 오름차순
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

const num = (v: unknown): number => Number(v);
const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const strOrNull = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
/** 글자 비교는 코드 단위 순서(SQLite 기본 BINARY와 같다) */
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** 행 → 답. 순서가 있는 답은 여기서 정해진 순서로 다시 줄 세운다(H의 상위 3개 고르기는 질문 글이 한다). */
export const toAnswer: { [Q in QName]: (rows: Row[]) => Answers[Q] } = {
  A: (rows) => (rows.length ? { container: String(rows[0].container) } : null),
  B: (rows) => {
    if (!rows.length) return null;
    const r = [...rows].sort((a, b) => num(a.depth) - num(b.depth));
    return { chain: r.map((x) => String(x.container)), room: strOrNull(r[r.length - 1].room) };
  },
  C: (rows) => (rows.length ? num(rows[0].n) : 0),
  D: (rows) => {
    const r = rows[0] ?? { n: 0, mean_sec: null, median_sec: null };
    return { n: num(r.n), meanSec: numOrNull(r.mean_sec), medianSec: numOrNull(r.median_sec) };
  },
  E: (rows) => rows
    .map((x) => ({ t: num(x.t), activity: String(x.activity), action: String(x.action), object: strOrNull(x.object) }))
    .sort((a, b) => a.t - b.t || cmp(a.activity, b.activity)),
  F: (rows) => rows
    .map((x) => ({ version: num(x.version), arrow: String(x.arrow), fires: num(x.fires), falseFires: num(x.false_fires) }))
    .sort((a, b) => a.version - b.version || cmp(a.arrow, b.arrow)),
  G: (rows) => {
    if (!rows.length) return null;
    // 근거가 없는 뺀 화살표는 근거 null인 행 하나로 온다
    const evidence = rows.map((x) => x.evidence).filter((e) => e !== null && e !== undefined).map(num).sort((a, b) => a - b);
    return { dropVersion: num(rows[0].drop_version), hops: num(rows[0].hops), evidence };
  },
  H: (rows) => rows
    .map((x) => ({ object: String(x.object), overlapSec: num(x.overlap_sec), container: strOrNull(x.container) }))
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
