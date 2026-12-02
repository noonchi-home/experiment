// World State → 트리거 판단용 키워드 글(판단 글). 2026-12-02 사용자 결정: 사진 AI가 사진 한 장의 장면그래프를 바로 답하고(VLM_FACTS_ONLY=1, src/observe/scene.ts),
// 판단 글은 그 장면그래프를 두 가지 줄로 그대로 적는다. 낱말은 World State 낱말 표(src/world/vocab.ts)의 영어 키 그대로다(뒤에서 다른 말로 옮기지 않는다).
//   사람·물건 줄 {사람 또는 물건}{상태}{장소}: 예 {person}{sitting}{on_chair}, {cup_2}{has_contents}{in_hand}
//   관계 줄 {person}{관계}{물건}: 예 {person}{holding}{cup_2}, {person}{mouth_on}{cup_2}. 관계가 없으면 줄이 없다
// 같은 줄을 2초마다 다시 쓰지 않는다: 바뀐 것만 시각과 start·end로 쓰고(최근 windowMs), 이어지는 것은 [ongoing] 줄 하나로 쓴다.
// 2장 확인: World State가 같은 값이 두 답 이어 나오면 확인됨(confirmed)으로 올린다. 확인된 값만 쓴다. 지금만 맞는 값(관계·사람 자리)은 다음 답에 없으면 World State가 지운다.
// 장소는 실제로는 트윈(place "twin": 사람 구역·물건이 놓인 면), 영상 시험에서는 사진 AI 답(place "photo")이다: 우리 시험 영상에는 폰 위치 기록이 없어 트윈 장소가 틀린다.
// 들은 말 줄(「사람이 말함: 「…」」)은 말 트리거 판단에 쓰려고 그대로 둔다(2026-12-01 사용자 「들은 말만 다시 넣어」).
import type { WorldChange, WorldFact, WorldView } from "../../contract/world.js";
import { FACT_FRESH_MS, NOW_FACETS, type Facet, type Target } from "../../world/vocab.js";

/** ms → 그 시간대(분)의 시:분:초. */
const clock = (ms: number, offsetMinutes: number) => new Date(ms + offsetMinutes * 60_000).toISOString().slice(11, 19);

export type PlaceSource = "twin" | "photo";

const PERSON = "person";
/** 사람이 있던 자리가 화면 안인데 사람이 안 보임(World State person.vacant): 「자리 떠남」의 근거. */
export const SEAT_VACANT = `{${PERSON}}{left_seat}`;
/** 사람이 있던 자리가 화면 밖(World State person.out_of_view): 「자리 안 보임」의 근거(fsm 타이머 일시정지). */
export const SEAT_OUT_OF_VIEW = `{${PERSON}}{seat_out_of_view}`;
/** 장소·상태를 모를 때 칸에 쓰는 말. */
export const UNKNOWN = "unknown";

/** 물건 상태 줄로 쓰는 면(순서대로). 몸통(속이 비침·불투명)은 판단에 쓰지 않아 뺀다. */
const OBJECT_STATE_FACETS: readonly Facet[] = ["contents", "open", "screen", "use"];
/** 안 내용을 늘 적는 그릇: 확인된 내용물이 없으면 contents_unknown(모름)이다. */
const VESSELS: ReadonlySet<string> = new Set(["cup", "bottle", "beer_can", "bowl", "pot"]);
/** 관계 값 → 관계 줄 낱말. 바라봄은 물건 쪽 값(looked_at)이라 사람 쪽 말로 바꾼다. */
const RELATION_WORD: Readonly<Record<string, string>> = { looked_at: "looking_at" };

const node = (x: string) => `{${x}}`;
const line = (a: string, b: string, c: string) => `${node(a)}${node(b)}${node(c)}`;

/** 확인된 값이고, 지금만 맞는 면이면 FACT_FRESH_MS 안에 본 값인가(src/world/text.ts current와 같은 규칙에 확인됨을 더함). */
function sure(target: Target, facet: Facet, f: WorldFact | undefined, nowMs: number): f is WorldFact {
  return !!f && f.certainty === "confirmed" && (!NOW_FACETS[target].includes(facet) || nowMs - f.at_ms <= FACT_FRESH_MS);
}

/** 지금 장면그래프 줄과 그 줄이 시작된 시각(촬영 시각). lastPersonPlace: 사람이 안 보일 때 쓰는 마지막 사람 장소. */
export function graphLines(world: WorldView, o: { place: PlaceSource; nowMs: number; lastPersonPlace?: string }): { lines: Map<string, number>; personPlace: string | null } {
  const out = new Map<string, number>();
  const add = (text: string, since: number) => out.set(text, Math.min(out.get(text) ?? since, since));
  const p = world.person;
  let personPlace: string | null = null;
  if (p.visible) {
    const placeFact = sure("person", "place", p.facts.place, o.nowMs) ? p.facts.place : undefined;
    personPlace = o.place === "twin" ? p.zone?.id ?? p.room ?? UNKNOWN : placeFact?.value ?? UNKNOWN;
    const posture = sure("person", "posture", p.facts.posture, o.nowMs) ? p.facts.posture : undefined;
    const since = Math.max(posture?.since_ms ?? p.since_ms ?? o.nowMs, o.place === "photo" ? placeFact?.since_ms ?? 0 : 0);
    add(line(PERSON, posture?.value ?? "visible", personPlace), since);
  } else {
    const last = o.lastPersonPlace ?? UNKNOWN;
    if (p.out_of_view) add(`${SEAT_OUT_OF_VIEW}${node(last)}`, p.since_ms ?? o.nowMs);
    else if (p.vacant) add(`${SEAT_VACANT}${node(last)}`, p.vacant.since_ms);
    else add(line(PERSON, "not_visible", UNKNOWN), p.since_ms ?? o.nowMs);
  }
  for (const ob of world.objects) {
    if (ob.status === "gone") continue;
    const placeFact = sure("object", "place", ob.facts.place, o.nowMs) ? ob.facts.place : undefined;
    const inHand = placeFact?.value === "in_hand" || p.holding.includes(ob.id);
    const place = inHand ? "in_hand"
      : o.place === "twin" ? (ob.surface ? `${ob.surface}${ob.surface_part === "basin" ? "/basin" : ""}` : placeFact?.value ?? UNKNOWN)
      : placeFact?.value ?? UNKNOWN;
    const placeSince = placeFact?.since_ms ?? ob.first_seen_ms;
    let stated = false;
    for (const facet of OBJECT_STATE_FACETS) {
      const f = ob.facts[facet];
      if (sure("object", facet, f, o.nowMs)) {
        add(line(ob.id, f.value, place), Math.max(f.since_ms, placeSince));
        stated = true;
      } else if (facet === "contents" && VESSELS.has(ob.cls)) {
        add(line(ob.id, "contents_unknown", place), placeSince);
        stated = true;
      }
    }
    if (!stated) add(line(ob.id, "visible", place), placeSince);
    if (!p.visible || ob.status !== "present") continue;
    if (inHand) add(line(PERSON, "holding", ob.id), placeFact?.value === "in_hand" ? placeFact.since_ms : ob.last_seen_ms);
    relations(ob.facts, "object", ob.id, o.nowMs, add);
  }
  for (const fx of world.fixtures) {
    for (const facet of OBJECT_STATE_FACETS) {
      const f = fx.facts[facet];
      if (sure("fixture", facet, f, o.nowMs)) add(line(fx.id, f.value, fx.room ?? UNKNOWN), f.since_ms);
    }
    if (p.visible) relations(fx.facts, "fixture", fx.id, o.nowMs, add);
  }
  return { lines: out, personPlace };
}

/** 사람 → 물건 관계 줄(contact·gaze 면). */
function relations(facts: Partial<Record<Facet, WorldFact>>, target: Target, id: string, nowMs: number, add: (text: string, since: number) => void): void {
  for (const facet of ["contact", "gaze"] as const) {
    const f = facts[facet];
    if (sure(target, facet, f, nowMs)) add(line(PERSON, RELATION_WORD[f.value] ?? f.value, id), f.since_ms);
  }
}

/** 판단 글을 2초마다 만든다. 앞 글과 견줘 생긴 줄(start)·없어진 줄(end)을 시각과 함께 windowMs 동안 남기고, 지금 줄은 [ongoing]으로 쓴다.
 *  start·end 줄은 「HH:MM:SS 」로 시작하고 남아 있는 동안 글이 같다: fsm 쪽이 직전 판단 뒤 처음 보인 줄에 「(새로)」를 붙인다(noonchi-fsm pick.ts marked). */
export class KeywordGraph {
  private prev = new Map<string, { since: number; at: number }>();
  private events: { at: number; text: string }[] = [];
  private lastPersonPlace: string | undefined;

  constructor(private readonly o: { place: PlaceSource; offsetMinutes: number; windowMs?: number }) {}

  text(world: WorldView, recent: readonly WorldChange[], nowMs: number): string {
    const at = (ms: number) => clock(ms, this.o.offsetMinutes);
    const { lines, personPlace } = graphLines(world, { place: this.o.place, nowMs, lastPersonPlace: this.lastPersonPlace });
    if (personPlace !== null && personPlace !== UNKNOWN) this.lastPersonPlace = personPlace;
    for (const [text, since] of lines) if (!this.prev.has(text)) this.events.push({ at: since, text: `start ${text}` });
    for (const [text, was] of this.prev) if (!lines.has(text)) this.events.push({ at: was.at, text: `end ${text}` });
    this.prev = new Map([...lines].map(([text, since]) => [text, { since, at: world.at_ms }]));
    const from = nowMs - (this.o.windowMs ?? 10_000);
    this.events = this.events.filter((e) => e.at >= from);
    const heard = recent.filter((c) => c.kind === "heard" && c.at_ms >= from && c.at_ms <= nowMs).map((c) => ({ at: c.at_ms, text: c.text }));
    const changes = [...this.events, ...heard].sort((a, b) => a.at - b.at).map((e) => `${at(e.at)} ${e.text}`);
    const ongoing = [...lines].sort((a, b) => a[1] - b[1]).map(([text, since]) => `[ongoing] ${text} since ${at(since)} (${Math.max(0, Math.round((nowMs - since) / 1000))}s)`);
    return [...changes, ...ongoing].join("\n");
  }
}
