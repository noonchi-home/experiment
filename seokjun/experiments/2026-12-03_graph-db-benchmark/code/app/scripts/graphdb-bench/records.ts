/** 그래프 DB 비교 실험의 원래 기록 줄 모양. 세 저장소에는 이 줄만 그대로 넣는다. */
export type Ms = number;

export type Line =
  | { id: number; t: Ms; kind: "scene"; edge: "start" | "end"; subject: string; relation: string; target: string }
  | { id: number; t: Ms; kind: "activity"; edge: "start" | "end"; activity: string }
  | { id: number; t: Ms; kind: "signal"; name: string; object?: string }
  | { id: number; t: Ms; kind: "container"; edge: "start" | "end"; inner: string; outer: string }
  | { id: number; t: Ms; kind: "robot"; action: string; arrow: string; object?: string }
  | { id: number; t: Ms; kind: "fire"; signal: string; arrow: string; version: number; cause: number }
  | { id: number; t: Ms; kind: "night"; version: number; day: string; arrows: Arrow[]; dropped: Dropped[] };

/** 습관 지도의 화살표 하나. evidence는 근거가 된 기록 줄 번호들. */
export interface Arrow { key: string; from: string; signal: string; to: string; action?: string; timerSec?: number; evidence: number[] }
/** 밤에 뺀 화살표와 그 근거. */
export interface Dropped { key: string; evidence: number[] }

/** 화살표를 가리키는 글: 「출발|신호|도착|로봇 행동」. 행동이 없으면 끝이 빈 글. */
export function arrowKey(a: { from: string; signal: string; to: string; action?: string }): string {
  return `${a.from}|${a.signal}|${a.to}|${a.action ?? ""}`;
}

/** 물건이 칸에 놓임: scene 줄의 relation. */
export const PLACED = "placed_at";
/** container 줄의 outer가 방이면 이 앞말이 붙는다. */
export const ROOM_PREFIX = "room:";
export const DAY_MS = 86_400_000;
/** 「지난 30일」 창. */
export const WINDOW_MS = 30 * DAY_MS;
