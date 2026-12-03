import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import { COLUMNS, type QName } from "../scripts/graphdb-bench/questions";
import { pickParams } from "../scripts/graphdb-bench/params";
import { simulateYear } from "../scripts/graphdb-bench/life/year";
import { graphSqliteStore } from "../scripts/graphdb-bench/stores/graph-sqlite";
import { GRAPH_SQLITE_QUERIES } from "../scripts/graphdb-bench/stores/graph-sqlite-queries";
import { EVENTS_QUERIES } from "../scripts/graphdb-bench/stores/events-queries";
import { NEO4J_QUERIES } from "../scripts/graphdb-bench/stores/neo4j-queries";
import type { Store, StoreName } from "../scripts/graphdb-bench/stores/store";
import { MAX_ROWS, neo4jStore } from "../scripts/graphdb-bench/stores/neo4j";
import { runWithTimeout } from "../scripts/graphdb-bench/stores/sqlite-worker";
import { buildPrompt, estimateCost, extractQuery, runAiTest, type ChatClient } from "../scripts/graphdb-bench/ai/ai-test";
import { writeReport, type AiResult, type Meta } from "../scripts/graphdb-bench/report";

const QS: QName[] = ["A", "B", "C", "D", "E", "F", "G", "H"];
const STORES: StoreName[] = ["events", "graph-sqlite", "neo4j"];
const LANG: Record<StoreName, string> = { events: "SQLite SQL", "graph-sqlite": "SQLite SQL", neo4j: "Neo4j Cypher" };

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe("graphdb-bench AI 질문 짜기 시험", () => {
  it("extractQuery takes the first fenced block", () => {
    expect(extractQuery("설명\n```sql\nSELECT 1 AS n\n```\n다른 것\n```sql\nSELECT 2\n```")).toBe("SELECT 1 AS n");
    expect(extractQuery("```\nMATCH (n) RETURN n\n```")).toBe("MATCH (n) RETURN n");
    expect(extractQuery("```cypher\r\nRETURN 1 AS n\r\n```")).toBe("RETURN 1 AS n");
    expect(extractQuery("코드 블록 없이 SELECT 1")).toBeNull();
    expect(extractQuery("```sql\n   \n```")).toBeNull();
  });

  it("prompt has no per-question hints and lists COLUMNS", () => {
    const { lines } = simulateYear(2, 20);
    const p = Object.fromEntries(QS.map((q) => [q, pickParams(q, lines, CATALOG, 2, 1)[0]])) as Record<QName, never>;
    // 사람이 쓴 질문 글의 줄(짧은 줄 빼고)이 프롬프트에 섞이면 안 된다
    const handLines = [EVENTS_QUERIES, GRAPH_SQLITE_QUERIES, NEO4J_QUERIES]
      .flatMap((qs) => Object.values(qs).flatMap((t) => t.split("\n").map((l) => l.trim()).filter((l) => l.length > 20 && !l.startsWith("--") && !l.startsWith("//"))));
    for (const s of STORES) {
      const systems = new Set<string>();
      for (const q of QS) {
        const m = buildPrompt(s, q, p[q]);
        expect(m.map((x) => x.role)).toEqual(["system", "user"]);
        const all = m.map((x) => x.content).join("\n");
        // 답 열 이름이 모두 있다
        for (const c of COLUMNS[q]) expect(all, `${s} ${q} ${c}`).toContain(c);
        // 넣는 값이 들어 있다
        for (const v of Object.values(p[q] as Record<string, unknown>)) expect(all).toContain(String(v));
        // 예시 질문 글·풀이가 없다
        expect(all).not.toMatch(/\bSELECT\b|\bMATCH\s*\(|\bRETURN\b|WITH RECURSIVE|json_extract|json_each/);
        for (const l of handLines) expect(all, `${s} ${q}: ${l}`).not.toContain(l);
        // 내 컴퓨터 경로·회사 이름이 없다
        expect(all).not.toMatch(/[A-Za-z]:[\\/]|Users[\\/]|noonchi|anthropic|openai/i);
        systems.add(m[0].content);
      }
      // 구조 설명(system)은 질문마다 같다: 질문별 풀이가 들어갈 자리가 없다
      expect(systems.size, s).toBe(1);
    }
    // 질문 문장(user)은 질문 글 문법 이름만 빼면 세 저장소가 같다
    for (const q of QS) {
      const users = STORES.map((s) => buildPrompt(s, q, p[q])[1].content.split(LANG[s]).join("<문법>"));
      expect(new Set(users).size, q).toBe(1);
    }
  });

  it("scores ok / wrong / error / timeout / no-query", async () => {
    const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-ai-"));
    dirs.push(dir);
    await expectFiveScores(graphSqliteStore(join(dir, "graph-sqlite.db")), dir, SQL_FAKES);
    // ai-test의 --out이 run.ts 실행 폴더면 보고서의 AI 줄에 ai.json의 맞힌 수가 나온다
    const meta: Meta = {
      seed: 2, lineCount: 1, genDays: 20, periods: [{ months: 0, days: 20, lines: 1 }], stores: ["graph-sqlite"], count: 20, warmup: 1, n: 1,
      machine: { cores: 1, mhz: 1, memGiB: 1, os: "os", node: "v22" }, neo4jMemory: null, neo4jPageCacheBytes: null, neo4jFresh: false, cond: "idle", qs: ["A", "B", "C", "D", "E", "F", "G", "H"], sets: [],
    };
    writeFileSync(join(dir, "run-meta.json"), JSON.stringify(meta));
    for (const f of ["same-answer.json", "resources.json", "code-length.json"]) writeFileSync(join(dir, f), "[]");
    writeReport(dir);
    expect(readFileSync(join(dir, "report.md"), "utf8")).toContain("| AI가 질문을 짜서 맞힌 비율 (%) | — | 16.7 (8/48) | — |");
  }, 60_000);

  it("refuses to start when ai.jsonl already exists", async () => {
    const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-ai-"));
    dirs.push(dir);
    writeFileSync(join(dir, "ai.jsonl"), "paid\n");
    let calls = 0;
    const client: ChatClient = { async complete() { calls++; return { text: "", usage: { prompt: 0, completion: 0 } }; } };
    const store = graphSqliteStore(join(dir, "graph-sqlite.db"));
    await expect(runAiTest({ stores: [store], client, lines: simulateYear(2, 3).lines, catalog: CATALOG, seed: 2, out: dir }))
      .rejects.toThrow(/ai\.jsonl/);
    await store.close();
    expect(calls).toBe(0);
    expect(readFileSync(join(dir, "ai.jsonl"), "utf8")).toBe("paid\n");
  });

  it("rejects (not crashes) when the SQLite child prints too much", async () => {
    const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-ai-"));
    dirs.push(dir);
    const file = join(dir, "x.db");
    const db = new DatabaseSync(file);
    db.close();
    const dump = "WITH RECURSIVE r(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM r LIMIT 10000) SELECT x FROM r";
    await expect(runWithTimeout(file, dump, {}, 10_000, 1_000)).rejects.toThrow(/글자를 넘어/);
    expect(await runWithTimeout(file, "SELECT 1 AS n", {}, 10_000, 1_000)).toEqual([{ n: 1 }]);
  }, 30_000);

  it("estimateCost multiplies tokens by price per million", () => {
    expect(estimateCost(2_000_000, 500_000, { input: 0.75, output: 4.5 })).toBeCloseTo(1.5 + 2.25, 10);
    expect(estimateCost(0, 0, { input: 1, output: 1 })).toBe(0);
  });
});

/**
 * 가짜 AI 답: 첫째는 그 저장소의 사람이 쓴 질문 글(맞음), A는 답 다름·실행 오류·시간 넘김·블록 없음·첫 행은 맞고 행이 2개,
 * B는 열이 빈 답(답 바꾸기에서 오류), G는 맞는 행 뒤에 hops가 다른 행(모양이 틀림)
 */
interface Fakes { fence: string; own: Record<QName, string>; wrongA: string; errorA: string; timeoutA: string; nullB: string; twoRowA: string; mixedG: string }
const SQL_FAKES: Fakes = {
  fence: "sql", own: GRAPH_SQLITE_QUERIES,
  wrongA: "SELECT 'nowhere' AS container",
  errorA: "SELECT container FROM no_such_table",
  timeoutA: "WITH RECURSIVE r(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM r) SELECT max(x) AS container FROM r",
  nullB: "SELECT 1 AS depth, NULL AS container, NULL AS room",
  twoRowA: `SELECT * FROM (${GRAPH_SQLITE_QUERIES.A}) UNION ALL SELECT 'nowhere'`,
  mixedG: `SELECT drop_version, hops, evidence FROM (${GRAPH_SQLITE_QUERIES.G}) UNION ALL SELECT drop_version, hops + 1, evidence FROM (${GRAPH_SQLITE_QUERIES.G})`,
};
const CYPHER_FAKES: Fakes = {
  fence: "cypher", own: NEO4J_QUERIES,
  wrongA: "RETURN 'nowhere' AS container",
  errorA: "RETURN container FROM nowhere",
  timeoutA: "UNWIND range(1, 2000000000) AS x WITH x WHERE x < 0 RETURN count(x) AS container",
  nullB: "RETURN 1 AS depth, null AS container, null AS room",
  twoRowA: `CALL () {${NEO4J_QUERIES.A}} RETURN container UNION ALL RETURN 'nowhere' AS container`,
  mixedG: `CALL () {${NEO4J_QUERIES.G}} RETURN drop_version, hops, evidence UNION ALL CALL () {${NEO4J_QUERIES.G}} RETURN drop_version, hops + 1 AS hops, evidence`,
};

/** 시드 2, 20일 기록으로 질문 8개 × 6번을 가짜 AI로 돌리고 채점을 본다. 저장소는 끝에 닫는다 */
async function expectFiveScores(store: Store, dir: string, f: Fakes): Promise<void> {
  const { lines } = simulateYear(2, 20);
  const block = (t: string) => ({ text: "```" + f.fence + "\n" + t.trim() + "\n```", usage: { prompt: 100, completion: 20 } });
  let i = 0;
  // 부르는 순서: 저장소 → 질문 → 번째
  const client: ChatClient = {
    async complete() {
      const q = QS[Math.floor(i / 6)], k = i % 6;
      i++;
      if (k === 0) return block(f.own[q]);
      if (q === "A" && k === 1) return block(f.wrongA);
      if (q === "A" && k === 2) return block(f.errorA);
      if (q === "A" && k === 3) return block(f.timeoutA);
      if (q === "A" && k === 5) return block(f.twoRowA);
      if (q === "B" && k === 1) return block(f.nullB);
      if (q === "G" && k === 1) return block(f.mixedG);
      return { text: "모르겠습니다.", usage: { prompt: 100, completion: 5 }, finishReason: "length" };
    },
  };
  try {
    await runAiTest({ stores: [store], client, lines, catalog: CATALOG, tries: 6, seed: 2, out: dir, timeoutMs: 1_500 });
  } finally {
    await store.close();
  }
  const rows = readFileSync(join(dir, "ai.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  expect(rows).toHaveLength(48);
  const rowOf = (q: QName, t: number) => rows.find((r) => r.q === q && r.try === t);
  const reasonOf = (q: QName, t: number) => rowOf(q, t)?.reason;
  for (const q of QS) expect(reasonOf(q, 0), `${q} ${rows.find((r) => r.q === q && r.try === 0)?.detail ?? ""}`).toBe("ok");
  expect([1, 2, 3, 4, 5].map((t) => reasonOf("A", t))).toEqual(["wrong", "error", "timeout", "no-query", "wrong"]);
  expect(rowOf("A", 5).detail).toMatch(/행이 2개/);
  expect(reasonOf("B", 1)).toBe("error");
  expect(reasonOf("G", 1)).toBe("wrong");
  expect(rowOf("G", 1).detail).toMatch(/hops/);
  // 코드 블록이 없으면 끝낸 까닭과 답 앞부분을 적는다
  expect(rowOf("A", 4)).toMatchObject({ query: null, finishReason: "length", reply: "모르겠습니다." });
  expect(rows.filter((r) => r.ok).length).toBe(8);
  expect(rows.every((r) => r.store === store.name && r.ok === (r.reason === "ok"))).toBe(true);
  expect(rows.find((r) => r.q === "A" && r.try === 0).usage).toEqual({ prompt: 100, completion: 20 });
  // 같은 질문은 10번(여기서는 6번) 모두 같은 시작점
  for (const q of QS) expect(new Set(rows.filter((r) => r.q === q).map((r) => JSON.stringify(r.params))).size).toBe(1);
  // 끝나면 ai.json에 저장소·질문별 맞힌 수를 쓴다(report.ts가 읽는다)
  const ai = JSON.parse(readFileSync(join(dir, "ai.json"), "utf8")) as AiResult[];
  expect(ai).toEqual(QS.map((q) => ({ store: store.name, q, correct: 1, tries: 6 })));
}

// Neo4j가 떠 있을 때만 돈다: GRAPHDB_BENCH_NEO4J=bolt://127.0.0.1:7687
const NEO4J_URL = process.env.GRAPHDB_BENCH_NEO4J;
describe.skipIf(!NEO4J_URL)("graphdb-bench AI 시험: 저장소 다(Neo4j)", () => {
  it("scores ok / wrong / error / timeout / no-query on Neo4j", async () => {
    const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-ai-neo4j-"));
    dirs.push(dir);
    await expectFiveScores(neo4jStore(NEO4J_URL ?? "", "noonchi-neo4j-bench"), dir, CYPHER_FAKES);
  }, 300_000);

  it("stops a timed query that returns more than MAX_ROWS rows", async () => {
    const store = neo4jStore(NEO4J_URL ?? "", "noonchi-neo4j-bench");
    try {
      // 저장소 내용과 상관없는 질문이라 넣지 않는다
      await expect(store.runRaw(`UNWIND range(1, ${MAX_ROWS + 1}) AS x RETURN x`, {}, 120_000)).rejects.toThrow(/넘어 멈췄다/);
      expect((await store.runRaw("UNWIND range(1, 3) AS x RETURN x", {}, 10_000)).rows).toEqual([{ x: 1 }, { x: 2 }, { x: 3 }]);
    } finally {
      await store.close();
    }
  }, 180_000);
});
