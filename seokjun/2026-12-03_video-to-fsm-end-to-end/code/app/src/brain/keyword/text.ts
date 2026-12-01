// World State → 트리거 판단용 키워드 글. World State 관찰 텍스트(src/world/text.ts textFromWorld)에서 VLM 요약 문장 줄을 빼고, 사람 자리 줄 하나를 더한다.
// 들은 말 줄(「사람이 말함: 「…」」)은 말 트리거 판단에 쓰려고 남긴다(2026-12-01 사용자 「들은 말만 다시 넣어」). 판단에만 쓰고 기록에는 저장소 규칙대로 가려진다.
// World State 코드는 고치지 않는다(팀이 같이 쓰는 코드).
import type { WorldChange, WorldView } from "../../contract/world.js";
import { clock, textFromWorld } from "../../world/text.js";

/** 빼는 줄: VLM 한 줄 요약(「VLM: …」). 장면은 키워드로만 판단한다(11-26 회의 「문장도 저장하지 않고 키워드로만」). */
const SENTENCE_KINDS: ReadonlySet<WorldChange["kind"]> = new Set(["vlm"]);

/** 사람이 있던 자리가 화면 안인데 사람이 안 보임(World State person.vacant): 「자리 떠남」의 근거. */
export const SEAT_VACANT = "사람 있던 자리 보임, 사람 없음";
/** 사람이 있던 자리가 화면 밖(World State person.out_of_view): 「자리 안 보임」의 근거(fsm 타이머 일시정지). */
export const SEAT_OUT_OF_VIEW = "사람 있던 자리 화면 밖";

/** 최근 windowMs(기본 10초 = 2초 간격 사진 5장)의 키워드 글. */
export function keywordText(world: WorldView, recent: readonly WorldChange[], o: { nowMs: number; offsetMinutes: number; windowMs?: number }): string {
  const text = textFromWorld(world, recent.filter((c) => !SENTENCE_KINDS.has(c.kind)), { ...o, windowMs: o.windowMs ?? 10_000 });
  const p = world.person;
  const seat = p.vacant ? `[지속] ${SEAT_VACANT}: ${clock(p.vacant.since_ms, o.offsetMinutes)}부터` : p.out_of_view ? `[지속] ${SEAT_OUT_OF_VIEW}` : null;
  return [text, seat].filter(Boolean).join("\n");
}
