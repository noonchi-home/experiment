// World State → 트리거 판단용 키워드 글. World State 관찰 텍스트(src/world/text.ts textFromWorld)에서 VLM 요약 문장 줄을 빼고, 사람 자리 줄 하나를 더한다.
// 들은 말 줄(「사람이 말함: 「…」」)은 말 트리거 판단에 쓰려고 남긴다(2026-12-01 사용자 「들은 말만 다시 넣어」). 판단에만 쓰고 기록에는 저장소 규칙대로 가려진다.
// 관계(대상이 있는 값)는 3칸 장면그래프 줄 {주어}{관계}{대상}로 바꾼다(2026-12-02 사용자 결정, 슬라이드 방식). 속성(대상이 없는 값)은 「주어 값」 그대로 둔다.
// World State 코드는 고치지 않고 이 층에서 글만 바꾼다. 시각 머리(HH:MM:SS)·[지속] 꼬리(「: …부터」)·사람 자리 줄은 그대로 둔다(fsm 쪽 「(새로)」 표시·자리 안 보임 검사가 기댄다).
import type { WorldChange, WorldView } from "../../contract/world.js";
import { GUESS, OBJECT_NAME } from "../../world/labels.js";
import { clock, textFromWorld } from "../../world/text.js";

/** 빼는 줄: VLM 한 줄 요약(「VLM: …」). 장면은 키워드로만 판단한다(11-26 회의 「문장도 저장하지 않고 키워드로만」). */
const SENTENCE_KINDS: ReadonlySet<WorldChange["kind"]> = new Set(["vlm"]);

/** 사람이 있던 자리가 화면 안인데 사람이 안 보임(World State person.vacant): 「자리 떠남」의 근거. */
export const SEAT_VACANT = "사람 있던 자리 보임, 사람 없음";
/** 사람이 있던 자리가 화면 밖(World State person.out_of_view): 「자리 안 보임」의 근거(fsm 타이머 일시정지). */
export const SEAT_OUT_OF_VIEW = "사람 있던 자리 화면 밖";

const PERSON = OBJECT_NAME.person!;
/** 대상을 모르는 칸(World State가 사람 자리나 든 물건을 적지 않았을 때). */
export const UNKNOWN_TARGET = "?";
const node = (x: string) => `{${x}}`;
const triple = (s: string, r: string, o: string) => `${node(s)}${node(r)}${node(o)}`;

/** 사람 값 → 3칸(사람 자세·자리·든 것). 여기 없는 값(서 있음·보임·쓰러짐 의심…)은 속성으로 그대로 둔다. */
const PERSON_RELATION: Readonly<Record<string, string>> = {
  "앉아 있음": triple(PERSON, "앉아 있다", UNKNOWN_TARGET),
  "누워 있음": triple(PERSON, "누워 있다", UNKNOWN_TARGET),
  "의자 위": triple(PERSON, "위에 있다", "의자"),
  "소파 위": triple(PERSON, "위에 있다", "소파"),
  "침대 위": triple(PERSON, "위에 있다", "침대"),
  "바닥": triple(PERSON, "위에 있다", "바닥"),
  "물건을 들고 있음": triple(PERSON, "들고 있다", "물건"),
  "입에 대고 있음": triple(PERSON, "입에 대고 있다", "컵·병·캔"),
};

/** 물건 이름 글(「컵」「맥주 캔」…): 긴 것부터 맞춘다. */
const OBJECT_LABELS = Object.entries(OBJECT_NAME).filter(([k]) => k !== "person").map(([, v]) => v).sort((a, b) => b.length - a.length);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** 「컵 cup_3 나머지」: 물건 이름, id(영문 소문자로 시작), 나머지. 가전 줄은 방 이름이 앞에 와서 맞지 않는다(속성 그대로). */
const OBJECT_LINE = new RegExp(`^(${OBJECT_LABELS.map(escape).join("|")}) ([a-z][a-z0-9_]*) (.+)$`);
const GUESS_TAIL = `(${GUESS})`;

/** 물건 자리 글 → 3칸. 자리가 아니면(속이 비침·내용물 있음…) null. */
function placeTriple(subject: string, place: string): string | null {
  const guess = place.endsWith(GUESS_TAIL);
  const p = guess ? place.slice(0, -GUESS_TAIL.length) : place;
  const tail = guess ? GUESS_TAIL : "";
  if (p === "손에 있음") return triple(PERSON, "들고 있다", subject) + tail;
  if (p === "바닥") return triple(subject, "위에 있다", "바닥") + tail;
  const inside = p.match(/^(.+) 안(?: · 치움)?$/);
  if (inside) return triple(subject, "안에 있다", inside[1]!) + tail;
  const on = p.match(/^(.+) 위$/);
  if (on) return triple(subject, "위에 있다", on[1]!) + tail;
  return null;
}

/** 줄 내용(시각 머리·[지속] 꼬리를 뗀 것) 하나를 장면그래프 글로. 바꿀 것이 없으면 그대로. */
export function sceneGraphContent(content: string): string {
  if (content.startsWith(`${PERSON} `)) {
    // 「사람 보임 · 거실·복도 · 냉장고 가까이」: 가까이 조각만 관계로
    const parts = content.split(" · ");
    if (parts.length > 1) return parts.map((x) => (x.endsWith(" 가까이") ? triple(PERSON, "가까이 있다", x.slice(0, -" 가까이".length)) : x)).join(" · ");
    return PERSON_RELATION[content.slice(PERSON.length + 1)] ?? content;
  }
  const m = content.match(OBJECT_LINE);
  if (!m) return content;
  const subject = `${m[1]} ${m[2]}`;
  const rest = m[3]!;
  // 「컵 cup_3 보임 · 거실·복도 식탁 위」: 보임은 속성, 자리는 관계
  const seen = rest.match(/^보임 · (.+)$/);
  if (seen) {
    const rel = placeTriple(subject, seen[1]!);
    return rel ? `${node(subject)} 보임 · ${rel}` : content;
  }
  return placeTriple(subject, rest) ?? content;
}

/** 키워드 글 한 줄을 장면그래프 글로: 변화 줄(「HH:MM:SS 내용」, 묶인 줄 「HH:MM:SS~HH:MM:SS 내용 N번」)과 [지속] 줄(「[지속] 내용: 꼬리」)의 내용만 바꾼다. */
export function sceneGraphLine(line: string): string {
  const change = line.match(/^(\d{2}:\d{2}:\d{2}(?:~\d{2}:\d{2}:\d{2})? )(.+?)( \d+번)?$/);
  if (change) return `${change[1]}${sceneGraphContent(change[2]!)}${change[3] ?? ""}`;
  const lasting = line.match(/^(\[지속\] )(.+?)(: .*)$/);
  if (lasting) return `${lasting[1]}${sceneGraphContent(lasting[2]!)}${lasting[3]}`;
  return line;
}

/** 최근 windowMs(기본 10초 = 2초 간격 사진 5장)의 키워드 글. 관계 줄은 3칸 장면그래프 글이다. */
export function keywordText(world: WorldView, recent: readonly WorldChange[], o: { nowMs: number; offsetMinutes: number; windowMs?: number }): string {
  const text = textFromWorld(world, recent.filter((c) => !SENTENCE_KINDS.has(c.kind)), { ...o, windowMs: o.windowMs ?? 10_000 });
  const p = world.person;
  const seat = p.vacant ? `[지속] ${SEAT_VACANT}: ${clock(p.vacant.since_ms, o.offsetMinutes)}부터` : p.out_of_view ? `[지속] ${SEAT_OUT_OF_VIEW}` : null;
  return [text.split("\n").map(sceneGraphLine).join("\n"), seat].filter(Boolean).join("\n");
}
