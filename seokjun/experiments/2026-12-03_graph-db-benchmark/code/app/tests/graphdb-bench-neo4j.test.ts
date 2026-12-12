import { afterAll, describe, expect, it } from "vitest";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import type { Line } from "../scripts/graphdb-bench/records";
import { neo4jStore } from "../scripts/graphdb-bench/stores/neo4j";
import { ask } from "../scripts/graphdb-bench/stores/store";
import { QueryTimeout } from "../scripts/graphdb-bench/stores/sqlite-worker";
import { expectHandFixtures, expectSameAsOracle } from "./graphdb-bench-helpers";

// Neo4j가 떠 있을 때만 돈다: GRAPHDB_BENCH_NEO4J=bolt://127.0.0.1:7687
const URL = process.env.GRAPHDB_BENCH_NEO4J;
const CONTAINER = "noonchi-neo4j-bench";

describe.skipIf(!URL)("graphdb-bench 저장소 다: Neo4j", () => {
  const store = neo4jStore(URL ?? "", CONTAINER);
  afterAll(async () => { await store.close(); });

  it("large ms round-trip", async () => {
    const t = 1_780_000_000_000;
    const lines: Line[] = [{ id: 1, t, kind: "scene", edge: "start", subject: "glass_1", relation: "placed_at", target: "sink" }];
    await store.load(lines, CATALOG);
    // 넣은 값은 Neo4j 정수로 들어가고, 읽으면 같은 number다
    const { rows } = await store.runRaw("MATCH (r:Record {line: 1}) RETURN r.t AS t, valueType(r.t) AS type", {}, Infinity);
    expect(rows).toEqual([{ t, type: "INTEGER NOT NULL" }]);
    const edge = await store.runRaw("MATCH (:Object {id: 'glass_1'})-[p:PLACED]->() RETURN p.from AS from, p.to AS to", {}, Infinity);
    expect(edge.rows).toEqual([{ from: t, to: null }]);
    // 매개변수로 넘긴 큰 밀리초도 정수 그대로 계산된다
    expect((await store.runRaw("RETURN $t + 1 AS n, valueType($t) AS type", { t }, Infinity)).rows).toEqual([{ n: t + 1, type: "INTEGER NOT NULL" }]);
    expect((await ask(store, "A", { object: "glass_1", t })).answer).toEqual({ container: "sink" });
    // 묶음 값·점 안의 Neo4j 정수도 number로 바뀐다(AI가 짠 질문은 묶음이나 점을 낼 수 있다)
    const nested = await store.runRaw("MATCH (r:Record {line: 1}) RETURN {a: 1, b: [2, {c: r.t}]} AS m, r", {}, Infinity);
    expect(nested.rows).toEqual([{ m: { a: 1, b: [2, { c: t }] }, r: expect.objectContaining({ id: "rec:1", line: 1, t, kind: "scene" }) }]);
    // 안전한 범위 밖의 정수는 던진다
    await expect(store.runRaw("RETURN 9007199254740993 AS n", {}, Infinity)).rejects.toThrow(/정수/);
  }, 60_000);

  it("answers like the oracle on hand-made edge cases", async () => {
    await expectHandFixtures(store);
  }, 60_000);

  it("neo4j store answers like the oracle (seed 2, 45 days)", async () => {
    await expectSameAsOracle(store, 2, 45);
  }, 600_000);

  it("runRaw stops a runaway query at timeoutMs", async () => {
    // 시간 제한이 있어도 보통 질문은 답한다
    expect((await store.runRaw("RETURN $t + 1 AS n", { t: 41, object: "안 쓰는 값" }, 10_000)).rows).toEqual([{ n: 42 }]);
    const t0 = performance.now();
    await expect(store.runRaw("UNWIND range(1, 2000000000) AS x WITH x WHERE x % 7 = 100 RETURN count(*) AS n", {}, 500))
      .rejects.toBeInstanceOf(QueryTimeout);
    expect(performance.now() - t0).toBeLessThan(5_000);
  }, 30_000);

  it("timed runRaw is read-only: a write query is rejected and changes nothing", async () => {
    const count = async () => (await store.runRaw("MATCH (n) RETURN count(n) AS n", {}, Infinity)).rows[0].n;
    const before = await count();
    await expect(store.runRaw("CREATE (:Tmp)", {}, 10_000)).rejects.toThrow();
    await expect(store.runRaw("MATCH (n:Record) DETACH DELETE n", {}, 10_000)).rejects.toThrow();
    expect(await count()).toBe(before);
  }, 30_000);

  it("reopen restarts the container and answers again; size reads the database store files", async () => {
    const lines: Line[] = [{ id: 1, t: 1_000, kind: "scene", edge: "start", subject: "mug_1", relation: "placed_at", target: "sink" }];
    await store.load(lines, CATALOG);
    await store.reopen();
    expect((await ask(store, "A", { object: "mug_1", t: 1_000 })).answer).toEqual({ container: "sink" });
    expect((await store.size()).diskBytes).toBeGreaterThan(0);
  }, 180_000);
});
