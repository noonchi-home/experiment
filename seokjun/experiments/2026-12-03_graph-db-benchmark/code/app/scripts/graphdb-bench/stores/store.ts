/**
 * 세 저장소(가 events, 나 graph-sqlite, 다 neo4j)가 함께 따르는 모양.
 * 질문 글은 사람이 쓴 글 하나이고, 매개변수 이름은 $object, $t, $from, $to, $withinSec, $activity, $action, $unseenMin, $windowMs다.
 */
import type { Catalog } from "../catalog";
import { WINDOW_MS, type Line } from "../records";
import { toAnswer, type Answers, type Params, type QName, type Row } from "../questions";

export type StoreName = "events" | "graph-sqlite" | "neo4j";

export interface Store {
  readonly name: StoreName;
  /** 비운 뒤 넣는다. ms는 넣는 데 걸린 시간 */
  load(lines: Line[], catalog: Catalog): Promise<{ ms: number }>;
  /** 사람이 쓴 질문 글(코드 길이를 재는 대상) */
  queryText(q: QName): string;
  /** 질문 글을 그대로 돌린다. timeoutMs가 Infinity면 같은 스레드에서 돌리고(측정), 아니면 시간이 지나면 멈춘다 */
  runRaw(text: string, params: Record<string, unknown>, timeoutMs: number): Promise<{ rows: Row[]; innerMs?: number }>;
  reopen(): Promise<void>;
  close(): Promise<void>;
  size(): Promise<{ diskBytes: number }>;
}

/** 질문 넣는 값 → 질문 글 매개변수. 「지난 30일」 창 길이를 $windowMs로 더한다 */
export function paramsOf(p: object): Record<string, unknown> {
  return { ...p, windowMs: WINDOW_MS };
}

/** 측정용 질문: 시간 제한 없이 같은 스레드에서 돌리고 행을 답으로 바꾼다 */
export async function ask<Q extends QName>(s: Store, q: Q, p: Params[Q]): Promise<{ answer: Answers[Q]; innerMs?: number }> {
  const { rows, innerMs } = await s.runRaw(s.queryText(q), paramsOf(p), Infinity);
  return { answer: toAnswer[q](rows), innerMs };
}
