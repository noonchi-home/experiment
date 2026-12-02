import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import { simulateYear } from "../scripts/graphdb-bench/life/year";
import { oracle } from "../scripts/graphdb-bench/oracle";
import type { QName, Row } from "../scripts/graphdb-bench/questions";
import { pickParams } from "../scripts/graphdb-bench/params";
import { BUDGET_MS, codeLength, parseDockerMem, summarize, timeQuestion, type Sample } from "../scripts/graphdb-bench/measure";
import type { SameAnswer } from "../scripts/graphdb-bench/report";
import { runBench } from "../scripts/graphdb-bench/run";
import { eventsStore } from "../scripts/graphdb-bench/stores/events";
import type { Store } from "../scripts/graphdb-bench/stores/store";

const QS: QName[] = ["A", "B", "C", "D", "E", "F", "G", "H"];
const ROOT = resolve(__dirname, "..");
/** tsx로 스크립트를 돌린다(시험이 쓰는 node 그대로) */
const tsx = (script: string, args: string[]): string =>
  execFileSync(process.execPath, ["--import", "tsx", join(ROOT, "scripts/graphdb-bench", script), ...args], { cwd: ROOT, encoding: "utf8" });
const readJsonl = <T>(f: string): T[] => readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as T);

/** 가짜 저장소: 부른 매개변수를 적고, A 모양 행과 안쪽 시간을 낸다 */
function fakeStore(inner?: number): Store & { calls: Record<string, unknown>[] } {
  const calls: Record<string, unknown>[] = [];
  return {
    name: "events", calls,
    load: async () => ({ ms: 0 }),
    queryText: () => "가짜",
    runRaw: async (_text, params) => { calls.push(params); return { rows: [{ container: "sink" }] as Row[], innerMs: inner }; },
    reopen: async () => {}, close: async () => {}, size: async () => ({ diskBytes: 0 }),
  };
}

describe("graphdb-bench 측정: 시작점, 시간 재기, 보고서", () => {
  it("pickParams is deterministic and hits each depth", () => {
    const { lines } = simulateYear(2, 45);
    const o = oracle(lines, CATALOG);
    for (const q of QS) {
      const ps = pickParams(q, lines, CATALOG, 7, 20);
      expect(ps, q).toHaveLength(20);
      expect(pickParams(q, lines, CATALOG, 7, 20), q).toEqual(ps);
    }
    expect(pickParams("A", lines, CATALOG, 8, 20)).not.toEqual(pickParams("A", lines, CATALOG, 7, 20));
    // B: 칸 사슬 길이 1~6
    for (let d = 1; d <= 6; d++) {
      const ps = pickParams("B", lines, CATALOG, 7, 20, d);
      expect(ps.length, `B ${d}겹`).toBeGreaterThan(0);
      for (const p of ps) expect(o.ask("B", p)?.chain.length, `B ${d}겹 ${JSON.stringify(p)}`).toBe(d);
    }
    // G: 거슬러 간 판본 수 2~6. 근거가 빈 답보다 근거가 있는 답을 먼저 고른다
    for (let d = 2; d <= 6; d++) {
      const ps = pickParams("G", lines, CATALOG, 7, 20, d);
      expect(ps.length, `G ${d}`).toBeGreaterThan(0);
      for (const p of ps) expect(o.ask("G", p)?.hops, `G ${d} ${JSON.stringify(p)}`).toBe(d);
      expect(o.ask("G", ps[0])!.evidence.length, `G ${d}`).toBeGreaterThan(0);
    }
  }, 60_000);

  it("summarize: median and p95 of 1..100 are 50.5 and 95.05", () => {
    const s = summarize(Array.from({ length: 100 }, (_, i) => 100 - i)); // 순서가 섞여 있어도 된다
    expect(s.median).toBeCloseTo(50.5, 9);
    expect(s.p95).toBeCloseTo(95.05, 9);
    expect([s.min, s.max]).toEqual([1, 100]);
    expect(BUDGET_MS).toEqual({ A: 50, B: 50, H: 50, C: 60_000, D: 60_000, E: 60_000, F: 60_000, G: 60_000 });
  });

  it("codeLength drops comments, blank lines and extra spaces", () => {
    const sql = "  -- 설명\nSELECT  a,\n\n   b   FROM t -- 끝 설명\n";
    expect(codeLength(sql, "--")).toEqual({ lines: 2, chars: "SELECT a,".length + "b FROM t".length });
    expect(codeLength("// 설명\nMATCH (a)-->(b)\n  RETURN a // 끝", "//")).toEqual({ lines: 2, chars: "MATCH (a)-->(b)".length + "RETURN a".length });
  });

  it("parseDockerMem reads the used part of docker stats memory", () => {
    expect(parseDockerMem("434.5MiB / 7.604GiB\n")).toBe(Math.round(434.5 * 2 ** 20));
    expect(parseDockerMem("1.2GiB / 7.604GiB")).toBe(Math.round(1.2 * 2 ** 30));
    expect(() => parseDockerMem("--")).toThrow();
  });

  it("timeQuestion drops warmup and returns n samples", async () => {
    const s = fakeStore(1.5);
    const ps = [0, 1, 2].map((i) => ({ object: `obj_${i}`, t: i }));
    const r = await timeQuestion(s, "A", ps, { warmup: 20, n: 200 });
    expect(s.calls).toHaveLength(220);
    expect(r.ms).toHaveLength(200);
    expect(r.ms.every((x) => x >= 0)).toBe(true);
    expect(r.innerMs).toEqual(Array(200).fill(1.5));
    // 시작점을 돌려 쓴다
    expect(s.calls.slice(0, 6).map((p) => p.object)).toEqual(["obj_0", "obj_1", "obj_2", "obj_0", "obj_1", "obj_2"]);
    // 안쪽 시간을 안 주는 저장소는 빈 목록
    expect((await timeQuestion(fakeStore(), "A", ps, { warmup: 1, n: 3 })).innerMs).toEqual([]);
  });

  describe("run.ts", () => {
    const tmp = mkdtempSync(join(tmpdir(), "graphdb-bench-measure-"));
    const gen = join(tmp, "gen");
    beforeAll(() => { tsx("generate.ts", ["--seed", "3", "--days", "20", "--out", gen]); }, 60_000);
    afterAll(() => { rmSync(tmp, { recursive: true, force: true }); });

    it("run.ts smoke: events+graph-sqlite, seed 3, 20 days → report.md has the condition line", () => {
      const out = join(tmp, "smoke");
      tsx("run.ts", ["--gen", gen, "--out", out, "--stores", "events,graph-sqlite", "--days", "20", "--warmup", "2", "--n", "5"]);
      const report = readFileSync(join(out, "report.md"), "utf8");
      expect(report).toContain("이상적 조건에서, 1인 가정");
      expect(report).toContain("①");
      expect(report).toContain("⑧");
      expect(report).toContain("| 8개 질문 모두 같은 답인가 | 같음 | 같음 | — |");
      // 컴퓨터 경로를 적지 않는다
      expect(report).not.toMatch(/[A-Za-z]:[\\/]/);
      expect(report).not.toContain(tmp);

      const same = JSON.parse(readFileSync(join(out, "same-answer.json"), "utf8")) as SameAnswer[];
      expect(same).toHaveLength(1);
      expect(same[0]).toMatchObject({ months: 0, days: 20, ok: true, stores: ["events", "graph-sqlite"], mismatches: [] });

      const samples = readJsonl<Sample>(join(out, "samples.jsonl"));
      for (const store of ["events", "graph-sqlite"]) {
        for (const q of QS) {
          for (const trial of [1, 2, 3]) {
            const n = samples.filter((x) => x.store === store && x.q === q && x.depth === null && x.trial === trial && x.months === 0).length;
            expect(n, `${store} ${q} ${trial}`).toBe(5);
          }
        }
      }
      // B는 깊이별로도 잰다(20일 기록에는 1~5겹이 있다)
      expect(samples.some((x) => x.q === "B" && x.depth === 1)).toBe(true);

      const res = JSON.parse(readFileSync(join(out, "resources.json"), "utf8")) as { store: string; diskBytes: number; rssBytes: number | null }[];
      expect(res.map((r) => r.store)).toEqual(["events", "graph-sqlite"]);
      for (const r of res) {
        expect(r.diskBytes).toBeGreaterThan(0);
        expect(r.rssBytes).toBeGreaterThan(0);
      }
    }, 300_000);

    it("same-answer mismatch stops measuring that period", async () => {
      const out = join(tmp, "mismatch");
      const real = eventsStore(join(tmp, "mismatch.db"));
      // A에만 일부러 틀린 칸을 답하는 저장소
      const wrong: Store = {
        ...real,
        runRaw: async (text, params, timeoutMs) =>
          text === real.queryText("A") ? { rows: [{ container: "no_such_container" }] } : real.runRaw(text, params, timeoutMs),
      };
      try {
        await runBench({ gen, out, benches: [{ store: wrong }], days: 20, warmup: 1, n: 2 });
      } finally {
        await real.close();
      }
      const same = JSON.parse(readFileSync(join(out, "same-answer.json"), "utf8")) as SameAnswer[];
      expect(same[0].ok).toBe(false);
      expect(same[0].mismatches.length).toBeGreaterThan(0);
      expect(same[0].mismatches.every((m) => m.store === "events" && m.q === "A")).toBe(true);
      expect(readJsonl(join(out, "samples.jsonl"))).toEqual([]);
      expect(readFileSync(join(out, "report.md"), "utf8")).toMatch(/\| 8개 질문 모두 같은 답인가 \| 다름 \(20일: A \d+곳\)/);
    }, 120_000);
  });
});
