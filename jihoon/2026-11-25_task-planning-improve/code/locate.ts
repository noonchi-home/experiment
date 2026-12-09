// 자리를 모르는 물건의 후보 만들기(EPoG III-B처럼 두 번 묻기: ① 어느 방 → ② 그 방의 어느 가구).
// 보기는 트윈에서 그대로 준다(방 목록, 그 방의 그릇·면 가구). 답이 보기에 없으면 버린다.
// 묻는 쪽(ask)은 주입한다: 시험에서는 정해 둔 답(scripted), 실제로는 LLM(llmAsk). 이 파일은 LLM을 직접 부르지 않는다.
import { factOf, type State } from "./pddl.ts";
import { type World } from "./home.ts";
import type { Msg } from "./llm.ts";
import { placeUnknown } from "./simulate.ts";

export interface Option { id: string; label: string }
export interface Question { kind: "room" | "receptacle"; object: string; objectLabel: string; room?: string; options: Option[]; tried: string[] }
/** 질문 하나에 보기 id 하나(또는 "none")로 답한다. */
export type Ask = (q: Question) => Promise<string>;
export interface Candidate { room: string; place: string; relation: "obj_inside" | "obj_ontop" }

/** 물건을 둘 수 있는 가구(VirtualHome 속성 containers 또는 surfaces). 앉는 가구는 뺀다(사람 자리). */
function receptacles(w: World, room: string | null) {
  return [...w.entities.values()].filter((e) => e.kind === "furniture" && (!room || e.room === room)
    && (e.props.includes("containers") || e.props.includes("surfaces")) && !e.props.includes("sittable"));
}

const label = (w: World, id: string) => { const e = w.entities.get(id); return e?.label ? `${e.label}(${e.vh})` : (e?.vh ?? id); };

/** 계획 쪽에서 자리를 모르는 물건인가(본 적 없음, 또는 기록만 있고 확인 안 됨). */
export function isLost(s: State, o: string): boolean {
  return placeUnknown(s, o) || ![...s.facts].some((f) => { const [p, a, b] = f.split(" "); return ((p === "obj_inside" || p === "obj_ontop") && a === o) || ((p === "holds_rh" || p === "holds_lh" || p === "has") && b === o); });
}

/** 두 번 묻기로 후보 하나. tried = 이미 열어 보고 없던 가구. 답이 보기에 없거나 "none"이면 null. */
export async function guess(w: World, object: string, ask: Ask, tried: string[] = []): Promise<Candidate | null> {
  const left = receptacles(w, null).filter((e) => !tried.includes(e.id));
  const rooms = [...new Set(left.map((e) => e.room).filter((r): r is string => !!r))];
  if (!rooms.length) return null;
  const base = { object, objectLabel: label(w, object), tried };
  const room = await ask({ ...base, kind: "room", options: rooms.map((r) => ({ id: r, label: r })) });
  if (!rooms.includes(room)) return null;
  const inRoom = left.filter((e) => e.room === room);
  const place = await ask({ ...base, kind: "receptacle", room, options: inRoom.map((e) => ({ id: e.id, label: label(w, e.id) })) });
  const e = inRoom.find((x) => x.id === place);
  if (!e) return null;
  return { room, place: e.id, relation: e.props.includes("containers") ? "obj_inside" : "obj_ontop" };
}

/** 짐작을 '모름' 사실로 넣는다(계획은 check 없이 집을 수 없다). 실제 자리(시험용 정답)는 건드리지 않는다.
 *  짐작이 정답과 같은 사실이면 그 사실은 이제 계획 쪽도 '짐작'으로 아는 것이라 hidden에서 뺀다. */
export function setGuess(w: World, object: string, c: Candidate): void {
  for (const f of [factOf(c.relation, [object, c.place]), factOf("obj_next_to", [object, c.place]), factOf("obj_next_to", [c.place, object])]) {
    w.state.unknown.add(f);
    w.hidden.delete(f);
  }
}

/** 말로 들은 자리("냉장고에서 맥주")는 믿는다: 확실한 사실로 넣는다. 틀렸으면 실행 중 끝 조건(카메라)에서 걸린다. */
export function setStated(w: World, s: State, object: string, place: string): void {
  const e = w.entities.get(place);
  if (!e) throw new Error(`말로 들은 자리 ${place}가 트윈에 없음`);
  const rel = e.props.includes("containers") ? "obj_inside" : "obj_ontop";
  for (const f of [factOf(rel, [object, place]), factOf("obj_next_to", [object, place]), factOf("obj_next_to", [place, object])]) { s.facts.add(f); s.unknown.delete(f); }
}

/** LLM에 보낼 글(실험 B처럼 OpenRouter chatJson에 넣는다). 답은 {"answer": "<보기 id 또는 none>"}. */
export function questionMessages(q: Question): Msg[] {
  const ask = q.kind === "room"
    ? `"${q.objectLabel}"(${q.object})는 이 집의 어느 방에 있을 가능성이 가장 높은가?`
    : `"${q.objectLabel}"(${q.object})는 방 ${q.room}의 어느 가구 안이나 위에 있을 가능성이 가장 높은가?`;
  return [
    { role: "system", content: "집안 물건이 어디 있을지 상식으로 짐작한다. 보기 id 하나만 고른다. 어울리는 보기가 없으면 none." },
    { role: "user", content: [ask, "보기:", ...q.options.map((o) => `- ${o.id}: ${o.label}`), ...(q.tried.length ? [`이미 열어 보고 없던 곳: ${q.tried.join(", ")}`] : []), '답은 JSON 하나: {"answer": "<id>"}'].join("\n") },
  ];
}

/** 실제 LLM으로 묻기(이 실험에서는 아직 돌리지 않는다). */
export function llmAsk(model: string): Ask {
  return async (q) => {
    const { chatJson } = await import("./llm.ts");
    const r = await chatJson(model, questionMessages(q));
    const a = (r.json as { answer?: unknown } | null)?.answer;
    return typeof a === "string" ? a : "none";
  };
}

/** 시험용: 질문마다 정해 둔 답을 차례로 낸다(방 질문은 rooms, 가구 질문은 places). */
export function scriptedAsk(rooms: string[], places: string[]): Ask & { asked: Question[] } {
  const asked: Question[] = [];
  let r = 0, p = 0;
  const f = (async (q: Question) => { asked.push(q); return q.kind === "room" ? (rooms[r++] ?? "none") : (places[p++] ?? "none"); }) as Ask & { asked: Question[] };
  f.asked = asked;
  return f;
}
