// 집 → VirtualHome 술어로 쓴 처음 상태(EAI의 s0). 가구·가전은 트윈 배치(data/homes/*.json: 좌표·방향·바닥 크기),
// 작은 물건·사람 좌표·켜진 가전·가전 연결은 장면(data/tasks.json scenes)에서 온다.
// 실제 서버에서는 장면이 World State(카메라가 본 물건의 트윈 좌표·면, 사람 발 위치, 가전 연결 상태)에서 모인다.
// 사실을 만드는 방법:
//   속성(grabbable·can_open …)      ← VirtualHome properties_data.json (vh-names.ts로 이름 맞춤)
//   closed / off / plugged_in        ← 속성 can_open / has_switch / has_plug·has_switch의 기본값(VirtualHome 과제 파일과 같은 방식)
//   obj_ontop·obj_inside·obj_next_to ← 물건 좌표가 바닥 크기 안에 드는 면, 또는 장면의 inside. obj_next_to는 VirtualHome 과제 파일처럼 양쪽으로
//   inside_room                      ← 트윈 방
//   next_to character X              ← 폰 든 사람 위치에서 가장 가까운 가구(+그 가구 옆 물건)
//   user_reach S (우리 술어)         ← 사용자 위치에서 1.5m 안, 같은 방의 면(앉는 가구 제외)
import { readFileSync } from "node:fs";
import { factOf, loadDomain, type Domain, type State } from "./pddl.ts";
import { vhOf } from "./vh-names.ts";

export type Vec2 = [number, number];
export interface Entity {
  id: string; type: string; vh: string; props: string[]; added: boolean;
  room: string | null; label: string | null;
  position: Vec2 | null; facing_deg: number; footprint: [number, number] | null;
  kind: "furniture" | "item" | "room" | "person";
}
export interface World {
  name: string; dom: Domain;
  entities: Map<string, Entity>;
  /** PDDL 물건 목록: id → 형(object | character). */
  objects: Map<string, string>;
  state: State;
  derived: string[];
  /** 본 적 없는 물건의 실제 사실(시험용 정답). 계획 설명에서 뺀다. */
  hidden: Set<string>;
}

export interface Scene {
  home: string;
  user_pos: Vec2;
  helper_pos: Vec2;
  /**
   * 작은 물건. 자리는 at(좌표) 또는 inside(그릇 id).
   * unknown: 마지막 기록은 있지만 카메라로 아직 확인 못 함(계획 쪽에 '모름'으로 보임).
   * hidden: 실제 자리는 시험용으로만 알고 계획 쪽은 아무것도 모름(본 적 없는 물건). 계획 설명에 나오지 않는다.
   */
  items: { id: string; type: string; label: string; at?: Vec2; inside?: string; unknown?: boolean; hidden?: boolean }[];
  power_on?: string[];
  open?: string[];
  connected?: string[];
}

export const REACH_M = 1.5;
export const SEAT_M = 0.5;
export const ME = "character";
export const USER = "user";

const DATA = new URL("../data/", import.meta.url);
export const DOMAIN = loadDomain(new URL("vh/virtualhome.pddl", DATA), new URL("noonchi.pddl", DATA));

function local(e: Entity, p: Vec2): { w: number; d: number } {
  const t = (e.facing_deg * Math.PI) / 180;
  const dx = p[0] - e.position![0], dy = p[1] - e.position![1];
  return { d: dx * Math.cos(t) + dy * Math.sin(t), w: -dx * Math.sin(t) + dy * Math.cos(t) };
}

export function distToEntity(e: Entity, p: Vec2): number {
  if (!e.position) return Infinity;
  if (!e.footprint) return Math.hypot(p[0] - e.position[0], p[1] - e.position[1]);
  const { w, d } = local(e, p);
  const [fw, fd] = e.footprint;
  return Math.hypot(Math.max(0, Math.abs(w) - fw / 2), Math.max(0, Math.abs(d) - fd / 2));
}

export function distance(w: World, a: string, b: string): number {
  const pa = w.entities.get(a)?.position, pb = w.entities.get(b)?.position;
  return pa && pb ? Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) : 0;
}

const area = (e: Entity) => (e.footprint ? e.footprint[0] * e.footprint[1] : Infinity);

export function loadWorld(scene: Scene): World {
  const home = JSON.parse(readFileSync(new URL(`homes/${scene.home}.json`, DATA), "utf8")) as { items: Omit<Entity, "vh" | "props" | "added" | "kind">[] };
  const entities = new Map<string, Entity>();
  const facts = new Set<string>();
  const unknown = new Set<string>();
  const derived: string[] = [];
  const add = (pred: string, ...args: string[]) => { const f = factOf(pred, args); facts.add(f); return f; };
  const besides = (a: string, b: string) => [add("obj_next_to", a, b), add("obj_next_to", b, a)];

  for (const o of home.items) {
    const v = vhOf(o.type);
    entities.set(o.id, { ...o, vh: v.name, props: v.props, added: v.added, kind: "furniture" });
  }
  const furniture = [...entities.values()];
  for (const it of scene.items) {
    const v = vhOf(it.type);
    entities.set(it.id, { id: it.id, type: it.type, vh: v.name, props: v.props, added: v.added, room: null, label: it.label, position: it.at ?? null, facing_deg: 0, footprint: null, kind: "item" });
  }

  // 속성과 기본 상태
  for (const e of entities.values()) {
    for (const p of e.props) add(p, e.id);
    if (e.props.includes("can_open")) add(scene.open?.includes(e.id) ? "open" : "closed", e.id);
    if (e.props.includes("has_switch")) add(scene.power_on?.includes(e.id) ? "on" : "off", e.id);
    if (e.props.includes("has_plug") || e.props.includes("has_switch")) add("plugged_in", e.id);
  }
  for (const d of scene.connected ?? []) add("connected", d);

  // 작은 물건의 자리
  for (const it of scene.items) {
    const e = entities.get(it.id)!;
    let rel: string[];
    let under: Entity;
    if (it.at) {
      const cands = furniture.filter((f) => f.props.includes("surfaces") && distToEntity(f, it.at!) === 0).sort((a, b) => area(a) - area(b));
      if (!cands[0]) throw new Error(`${it.id} 좌표 ${it.at} 아래에 면이 없음`);
      under = cands[0];
      rel = [add("obj_ontop", it.id, under.id)];
      derived.push(`obj_ontop ${it.id} ${under.id}  ← ${it.id} 좌표가 ${under.id}(${under.vh}) 바닥 안`);
    } else {
      under = entities.get(it.inside!)!;
      rel = [add("obj_inside", it.id, under.id)];
    }
    rel.push(...besides(it.id, under.id));
    e.room = under.room;
    e.position ??= under.position;
    if (it.unknown) for (const f of rel) unknown.add(f);
  }

  // 방
  for (const r of new Set([...entities.values()].map((e) => e.room).filter((x): x is string => !!x))) {
    entities.set(r, { id: r, type: "room", vh: "room", props: [], added: false, room: null, label: null, position: null, facing_deg: 0, footprint: null, kind: "room" });
  }
  for (const e of entities.values()) if (e.room) add("inside_room", e.id, e.room);

  // 사용자
  const near = (p: Vec2, ok: (e: Entity) => boolean, max = Infinity) =>
    furniture.filter(ok).map((e) => ({ e, d: distToEntity(e, p) })).filter((x) => x.d <= max).sort((a, b) => a.d - b.d);
  const seat = near(scene.user_pos, (e) => e.props.includes("sittable"), SEAT_M)[0];
  if (!seat) throw new Error(`사용자 위치 ${scene.user_pos} 가까이 앉는 자리가 없음`);
  entities.set(USER, { id: USER, type: "person", vh: "person", props: ["person"], added: false, room: seat.e.room, label: "사용자", position: scene.user_pos, facing_deg: 0, footprint: null, kind: "person" });
  add("person", USER);
  besides(USER, seat.e.id);
  add("inside_room", USER, seat.e.room!);
  derived.push(`obj_next_to ${USER} ${seat.e.id}  ← 사용자 위치에서 ${seat.d.toFixed(2)}m`);
  for (const r of near(scene.user_pos, (e) => e.props.includes("surfaces") && !e.props.includes("sittable"), REACH_M).filter((x) => x.e.room === seat.e.room)) {
    add("user_reach", r.e.id);
    derived.push(`user_reach ${r.e.id}  ← 사용자 위치에서 ${r.d.toFixed(2)}m (${REACH_M}m 안)`);
  }

  // 도우미(폰 든 사람) = VirtualHome character
  const at = near(scene.helper_pos, () => true)[0]!;
  add("next_to", ME, at.e.id);
  for (const f of [...facts]) { const [p, a, b] = f.split(" "); if (p === "obj_next_to" && b === at.e.id) add("next_to", ME, a!); }
  if (at.e.room) add("inside", ME, at.e.room);
  derived.push(`next_to ${ME} ${at.e.id}  ← 폰 든 사람 위치에서 가장 가까운 가구(${at.d.toFixed(2)}m)`);

  // 본 적 없는 물건: 그 물건이 든 관계 사실(자리·옆·방)은 모두 계획 쪽에서 모른다. 속성(grabbable 등)은 종류로 안다.
  const hidden = new Set<string>();
  for (const it of scene.items.filter((x) => x.hidden)) {
    for (const f of facts) { const [, ...args] = f.split(" "); if (args.length > 1 && args.includes(it.id)) { unknown.add(f); hidden.add(f); } }
  }

  const objects = new Map<string, string>([...[...entities.keys()].map((id) => [id, "object"] as [string, string]), [ME, "character"]]);
  return { name: scene.home, dom: DOMAIN, entities, objects, state: { facts, unknown }, derived, hidden };
}

/** 변하지 않는 속성 술어인가(속성 23가지, person, user_reach, connected: 어떤 동작도 바꾸지 않는다). */
const staticPred = (w: World, p: string) => !w.dom.adds.has(p) && !w.dom.dels.has(p);

/** 계획 모델에 줄 집 설명. 좌표는 주지 않는다. */
export function describeWorld(w: World): string {
  const ents = [...w.entities.values()].filter((e) => e.kind === "furniture" || e.kind === "item");
  const roomKnown = (e: Entity) => e.room && !w.state.unknown.has(factOf("inside_room", [e.id, e.room]));
  const lines = ents.map((e) => `- ${e.id}: ${e.vh}; ${e.props.join(",") || "속성 없음"}${roomKnown(e) ? `; 방 ${e.room}` : ""}${e.label ? `; ${e.label}` : ""}`);
  const unknownShown = [...w.state.unknown].filter((f) => !w.hidden.has(f) && !f.startsWith("obj_next_to") && !f.startsWith("inside_room"));
  const rooms = [...w.entities.values()].filter((e) => e.kind === "room").map((e) => e.id);
  const known = [...w.state.facts].filter((f) => !w.state.unknown.has(f));
  const LISTED = ["closed", "open", "on", "off", "plugged_in", "connected", "user_reach"];
  const group = (pred: string) => known.filter((f) => f.split(" ")[0] === pred && f.split(" ").length === 2).map((f) => f.split(" ")[1]).join(", ");
  const rel = known.filter((f) => {
    const [p, a, b] = f.split(" ");
    if (LISTED.includes(p!) || p === "inside_room" || (staticPred(w, p!) && p !== "person")) return false;
    if (p === "person") return false;
    if (p === "obj_next_to") return w.entities.get(a!)?.kind !== "furniture" && w.entities.get(b!)?.kind === "furniture"; // 한쪽만 보여 줌
    return true;
  }).sort();
  return [
    `물건(id: VirtualHome 이름; 속성; 방; 이름). 도우미 자신은 ${ME}, 사용자는 ${USER}(person, 방 ${w.entities.get(USER)!.room}).`, ...lines,
    `방: ${rooms.join(", ")}`,
    "", "아는 사실:", ...rel.map((f) => `- ${f}`),
    ...LISTED.map((p) => [p, group(p)] as const).filter(([, v]) => v).map(([p, v]) => `- ${p}: ${v}`),
    "- obj_next_to는 양쪽으로 참이다(obj_next_to a b이면 obj_next_to b a).",
    "", "모르는 사실(카메라로 아직 못 봄: 마지막 기록이나 짐작. 확인하려면 check):",
    ...(unknownShown.length ? unknownShown.map((f) => `- ${f} ?`) : ["- 없음"]),
  ].join("\n");
}
