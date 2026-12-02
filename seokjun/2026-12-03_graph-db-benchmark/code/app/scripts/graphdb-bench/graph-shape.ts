/**
 * 그래프 모양 변환: 원래 기록 줄과 고정 목록 → 점과 선(설계 3절). 저장소 나(SQLite 점·선 표)와 다(Neo4j)가 이 결과만 넣는다.
 * 시작·끝 줄을 짝지어 놓임(PLACED)·칸 관계(INSIDE, IN_ROOM) 구간과 활동 실행(Run)을 만드는 것까지가 그래프 모양이다.
 * 원래 기록에서 계산한 요약(같이 있던 시간, 헛울림 수 등)은 만들지 않는다.
 *
 * 규칙:
 * - 기록 줄 하나 = Record 점 하나(id `rec:<줄 번호>`). props.line이 줄 번호다(같은 밀리초 줄의 순서는 이것으로 정한다).
 * - 선의 from = 그 선이 생긴 시각, to = 끝난 시각(구간 선만. 끝 줄이 없으면 null). props.line = 그 선을 만든 줄 번호,
 *   구간 선은 props.endLine = 끝 줄 번호.
 * - 짝짓기는 정답 계산기와 같다: 같은 짝(물건·칸, 안 칸·바깥 칸, 활동)의 시작 줄 뒤 첫 끝 줄이 그 구간의 끝이다.
 * - 근거(EVIDENCE)·원인(CAUSE)이 가리키는 기록 줄, 울림(FIRED)·탄(TOOK) 화살표가 없으면 선을 빼지 않고 멈춘다(던진다).
 */
import type { Catalog } from "./catalog";
import { PLACED, ROOM_PREFIX, type Line, type Ms } from "./records";

export type NodeType = "Record" | "Person" | "Object" | "Container" | "Room" | "Run" | "Version" | "Arrow" | "Drop" | "Robot" | "Fire" | "Action";
export type EdgeType = "NEXT" | "ABOUT" | "PLACED" | "INSIDE" | "IN_ROOM" | "RUN_START" | "RUN_END" | "NEXT_NIGHT" | "HAS" | "EVIDENCE" | "DROPPED" | "FIRED" | "CAUSE" | "TOOK" | "ACTS_ON";
export type Props = Record<string, string | number | null>;
export interface GNode { id: string; type: NodeType; props: Props }
export interface GEdge { src: string; dst: string; type: EdgeType; from: Ms | null; to: Ms | null; props: Props }

/** 사람 점의 id(장면 줄의 subject "person"과 같다) */
export const PERSON = "person";
export const recId = (line: number): string => `rec:${line}`;
export const arrowId = (version: number, key: string): string => `arr:${version}:${key}`;
export const dropId = (version: number, key: string): string => `drop:${version}:${key}`;

export function toGraph(lines: Line[], catalog: Catalog): { nodes: GNode[]; edges: GEdge[] } {
  const nodes: GNode[] = [], edges: GEdge[] = [];
  const known = new Set<string>();
  const node = (id: string, type: NodeType, props: Props): GNode => {
    if (known.has(id)) throw new Error(`점 id가 겹친다: ${id}`);
    known.add(id);
    const n: GNode = { id, type, props };
    nodes.push(n);
    return n;
  };
  /** 선을 더한다. 구간 선의 끝(to)은 끝 줄이 나올 때 close가 채운다 */
  const edge = (src: string, dst: string, type: EdgeType, from: Ms, props: Props): GEdge => {
    const e: GEdge = { src, dst, type, from, to: null, props };
    edges.push(e);
    return e;
  };

  // ── 고정 목록: 사람, 물건, 칸, 방, 로봇 행동(마무리 신호 대응표) ──
  node(PERSON, "Person", { name: PERSON });
  for (const o of catalog.objects) node(o.id, "Object", { name: o.id, kind: o.kind });
  for (const c of catalog.containers) node(c.id, "Container", { name: c.id, kind: c.kind });
  for (const r of catalog.rooms) node(`${ROOM_PREFIX}${r}`, "Room", { name: r });
  for (const f of catalog.finishing) node(`action:${f.action}`, "Action", { name: f.action, activity: f.activity, finishSignal: f.signal });

  const objects = new Set(catalog.objects.map((o) => o.id));
  const all = [...lines].sort((a, b) => a.id - b.id);
  const lineIds = new Set(all.map((l) => l.id));
  /** 근거·원인으로 가리킨 줄 번호. 기록에 없으면 조용히 빼지 않고 멈춘다 */
  const need = (target: number, from: number): number => {
    if (!lineIds.has(target)) throw new Error(`줄 ${from}: 가리킨 기록 줄 ${target}이 없다`);
    return target;
  };
  /** 열린 구간 선: 짝 key → 선 */
  const openPlaced = new Map<string, GEdge>(), openInside = new Map<string, GEdge>();
  const openRun = new Map<string, GNode>();
  let version: number | null = null; // 지금 쓰는 판본(마지막 밤 줄)
  const arrowsOf = new Map<number, Set<string>>();

  for (let i = 0; i < all.length; i++) {
    const l = all[i];
    const rec = recId(l.id);
    // 기록 점: 줄의 값 그대로(밤 줄의 화살표·뺀 화살표 목록은 Arrow·Drop 점으로 간다)
    const { id: line, ...rest } = l;
    const props: Props = { line };
    for (const [k, v] of Object.entries(rest)) if (typeof v === "string" || typeof v === "number") props[k] = v;
    node(rec, "Record", props);
    if (i > 0) edge(recId(all[i - 1].id), rec, "NEXT", all[i - 1].t, { line: all[i - 1].id });

    switch (l.kind) {
      case "scene": {
        // 대상(ABOUT)은 물건 또는 사람만 잇는다(설계 3절). 칸·방은 놓임·칸 관계 선이 잇고, 로봇 몸(「robot holding」)은 점이 없다
        for (const x of new Set([l.subject, l.target])) if (x === PERSON || objects.has(x)) edge(rec, x, "ABOUT", l.t, { line: l.id });
        if (l.relation !== PLACED) break;
        const k = `${l.subject}|${l.target}`;
        if (l.edge === "start") openPlaced.set(k, edge(l.subject, l.target, "PLACED", l.t, { line: l.id, endLine: null }));
        else close(openPlaced, k, l);
        break;
      }
      case "container": {
        const k = `${l.inner}|${l.outer}`;
        const type: EdgeType = l.outer.startsWith(ROOM_PREFIX) ? "IN_ROOM" : "INSIDE";
        if (l.edge === "start") openInside.set(k, edge(l.inner, l.outer, type, l.t, { line: l.id, endLine: null }));
        else close(openInside, k, l);
        break;
      }
      case "activity": {
        if (l.edge === "start") {
          const run = node(`run:${l.id}`, "Run", { activity: l.activity, start: l.t, end: null, startLine: l.id, endLine: null });
          openRun.set(l.activity, run);
          edge(run.id, rec, "RUN_START", l.t, { line: l.id });
        } else {
          const run = openRun.get(l.activity);
          if (!run) break; // 시작 줄 없는 끝 줄은 실행이 아니다(정답 계산기와 같다)
          run.props.end = l.t;
          run.props.endLine = l.id;
          openRun.delete(l.activity);
          edge(run.id, rec, "RUN_END", l.t, { line: l.id });
        }
        break;
      }
      case "signal":
        if (l.object) edge(rec, l.object, "ABOUT", l.t, { line: l.id });
        break;
      case "robot": {
        const id = `robot:${l.id}`;
        node(id, "Robot", { line: l.id, t: l.t, action: l.action, arrow: l.arrow, object: l.object ?? null });
        // 탄 화살표: 그때 쓰던 판본(이 줄 앞의 마지막 밤 줄)의 화살표. 없으면 조용히 빼지 않고 멈춘다
        if (version === null || !arrowsOf.get(version)?.has(l.arrow)) throw new Error(`줄 ${l.id}: 로봇이 탄 화살표가 판본 ${version}에 없다: ${l.arrow}`);
        edge(id, arrowId(version, l.arrow), "TOOK", l.t, { line: l.id });
        if (l.object) edge(id, l.object, "ACTS_ON", l.t, { line: l.id });
        break;
      }
      case "fire": {
        const id = `fire:${l.id}`;
        node(id, "Fire", { line: l.id, t: l.t, signal: l.signal, arrow: l.arrow, version: l.version, cause: l.cause });
        if (!arrowsOf.get(l.version)?.has(l.arrow)) throw new Error(`줄 ${l.id}: 울린 화살표가 판본 ${l.version}에 없다: ${l.arrow}`);
        edge(id, arrowId(l.version, l.arrow), "FIRED", l.t, { line: l.id });
        edge(id, recId(need(l.cause, l.id)), "CAUSE", l.t, { line: l.id });
        break;
      }
      case "night": {
        const v = `ver:${l.version}`;
        node(v, "Version", { line: l.id, t: l.t, version: l.version, day: l.day });
        if (version !== null) edge(`ver:${version}`, v, "NEXT_NIGHT", l.t, { line: l.id });
        const keys = new Set<string>();
        for (const a of l.arrows) {
          const id = arrowId(l.version, a.key);
          node(id, "Arrow", { version: l.version, key: a.key, from: a.from, signal: a.signal, to: a.to, action: a.action ?? null, timerSec: a.timerSec ?? null });
          edge(v, id, "HAS", l.t, { line: l.id });
          for (const ev of a.evidence) edge(id, recId(need(ev, l.id)), "EVIDENCE", l.t, { line: l.id });
          keys.add(a.key);
        }
        for (const d of l.dropped) {
          const id = dropId(l.version, d.key);
          node(id, "Drop", { version: l.version, key: d.key });
          edge(v, id, "DROPPED", l.t, { line: l.id });
          for (const ev of d.evidence) edge(id, recId(need(ev, l.id)), "EVIDENCE", l.t, { line: l.id });
        }
        arrowsOf.set(l.version, keys);
        version = l.version;
        break;
      }
    }
  }
  // 고정 목록에 없는 이름을 가리키는 선이 있으면 Neo4j에서 선이 조용히 빠진다: 여기서 멈춘다
  const loose = edges.find((e) => !known.has(e.src) || !known.has(e.dst));
  if (loose) throw new Error(`없는 점을 잇는 선: ${loose.type} ${loose.src} → ${loose.dst}`);
  return { nodes, edges };
}

/** 열린 구간 선을 끝 줄로 닫는다. 짝 없는 끝 줄은 버린다(정답 계산기와 같다) */
function close(open: Map<string, GEdge>, k: string, l: Line): void {
  const e = open.get(k);
  if (!e) return;
  e.to = l.t;
  e.props.endLine = l.id;
  open.delete(k);
}
