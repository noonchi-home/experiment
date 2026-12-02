import { afterEach, describe, expect, it } from "vitest";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import type { Line } from "../scripts/graphdb-bench/records";
import { toGraph } from "../scripts/graphdb-bench/graph-shape";
import { oracle } from "../scripts/graphdb-bench/oracle";
import type { Params, QName } from "../scripts/graphdb-bench/questions";
import { graphSqliteStore } from "../scripts/graphdb-bench/stores/graph-sqlite";
import { ask, type Store } from "../scripts/graphdb-bench/stores/store";
import { expectSameAsOracle } from "./graphdb-bench-helpers";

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

describe("graphdb-bench 저장소 나: SQLite 점 표 + 선 표", () => {
  it("answers like the oracle on hand-made edge cases", async () => {
    // 시드 기록에 드문 경우: 같은 밀리초의 「시작 줄이 끝 줄보다 앞」(C는 세지 않는다), 장면이 아닌 신호 줄은 「보인 때」가 아니다(H),
    // 질문 시각 뒤에 끝나는 놓임은 질문 시각에 아직 열려 있다
    const lines: Line[] = [
      { id: 1, t: 1_000, kind: "scene", edge: "start", subject: "glass_1", relation: "placed_at", target: "sink" },
      { id: 2, t: 2_000, kind: "scene", edge: "start", subject: "mug_1", relation: "placed_at", target: "sink" },
      { id: 3, t: 5_000, kind: "scene", edge: "end", subject: "glass_1", relation: "placed_at", target: "sink" },
      { id: 4, t: 100_000, kind: "signal", name: "put glass in sink", object: "glass_1" },
      { id: 5, t: 250_000, kind: "activity", edge: "start", activity: "cooking" },
      { id: 6, t: 300_000, kind: "activity", edge: "start", activity: "eating" },
      { id: 7, t: 300_000, kind: "activity", edge: "end", activity: "cooking" },
      { id: 8, t: 400_000, kind: "scene", edge: "end", subject: "mug_1", relation: "placed_at", target: "sink" },
    ];
    const s = tmpStore();
    await s.load(lines, CATALOG);
    const o = oracle(lines, CATALOG);
    const cases: [QName, Params[QName]][] = [
      ["H", { object: "glass_1", t: 150_000, unseenMin: 1 }], ["H", { object: "mug_1", t: 150_000, unseenMin: 1 }],
      ["A", { object: "mug_1", t: 350_000 }], ["B", { object: "mug_1", t: 350_000 }],
      ["C", { from: "cooking", to: "eating", withinSec: 60, t: 350_000 }],
    ];
    for (const [q, p] of cases) expect((await ask(s, q, p as never)).answer, `${q} ${JSON.stringify(p)}`).toEqual(o.ask(q, p as never));
    expect(o.ask("H", { object: "glass_1", t: 150_000, unseenMin: 1 })).toEqual([{ object: "mug_1", overlapSec: 3, container: "sink" }]);
  });

  it("graph-sqlite store answers like the oracle (seed 2, 45 days)", async () => {
    await expectSameAsOracle(tmpStore(), 2, 45);
  }, 300_000);
});
