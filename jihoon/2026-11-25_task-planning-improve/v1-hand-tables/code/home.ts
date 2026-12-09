// 집 → 사실 목록. 가구·가전은 트윈 배치(data/homes/*.json: 좌표·방향·바닥 크기)에서, 작은 물건과 사람 좌표는 장면(data/tasks.json scenes)에서 온다.
// 실제 서버에서는 장면이 World State(카메라가 본 물건의 트윈 좌표, 사람 발 위치, 가전 연결 상태)에서 모인다.
// 관계 사실(on·near·user_at·user_reach)은 사람이 적지 않고 아래 기하 계산으로 만든다.
import { readFileSync } from "node:fs";
import { fact, type State } from "./facts.ts";
import { propsOf, type Prop } from "./kinds.ts";

export type Vec2 = [number, number];
export interface Entity {
  id: string; type: string; props: Prop[]; room: string | null; label: string | null;
  position: Vec2 | null; facing_deg: number; footprint: [number, number] | null;
}
export interface World { name: string; entities: Map<string, Entity>; state: State; derived: string[] }

export interface Scene {
  home: string;
  user_pos: Vec2;     // 사용자 발 위치
  helper_pos: Vec2;   // 폰을 든 사람 위치
  items: { id: string; type: string; label: string; at?: Vec2; inside?: string; unknown?: boolean; filled?: boolean }[];
  power_on?: string[];
  open?: string[];
}

/** 사용자 손이 닿는 거리: 사용자 위치에서 면 가장자리까지(m). */
export const REACH_M = 1.5;
/** 자리에 앉아 있다고 보는 거리: 사용자 위치에서 앉는 가구 가장자리까지(m). */
export const SEAT_M = 0.5;

const DATA = new URL("../data/", import.meta.url);

/** 가구 바닥 사각형 기준 좌표. 트윈 관례: facing 방향이 앞(깊이 축), footprint = [폭, 깊이]. */
function local(e: Entity, p: Vec2): { w: number; d: number } {
  const t = (e.facing_deg * Math.PI) / 180;
  const dx = p[0] - e.position![0], dy = p[1] - e.position![1];
  return { d: dx * Math.cos(t) + dy * Math.sin(t), w: -dx * Math.sin(t) + dy * Math.cos(t) };
}

/** 점에서 가구 바닥 사각형까지 거리(안이면 0). */
export function distToEntity(e: Entity, p: Vec2): number {
  if (!e.position) return Infinity;
  if (!e.footprint) return Math.hypot(p[0] - e.position[0], p[1] - e.position[1]);
  const { w, d } = local(e, p);
  const [fw, fd] = e.footprint;
  return Math.hypot(Math.max(0, Math.abs(w) - fw / 2), Math.max(0, Math.abs(d) - fd / 2));
}

/** 두 자리 사이 직선 거리(가운데끼리, m). 이동 칸이 생기면 길찾기 거리로 바꾼다. */
export function distance(w: World, a: string, b: string): number {
  const pa = w.entities.get(a)?.position, pb = w.entities.get(b)?.position;
  return pa && pb ? Math.hypot(pa[0] - pb[0], pa[1] - pb[1]) : 0;
}

export function loadWorld(scene: Scene): World {
  const home = JSON.parse(readFileSync(new URL(`homes/${scene.home}.json`, DATA), "utf8")) as { items: Omit<Entity, "props">[] };
  const entities = new Map<string, Entity>();
  const facts = new Set<string>();
  const unknown = new Set<string>();
  const derived: string[] = [];
  for (const o of home.items) {
    const props = propsOf(o.type);
    entities.set(o.id, { ...o, props });
    if (props.includes("openable") && !scene.open?.includes(o.id)) facts.add(fact("closed", o.id));
  }
  const furniture = [...entities.values()];
  const nearest = (p: Vec2, need: Prop, max = Infinity, skip: Prop[] = []) =>
    furniture.filter((e) => e.props.includes(need) && !skip.some((s) => e.props.includes(s)))
      .map((e) => ({ e, d: distToEntity(e, p) })).filter((x) => x.d <= max).sort((a, b) => a.d - b.d);

  for (const d of scene.power_on ?? []) facts.add(fact("power_on", d));
  for (const it of scene.items) {
    entities.set(it.id, { id: it.id, type: it.type, props: propsOf(it.type), room: null, label: it.label, position: it.at ?? null, facing_deg: 0, footprint: null });
    let f: string;
    if (it.at) {
      // 물건 좌표가 바닥 크기 안에 드는 면 = 그 물건이 놓인 면(여럿이면 가장 작은 면)
      const under = nearest(it.at, "surface", 0).sort((a, b) => area(a.e) - area(b.e))[0];
      if (!under) throw new Error(`${it.id} 좌표 ${it.at} 아래에 면이 없음`);
      f = fact("on", it.id, under.e.id);
      derived.push(`${f}  ← ${it.id} 좌표가 ${under.e.id} 바닥 안`);
    } else f = fact("inside", it.id, it.inside!);
    facts.add(f);
    if (it.unknown) unknown.add(f);
    if (it.filled) facts.add(fact("filled", it.id));
  }
  const seat = nearest(scene.user_pos, "seat", SEAT_M)[0];
  if (!seat) throw new Error(`사용자 위치 ${scene.user_pos} 가까이 앉는 자리가 없음`);
  facts.add(fact("user_at", seat.e.id));
  derived.push(`user_at ${seat.e.id}  ← 사용자 위치에서 ${seat.d.toFixed(2)}m`);
  // 같은 방의 면만(벽 너머 가구는 거리가 가까워도 손이 닿지 않는다)
  for (const r of nearest(scene.user_pos, "surface", REACH_M, ["seat"]).filter((x) => x.e.room === seat.e.room)) {
    facts.add(fact("user_reach", r.e.id));
    derived.push(`user_reach ${r.e.id}  ← 사용자 위치에서 ${r.d.toFixed(2)}m (${REACH_M}m 안)`);
  }
  const at = nearest(scene.helper_pos, "place")[0]!;
  facts.add(fact("near", at.e.id));
  derived.push(`near ${at.e.id}  ← 폰 든 사람 위치에서 가장 가까운 자리(${at.d.toFixed(2)}m)`);
  facts.add("handempty");
  return { name: scene.home, entities, state: { facts, unknown }, derived };
}

const area = (e: Entity) => (e.footprint ? e.footprint[0] * e.footprint[1] : Infinity);

/** 계획 모델에 줄 집 설명: 물건마다 id·종류·속성·방·이름, 그리고 계획 쪽에서 아는 사실(모르는 사실은 따로). 좌표는 주지 않는다. */
export function describeWorld(w: World): string {
  const ents = [...w.entities.values()].filter((e) => e.props.length > 0);
  const lines = ents.map((e) => `- ${e.id} (${e.type}; ${e.props.join(",")}${e.room ? `; 방 ${e.room}` : ""}${e.label ? `; ${e.label}` : ""})`);
  const known = [...w.state.facts].filter((f) => !w.state.unknown.has(f) && !f.startsWith("closed ")).sort();
  const closed = [...w.state.facts].filter((f) => f.startsWith("closed ")).map((f) => f.split(" ")[1]);
  const unk = [...w.state.unknown];
  return [
    "물건:", ...lines,
    "", "아는 사실:", ...known.map((f) => `- ${f}`),
    `- closed: ${closed.join(", ")}`,
    "", "모르는 사실(카메라로 아직 못 봄, 마지막 기록으로 추정):", ...(unk.length ? unk.map((f) => `- ${f} ?`) : ["- 없음"]),
  ].join("\n");
}
