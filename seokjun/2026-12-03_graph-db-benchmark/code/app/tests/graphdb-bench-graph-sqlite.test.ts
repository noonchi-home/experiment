import { afterEach, describe, expect, it } from "vitest";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import type { Line } from "../scripts/graphdb-bench/records";
import { toGraph } from "../scripts/graphdb-bench/graph-shape";
import { graphSqliteStore } from "../scripts/graphdb-bench/stores/graph-sqlite";
import type { Store } from "../scripts/graphdb-bench/stores/store";
import { expectHandFixtures, expectSameAsOracle } from "./graphdb-bench-helpers";

let n = 0;
const opened: { store: Store; file: string }[] = [];
/** 시험마다 임시 폴더에 새 DB 파일. 시험이 끝나면 닫고 지운다. */
function tmpStore(): Store {
  const file = join(tmpdir(), `graphdb-bench-graph-sqlite-${process.pid}-${Date.now()}-${n++}.db`);
  const store = graphSqliteStore(file);
  opened.push({ store, file });
  return store;
}
afterEach(async () => {
  for (const { store, file } of opened.splice(0)) {
    await store.close();
    for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
  }
});

// 손으로 만든 짧은 기록: 유리컵 놓였다 치움, 리모컨은 놓인 채(열린 놓임), 마시기 한 번, 상자는 서랍 안에 있다가 나옴
const LINES: Line[] = [
  { id: 1, t: 1_000, kind: "scene", edge: "start", subject: "glass_1", relation: "placed_at", target: "sink" },
  { id: 2, t: 2_000, kind: "activity", edge: "start", activity: "drinking" },
  { id: 3, t: 2_500, kind: "container", edge: "start", inner: "box_a", outer: "desk_drawer" },
  { id: 4, t: 2_500, kind: "container", edge: "start", inner: "desk_drawer", outer: "room:bedroom" },
  { id: 5, t: 3_000, kind: "scene", edge: "start", subject: "remote_1", relation: "placed_at", target: "coffee_table" },
  { id: 6, t: 3_500, kind: "signal", name: "put glass in sink", object: "glass_1" },
  { id: 7, t: 4_000, kind: "activity", edge: "end", activity: "drinking" },
  { id: 8, t: 4_000, kind: "scene", edge: "end", subject: "glass_1", relation: "placed_at", target: "sink" },
  { id: 9, t: 5_000, kind: "container", edge: "end", inner: "box_a", outer: "desk_drawer" },
];

describe("graphdb-bench toGraph: 기록 줄 → 점과 선", () => {
  const g = toGraph(LINES, CATALOG);
  const edges = (type: string) => g.edges.filter((e) => e.type === type);

  it("pairs placed_at start/end into PLACED and leaves an unended one open (to: null)", () => {
    expect(edges("PLACED").map(({ src, dst, from, to }) => ({ src, dst, from, to }))).toEqual([
      { src: "glass_1", dst: "sink", from: 1_000, to: 4_000 },
      { src: "remote_1", dst: "coffee_table", from: 3_000, to: null },
    ]);
  });

  it("pairs container lines into INSIDE (container) and IN_ROOM (room)", () => {
    expect(edges("INSIDE").map(({ src, dst, from, to }) => ({ src, dst, from, to }))).toEqual([{ src: "box_a", dst: "desk_drawer", from: 2_500, to: 5_000 }]);
    expect(edges("IN_ROOM").map(({ src, dst, from, to }) => ({ src, dst, from, to }))).toEqual([{ src: "desk_drawer", dst: "room:bedroom", from: 2_500, to: null }]);
  });

  it("pairs one activity's start and end lines into one Run", () => {
    const runs = g.nodes.filter((x) => x.type === "Run");
    expect(runs).toHaveLength(1);
    expect(runs[0].props).toMatchObject({ activity: "drinking", start: 2_000, end: 4_000 });
    expect(edges("RUN_START").map((e) => [e.src, e.dst])).toEqual([[runs[0].id, "rec:2"]]);
    expect(edges("RUN_END").map((e) => [e.src, e.dst])).toEqual([[runs[0].id, "rec:7"]]);
  });

  it("chains every line as a Record with NEXT edges (lines - 1)", () => {
    expect(g.nodes.filter((x) => x.type === "Record")).toHaveLength(LINES.length);
    expect(edges("NEXT")).toHaveLength(LINES.length - 1);
    expect(edges("ABOUT").filter((e) => e.src === "rec:6").map((e) => e.dst)).toEqual(["glass_1"]);
  });

  it("every edge joins two existing nodes", () => {
    const ids = new Set(g.nodes.map((x) => x.id));
    expect(ids.size).toBe(g.nodes.length);
    expect(g.edges.filter((e) => !ids.has(e.src) || !ids.has(e.dst))).toEqual([]);
  });
});

// 손으로 만든 밤 두 번과 로봇·울림: 판본 1은 도움 화살표를 갖고, 판본 2가 그것을 빼고(근거 줄 3) 다른 화살표를 갖는다
const KEEP = "drinking ongoing|left seat|drinking done|";
const HELP = "drinking ongoing|Timeout|drinking done|clear cup";
const NIGHT_LINES: Line[] = [
  { id: 1, t: 1_000, kind: "activity", edge: "start", activity: "drinking" },
  { id: 2, t: 2_000, kind: "signal", name: "left seat" },
  { id: 3, t: 3_000, kind: "activity", edge: "end", activity: "drinking" },
  { id: 4, t: 10_000, kind: "night", version: 1, day: "d1", dropped: [], arrows: [
    { key: HELP, from: "drinking ongoing", signal: "Timeout", to: "drinking done", action: "clear cup", timerSec: 300, evidence: [1, 3] },
  ] },
  { id: 5, t: 11_000, kind: "fire", signal: "Timeout", arrow: HELP, version: 1, cause: 2 },
  { id: 6, t: 11_000, kind: "robot", action: "clear cup", arrow: HELP, object: "glass_1" },
  { id: 7, t: 20_000, kind: "night", version: 2, day: "d2", arrows: [
    { key: KEEP, from: "drinking ongoing", signal: "left seat", to: "drinking done", evidence: [2] },
  ], dropped: [{ key: HELP, evidence: [3] }] },
];

describe("graphdb-bench toGraph: 밤 판본, 로봇 행동, 울림", () => {
  const g = toGraph(NIGHT_LINES, CATALOG);
  const edges = (type: string) => g.edges.filter((e) => e.type === type).map((e) => [e.src, e.dst]);
  const node = (id: string) => g.nodes.find((x) => x.id === id);

  it("turns a night line into Version, HAS → Arrow, DROPPED → Drop, EVIDENCE → Record and NEXT_NIGHT", () => {
    expect(node("ver:1")).toMatchObject({ type: "Version", props: { version: 1, t: 10_000, line: 4, day: "d1" } });
    expect(node(`arr:1:${HELP}`)).toMatchObject({ type: "Arrow", props: { version: 1, key: HELP, from: "drinking ongoing", to: "drinking done", action: "clear cup", timerSec: 300 } });
    expect(node(`arr:2:${KEEP}`)?.props).toMatchObject({ action: null, timerSec: null });
    expect(node(`drop:2:${HELP}`)).toMatchObject({ type: "Drop", props: { version: 2, key: HELP } });
    expect(edges("HAS")).toEqual([["ver:1", `arr:1:${HELP}`], ["ver:2", `arr:2:${KEEP}`]]);
    expect(edges("DROPPED")).toEqual([["ver:2", `drop:2:${HELP}`]]);
    expect(edges("EVIDENCE")).toEqual([[`arr:1:${HELP}`, "rec:1"], [`arr:1:${HELP}`, "rec:3"], [`arr:2:${KEEP}`, "rec:2"], [`drop:2:${HELP}`, "rec:3"]]);
    expect(edges("NEXT_NIGHT")).toEqual([["ver:1", "ver:2"]]);
  });

  it("turns robot and fire lines into Robot (TOOK, ACTS_ON) and Fire (FIRED, CAUSE)", () => {
    expect(node("robot:6")).toMatchObject({ type: "Robot", props: { line: 6, t: 11_000, action: "clear cup", arrow: HELP, object: "glass_1" } });
    expect(node("fire:5")).toMatchObject({ type: "Fire", props: { line: 5, t: 11_000, signal: "Timeout", arrow: HELP, version: 1, cause: 2 } });
    expect(edges("TOOK")).toEqual([["robot:6", `arr:1:${HELP}`]]);
    expect(edges("ACTS_ON")).toEqual([["robot:6", "glass_1"]]);
    expect(edges("FIRED")).toEqual([["fire:5", `arr:1:${HELP}`]]);
    expect(edges("CAUSE")).toEqual([["fire:5", "rec:2"]]);
  });

  it("throws instead of skipping a missing evidence line, cause line, fired arrow or taken arrow", () => {
    const night = NIGHT_LINES[3] as Extract<Line, { kind: "night" }>;
    const swap = (i: number, l: Line) => NIGHT_LINES.map((x, j) => (j === i ? l : x));
    expect(() => toGraph(swap(3, { ...night, arrows: [{ ...night.arrows[0], evidence: [99] }] }), CATALOG)).toThrow(/99/);
    expect(() => toGraph(swap(6, { ...(NIGHT_LINES[6] as Extract<Line, { kind: "night" }>), dropped: [{ key: HELP, evidence: [98] }] }), CATALOG)).toThrow(/98/);
    expect(() => toGraph(swap(4, { id: 5, t: 11_000, kind: "fire", signal: "Timeout", arrow: HELP, version: 1, cause: 97 }), CATALOG)).toThrow(/97/);
    expect(() => toGraph(swap(4, { id: 5, t: 11_000, kind: "fire", signal: "Timeout", arrow: KEEP, version: 1, cause: 2 }), CATALOG)).toThrow(/화살표/);
    expect(() => toGraph(swap(5, { id: 6, t: 11_000, kind: "robot", action: "clear cup", arrow: KEEP, object: "glass_1" }), CATALOG)).toThrow(/화살표/);
    // 첫 밤 전의 로봇 줄은 탈 화살표가 없다
    expect(() => toGraph([{ id: 1, t: 1, kind: "robot", action: "clear cup", arrow: HELP }], CATALOG)).toThrow(/화살표/);
  });
});

describe("graphdb-bench 저장소 나: SQLite 점 표 + 선 표", () => {
  it("answers like the oracle on hand-made edge cases", async () => {
    await expectHandFixtures(tmpStore());
  });

  it("graph-sqlite store answers like the oracle (seed 2, 45 days)", async () => {
    await expectSameAsOracle(tmpStore(), 2, 45);
  }, 300_000);
});
