import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import { simulateYear } from "../scripts/graphdb-bench/life/year";
import { oracle } from "../scripts/graphdb-bench/oracle";
import type { QName, Row } from "../scripts/graphdb-bench/questions";
import { pickParams } from "../scripts/graphdb-bench/params";
import { BUDGET_MS, PING, codeLength, containerMem, evictCacheArgs, parseMemoryStat, sqliteMemContainer, summarize, timePing, timeQuestion, type Sample } from "../scripts/graphdb-bench/measure";
import { writeReport, type Meta, type Resource, type SameAnswer } from "../scripts/graphdb-bench/report";
import { parseDockerInfo, parseVmstatSwap, runBench, settingBytes } from "../scripts/graphdb-bench/run";
import { eventsStore } from "../scripts/graphdb-bench/stores/events";
import { freshCommands, resetNeo4j } from "../scripts/graphdb-bench/stores/neo4j";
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

  // 실제 Docker(cgroup 1판)의 memory.stat 모양 그대로(앞부분)
  const V1 = "cache 1290240\nrss 352256\nrss_huge 0\nshmem 0\nmapped_file 344064\ndirty 0\nswap 4096\ninactive_anon 299008\ntotal_cache 1290240\ntotal_rss 352256\ntotal_swap 4096\n";

  it("parseMemoryStat reads cgroup v2 anon and file", () => {
    expect(parseMemoryStat("anon 1048576\nfile 2097152\nkernel 5\n")).toEqual({ anonBytes: 1048576, fileBytes: 2097152, cgroup: 2, swapBytes: null });
    expect(() => parseMemoryStat("file 1\n")).toThrow();
    expect(() => parseMemoryStat("anon 1\n")).toThrow();
  });

  it("parseMemoryStat reads cgroup v1 rss and cache (plus swap), not the total_ lines", () => {
    expect(parseMemoryStat(V1)).toEqual({ anonBytes: 352256, fileBytes: 1290240, cgroup: 1, swapBytes: 4096 });
    // 1판에 swap 줄이 없으면 null
    expect(parseMemoryStat("cache 10\nrss 20\n")).toEqual({ anonBytes: 20, fileBytes: 10, cgroup: 1, swapBytes: null });
    expect(() => parseMemoryStat("cache 10\n")).toThrow(/rss/);
    expect(() => parseMemoryStat("")).toThrow();
  });

  it("containerMem reads the v2 file, falling back to the v1 file, inside the container", async () => {
    const calls: string[][] = [];
    const r = await containerMem("c1", async (_cmd, args) => { calls.push(args); return { stdout: "anon 10\nfile 20\n" }; });
    expect(calls).toEqual([["exec", "c1", "sh", "-c", "cat /sys/fs/cgroup/memory.stat 2>/dev/null || cat /sys/fs/cgroup/memory/memory.stat"]]);
    expect(r).toEqual({ anonBytes: 10, fileBytes: 20, cgroup: 2, swapBytes: null });
    expect(await containerMem("c1", async () => ({ stdout: V1 }))).toMatchObject({ anonBytes: 352256, fileBytes: 1290240, cgroup: 1 });
  });

  it("parseVmstatSwap reads pswpin and pswpout", () => {
    expect(parseVmstatSwap("nr_free_pages 5\npswpin 12\npswpout 34\npgpgin 9\n")).toEqual({ swapIn: 12, swapOut: 34 });
    expect(parseVmstatSwap("nr_free_pages 5\n")).toBeNull();
  });

  it("evictCacheArgs drops the clean cache of one file", () => {
    expect(evictCacheArgs("/work/x.db")).toEqual(["if=/work/x.db", "iflag=nocache", "count=0"]);
  });

  describe("sqliteMemContainer", () => {
    const opts = (file: string | null, mountAt: string) => ({ image: "img", volume: "vol", mountAt, file, jobs: [{ text: "SELECT 1", params: [{}] }] });
    const fake = (calls: string[][], failCat: boolean) => async (_cmd: string, args: string[]): Promise<unknown> => {
      calls.push(args);
      if (args[0] === "logs") return { stdout: "ready\n" };
      if (args[0] === "exec") { if (failCat) throw new Error("cat 실패"); return { stdout: "anon 5\nfile 6\n" }; }
      return { stdout: "" };
    };
    const nameOf = (calls: string[][]): string => { const run = calls.find((a) => a[0] === "run")!; return run[run.indexOf("--name") + 1]; };

    it("starts a container on the volume, reads memory.stat, removes it and the jobs file", async () => {
      const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-mem-"));
      try {
        const calls: string[][] = [];
        const r = await sqliteMemContainer(opts("/work/a.db", dir), fake(calls, false));
        expect(r).toEqual({ anonBytes: 5, fileBytes: 6, cgroup: 2, swapBytes: null });
        const run = calls.find((a) => a[0] === "run")!;
        expect(run.slice(0, 2)).toEqual(["run", "-d"]);
        expect(run).not.toContain("--rm"); // 죽어도 로그가 남게 한다. finally가 지운다
        expect(run).toContain(`vol:${dir}`);
        expect(run).toContain("img");
        expect(calls).toContainEqual(["rm", "-f", nameOf(calls)]);
        expect(readdirSync(dir)).toEqual([]); // 질문 목록 임시 파일을 지웠다
      } finally { rmSync(dir, { recursive: true, force: true }); }
    });

    it("a container that stopped before ready fails with its last log lines and is still removed", async () => {
      const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-mem-"));
      try {
        const calls: string[][] = [];
        const exec = async (_cmd: string, args: string[]): Promise<unknown> => {
          calls.push(args);
          if (args[0] === "logs") return { stdout: args.includes("--tail") ? "Error: 파일이 없다\n" : "" };
          if (args[0] === "inspect") return { stdout: "false\n" };
          return { stdout: "" };
        };
        await expect(sqliteMemContainer(opts("/work/a.db", dir), exec)).rejects.toThrow(/멈췄다[\s\S]*끝 20줄[\s\S]*Error: 파일이 없다/);
        expect(calls).toContainEqual(["logs", "--tail", "20", nameOf(calls)]);
        expect(calls).toContainEqual(["rm", "-f", nameOf(calls)]);
        expect(readdirSync(dir)).toEqual([]);
      } finally { rmSync(dir, { recursive: true, force: true }); }
    });

    it("removes the container even when reading fails", async () => {
      const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-mem-"));
      try {
        const calls: string[][] = [];
        await expect(sqliteMemContainer(opts(null, dir), fake(calls, true))).rejects.toThrow("cat 실패");
        expect(calls).toContainEqual(["rm", "-f", nameOf(calls)]);
        expect(readdirSync(dir)).toEqual([]);
      } finally { rmSync(dir, { recursive: true, force: true }); }
    });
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

  it("writeReport: 3→12 months ratio, depth 2→6 ratio, budget share and memory baseline", () => {
    const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-report-"));
    try {
      const rows: Sample[] = [];
      const add = (q: QName, months: number, depth: number | null, ms: number[]): void => {
        for (const x of ms) rows.push({ store: "events", q, months, depth, trial: 1, ms: x, innerMs: null });
      };
      add("A", 3, null, Array(10).fill(2));
      add("A", 12, null, Array(10).fill(6));
      add("B", 12, 2, Array(10).fill(1));
      add("B", 12, 6, Array(10).fill(4));
      add("G", 12, 2, Array(10).fill(10));
      add("G", 12, 6, Array(10).fill(50));
      add("H", 12, null, [...Array(8).fill(50), 51, 51]); // 예산 50 이하 8개 / 10개
      writeFileSync(join(dir, "samples.jsonl"), rows.map((x) => JSON.stringify(x)).join("\n") + "\n");
      const same: SameAnswer[] = [3, 12].map((months) => ({ months, days: months === 3 ? 91 : 365, ok: true, stores: ["events"], checked: 1, mismatches: [] }));
      writeFileSync(join(dir, "same-answer.json"), JSON.stringify(same));
      const res: Resource[] = [
        { store: "events", months: 12, loadMs: 1_500, diskBytes: 10 * 2 ** 20, mem: { anonBytes: 100 * 2 ** 20, fileBytes: 50 * 2 ** 20 }, baseMem: { anonBytes: 30 * 2 ** 20, fileBytes: 1 * 2 ** 20 } },
        { store: "neo4j", months: 3, loadMs: 2_000, diskBytes: 32 * 2 ** 20, mem: null, baseMem: null },
        { store: "neo4j", months: 12, loadMs: 3_000, diskBytes: 128 * 2 ** 20, mem: { anonBytes: 800 * 2 ** 20, fileBytes: 100 * 2 ** 20 }, baseMem: null },
      ];
      writeFileSync(join(dir, "resources.json"), JSON.stringify(res));
      writeFileSync(join(dir, "code-length.json"), "[]");
      const meta: Meta = {
        seed: 1, lineCount: 100, genDays: 365, periods: [{ months: 3, days: 91, lines: 10 }, { months: 12, days: 365, lines: 40 }],
        stores: ["events", "neo4j"], count: 20, warmup: 20, n: 200, machine: { cores: 8, mhz: 1000, memGiB: 16, os: "os", node: "v22" },
        neo4jMemory: "설정", neo4jPageCacheBytes: 512 * 2 ** 20, neo4jFresh: true, cond: "idle", qs: QS,
        sets: [{ months: 12, q: "G", depth: null, count: 20, distinct: 3, empty: 20 }],
      };
      writeFileSync(join(dir, "run-meta.json"), JSON.stringify(meta));
      writeReport(dir);
      const md = readFileSync(join(dir, "report.md"), "utf8");
      expect(md).toContain("| A: 기간별 가운데 값 (밀리초), 3→12달 몇 배 | 3달 2.00 · 12달 6.00 (×3.0) | — | — |");
      expect(md).toContain("| B: 칸 사슬 길이별 가운데 값 (밀리초, 12달), 2→6 몇 배 | 2: 1.00 · 6: 4.00 (×4.0) | — | — |");
      expect(md).toContain("| G: 거슬러 간 판본 수별 가운데 값 (밀리초, 12달), 2→6 몇 배 | 2: 10.0 · 6: 50.0 (×5.0) | — | — |");
      expect(md).toContain("| H: 예산 50밀리초 안에 든 비율 (%, 12달) | 80.0 | — | — |");
      expect(md).toContain("| 넣는 시간 (초), 디스크 (MiB), 메모리 (MiB), 12달 | 1.5초, 10.0MiB, 프로그램 100.0 · 파일 캐시 50.0 (빈 컨테이너 빼면 70.0 · 49.0) | — | 3.0초, 128.0MiB, 프로그램 800.0 · 파일 캐시 100.0 |");
      // 메모리를 견줄 때의 주의, 기간마다 Neo4j 저장 파일과 페이지 캐시
      expect(md).toContain("SQLite는 OS 파일 캐시(파일 캐시 칸)에 기대고, Neo4j는 자기 페이지 캐시(설정 512.0MiB)에 기대며 그것은 프로그램 칸에 들어 있다.");
      expect(md).toContain("- Neo4j 저장 파일 / 페이지 캐시 512.0MiB: 3달 32.0MiB (6%), 12달 128.0MiB (25%).");
      expect(md).toContain("Neo4j는 기간마다 저장 파일과 거래 기록을 지운 빈 저장소에 넣었다.");
      expect(md).toContain("메모리 16GiB,");
      expect(md).toContain("(12달, 0개 묶음은 재지 않음): G 20/3/20.");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("timePing on a fake store sends PING text with no params, drops warmup", async () => {
    const texts: string[] = [], params: Record<string, unknown>[] = [];
    const s: Store = {
      ...fakeStore(), runRaw: async (text, p) => { texts.push(text); params.push(p); return { rows: [] as Row[] }; },
    };
    const r = await timePing(s, { warmup: 2, n: 3 });
    expect(texts).toEqual(Array(5).fill("SELECT 1"));
    expect(params).toEqual(Array(5).fill({}));
    expect(r.ms).toHaveLength(3);
    expect(PING.neo4j).toBe("RETURN 1");
  });

  /** 보고서 시험용 실행 폴더: samples만 바꿔 쓴다 */
  function reportDir(rows: Sample[], metaPatch: Partial<Meta> = {}, files: Record<string, string> = {}): string {
    const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-report2-"));
    writeFileSync(join(dir, "samples.jsonl"), rows.map((x) => JSON.stringify(x)).join("\n") + "\n");
    writeFileSync(join(dir, "same-answer.json"), JSON.stringify([{ months: 12, days: 365, ok: true, stores: ["events"], checked: 1, mismatches: [] }]));
    writeFileSync(join(dir, "resources.json"), "[]");
    writeFileSync(join(dir, "code-length.json"), "[]");
    const meta: Meta = {
      seed: 1, lineCount: 100, genDays: 365, periods: [{ months: 12, days: 365, lines: 40 }],
      stores: ["events"], count: 20, warmup: 20, n: 200, machine: { cores: 8, mhz: 1000, memGiB: 16, os: "os", node: "v22" },
      neo4jMemory: null, neo4jPageCacheBytes: null, neo4jFresh: false, cond: "idle", qs: QS, sets: [], ...metaPatch,
    };
    writeFileSync(join(dir, "run-meta.json"), JSON.stringify(meta));
    for (const [f, t] of Object.entries(files)) writeFileSync(join(dir, f), t);
    return dir;
  }
  const sample = (q: Sample["q"], ms: number): Sample => ({ store: "events", q, months: 12, depth: null, trial: 1, ms, innerMs: null });
  const rep = (dir: string): string => { writeReport(dir); const md = readFileSync(join(dir, "report.md"), "utf8"); rmSync(dir, { recursive: true, force: true }); return md; };

  it("report shows a ping row and minus-ping medians", () => {
    const rows = [...Array(200).fill(0).map(() => sample("ping", 1)), ...Array(200).fill(0).map(() => sample("A", 3)), ...Array(200).fill(0).map(() => sample("B", 0.5))];
    const md = rep(reportDir(rows));
    expect(md).toMatch(/\| 빈 질문 \(SELECT 1 \/ RETURN 1\), 질문 전: 가운데 값 \/ 느린 쪽 5% \(밀리초, [^)]*\) \| 1\.00 \/ 1\.00/);
    expect(md).toContain("A 한 칸 찾기: 가운데 값");
    expect(md).toMatch(/\| A 한 칸 찾기[^\n]*빈 질문 빼면 2\.00/);
    expect(md).toMatch(/\| B 여러 겹 칸[^\n]*빈 질문 빼면 -0\.500/);
    // 빈 질문은 예산·기간별 행에 나오지 않는다
    expect(md).not.toContain("ping");
    expect(md.split("\n").filter((l) => l.startsWith("| 빈 질문")).length).toBe(2); // 질문 전·뒤 두 줄
  });

  it("report: minus-ping uses the after-questions ping; both ping rows are shown", () => {
    const rows = [...Array(200).fill(0).map(() => sample("ping", 5)), ...Array(200).fill(0).map(() => sample("ping-after", 1)), ...Array(200).fill(0).map(() => sample("A", 3))];
    const md = rep(reportDir(rows));
    expect(md).toMatch(/\| 빈 질문[^\n]*질문 전[^\n]*\| 5\.00 \/ 5\.00/);
    expect(md).toMatch(/\| 빈 질문[^\n]*질문 뒤[^\n]*\| 1\.00 \/ 1\.00/);
    expect(md).toMatch(/\| A 한 칸 찾기[^\n]*빈 질문 빼면 2\.00/);
    expect(md).not.toContain("ping");
  });

  it("report notes: memory ruler version, Neo4j file-cache caveat, swap, bench peak, load-run memory skip", () => {
    const res = [{ store: "events", months: 12, loadMs: 1000, diskBytes: 2 ** 20, mem: { anonBytes: 2 ** 20, fileBytes: 2 ** 21, cgroup: 1 }, baseMem: null }];
    const dir = reportDir([sample("A", 1)], { swap: { inStart: 10, outStart: 20, inEnd: 10, outEnd: 20 }, benchPeakRssKiB: 204800 }, { "resources.json": JSON.stringify(res) });
    const md = rep(dir);
    expect(md).toContain("cgroup 1판(rss·cache)");
    expect(md).toContain("컨테이너를 마지막으로 다시 켠 뒤에 처음 읽힌 쪽만 센다");
    expect(md).toContain("측정 중 스왑: 들어옴 0쪽, 나감 0쪽.");
    expect(md).toContain("측정 프로그램 자신의 최대 메모리: 200MiB");
    expect(md).not.toContain("부하 실행이라 메모리는 재지 않음");
    const md2 = rep(reportDir([sample("A", 1)], { swap: { inStart: 0, outStart: 0, inEnd: 5, outEnd: 1500 }, memSkippedForLoad: true }));
    expect(md2).toContain("측정 중 스왑: 들어옴 5쪽, 나감 1,500쪽 (0보다 크다");
    expect(md2).toContain("부하 실행이라 메모리는 재지 않음.");
    expect(md2).toContain("이번 실행에는 읽은 값이 없다");
  });

  it("report: YOLO line shows CPU median and fps per store window", () => {
    const base = 1_700_000_000_000;
    const rows = [{ ready: true, startMs: base }, ...[1, 2, 3, 4, 5, 6].map((t) => ({ t, frames: t <= 3 ? 10 : 6, poses: 3, medianMs: 40, cpuPct: 700 + t }))];
    // 가 저장소의 구간은 처음 3초, 다 저장소는 4~6초
    const meta: Partial<Meta> = { loadStartMs: base, windows: [
      { store: "events", months: 12, trial: 1, startMs: base, endMs: base + 3000 },
      { store: "neo4j", months: 12, trial: 1, startMs: base + 3000, endMs: base + 6000 },
    ], stores: ["events", "neo4j"] };
    const md = rep(reportDir([sample("A", 1)], meta, { "load.jsonl": rows.map((r) => JSON.stringify(r)).join("\n") + "\n" }));
    expect(md).toContain("CPU 704%(가운데 값, 100% = 코어 1개)");
    expect(md).toContain("events 10장(3초), neo4j 6장(3초)");
  });

  it("report reads ai.jsonl when ai.json is missing", () => {
    const ai = [{ store: "events", q: "A", ok: true }, { store: "events", q: "A", ok: false }, { store: "events", q: "B", ok: true }, { store: "events", q: "B", ok: true }];
    const md = rep(reportDir([sample("A", 1)], {}, { "ai.jsonl": ai.map((x) => JSON.stringify(x)).join("\n") + "\n" }));
    expect(md).toContain("| AI가 질문을 짜서 맞힌 비율 (%) | 75.0 (3/4) |");
    expect(rep(reportDir([sample("A", 1)]))).toContain("아직 안 함");
  });

  it("report title line shows cond", () => {
    const md = rep(reportDir([sample("A", 1)], { cond: "yolo" }));
    expect(md).toContain("조건: yolo");
  });

  it("docker info parse: NCPU, MemTotal and ServerVersion, broken text gives null", () => {
    expect(parseDockerInfo('{"NCPU":8,"MemTotal":8164233216,"ServerVersion":"27.0.1"}')).toEqual({ cpus: 8, memBytes: 8164233216, serverVersion: "27.0.1" });
    expect(parseDockerInfo("not json")).toBeNull();
    expect(parseDockerInfo('{"NCPU":8}')).toBeNull();
    expect(parseDockerInfo("")).toBeNull();
  });

  it("report condition line shows Docker info inside / outside the container, or nothing when unknown", () => {
    const docker = { cpus: 8, memBytes: 8 * 2 ** 30, serverVersion: "27.0.1" };
    expect(rep(reportDir([sample("A", 1)], { docker, inContainer: true }))).toContain("Docker: CPU 8개, 메모리 8.0GiB, 측정 컨테이너 안에서");
    expect(rep(reportDir([sample("A", 1)], { docker, inContainer: false }))).toContain("Docker: CPU 8개, 메모리 8.0GiB, 컨테이너 밖에서");
    const none = rep(reportDir([sample("A", 1)]));
    expect(none).not.toContain("Docker:");
    expect(rep(reportDir([sample("A", 1)], { docker: null, inContainer: false }))).not.toContain("Docker:");
  });

  it("settingBytes reads Neo4j memory setting values", () => {
    expect(settingBytes("512.00MiB")).toBe(512 * 2 ** 20);
    expect(settingBytes("2.00GiB")).toBe(2 * 2 ** 30);
    expect(settingBytes("512m")).toBe(512 * 2 ** 20);
    expect(settingBytes("1000")).toBe(1000);
    expect(settingBytes("")).toBeNull();
    expect(settingBytes(null)).toBeNull();
  });

  it("Neo4j fresh store: stop, delete the neo4j store files and transactions from the volume, start", async () => {
    // 실제 컨테이너는 건드리지 않는다: 명령을 돌리는 함수를 바꿔 끼워 순서와 인자만 본다
    const calls: [string, string[]][] = [];
    await resetNeo4j("bench-c", async (cmd, args) => { calls.push([cmd, args]); });
    expect(calls).toEqual([
      ["docker", ["stop", "-t", "120", "bench-c"]],
      ["docker", ["run", "--rm", "--volumes-from", "bench-c", "--entrypoint", "rm", "neo4j:5.26", "-rf", "/data/databases/neo4j", "/data/transactions/neo4j"]],
      ["docker", ["start", "bench-c"]],
    ]);
    expect(freshCommands("bench-c")).toEqual(calls.map(([, a]) => a));
    // 한 명령이 실패하면 다음 명령을 돌리지 않는다(멈춘 채 지우지 않고, 지우다 만 채 켜지 않는다)
    const after: string[] = [];
    await expect(resetNeo4j("bench-c", async (_c, args) => { after.push(args[0]); if (args[0] === "stop") throw new Error("멈추기 실패"); })).rejects.toThrow("멈추기 실패");
    expect(after).toEqual(["stop"]);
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
      // 시작점 묶음 기록: 20일에는 도움 화살표를 뺀 판본이 아직 없어 G는 모두 빈 답으로 채운다(보고서에 보인다)
      // 실행 조건은 run-meta.json에 쓴다(생성 폴더의 meta.json과 이름이 겹치지 않는다)
      expect(existsSync(join(out, "meta.json"))).toBe(false);
      const meta = JSON.parse(readFileSync(join(out, "run-meta.json"), "utf8")) as Meta;
      expect(meta).toMatchObject({ neo4jMemory: null, neo4jPageCacheBytes: null, neo4jFresh: false });
      expect(meta.sets).toHaveLength(8 + 6 + 5);
      expect(meta.sets.find((x) => x.q === "A" && x.depth === null)).toMatchObject({ months: 0, count: 20, distinct: 20, empty: 0 });
      expect(meta.sets.find((x) => x.q === "G" && x.depth === null)).toMatchObject({ count: 20, empty: 20 });
      expect(meta.sets.find((x) => x.q === "G" && x.depth === 2)).toMatchObject({ count: 0, distinct: 0, empty: 0 });
      expect(report).toMatch(/· G 20\/\d+\/20 ·/);
      // B는 깊이별로도 잰다(20일 기록에는 1~5겹이 있다)
      expect(samples.some((x) => x.q === "B" && x.depth === 1)).toBe(true);

      const res = JSON.parse(readFileSync(join(out, "resources.json"), "utf8")) as { store: string; diskBytes: number; mem: unknown }[];
      expect(res.map((r) => r.store)).toEqual(["events", "graph-sqlite"]);
      for (const r of res) {
        expect(r.diskBytes).toBeGreaterThan(0);
        expect(r.mem).toBeNull(); // 측정 컨테이너 환경변수가 없으면 SQLite 메모리는 null
      }
    }, 300_000);

    it("calls a bench's fresh step before each load, outside the load time", async () => {
      const out = join(tmp, "fresh");
      const real = eventsStore(join(tmp, "fresh.db"));
      const order: string[] = [];
      const store: Store = { ...real, load: async (l, c) => { order.push("load"); return real.load(l, c); } };
      try {
        await runBench({ gen, out, benches: [{ store, fresh: async () => { order.push("fresh"); } }], days: 20, warmup: 1, n: 1 });
      } finally {
        await real.close();
      }
      expect(order).toEqual(["fresh", "load"]);
      const meta = JSON.parse(readFileSync(join(out, "run-meta.json"), "utf8")) as Meta;
      expect(meta.neo4jFresh).toBe(false); // fresh가 있어도 Neo4j 저장소가 아니면 false
    }, 120_000);

    it("--qs, cond and timing hooks: only chosen questions and ping are timed, hooks run once around timing", async () => {
      const out = join(tmp, "qs");
      const real = eventsStore(join(tmp, "qs.db"));
      const order: string[] = [];
      const store: Store = { ...real, reopen: async () => { order.push("reopen"); return real.reopen(); } };
      try {
        await runBench({
          gen, out, benches: [{ store }], days: 20, warmup: 1, n: 2, cond: "yolo", qs: ["A", "H"],
          beforeTiming: async () => { order.push("before"); }, afterTiming: async () => { order.push("after"); },
        });
      } finally {
        await real.close();
      }
      expect(order).toEqual(["reopen", "before", "reopen", "reopen", "after"]);
      const samples = readJsonl<Sample>(join(out, "samples.jsonl"));
      expect([...new Set(samples.map((x) => x.q))].sort()).toEqual(["A", "H", "ping", "ping-after"]);
      expect(samples.filter((x) => x.q === "ping")).toHaveLength(3 * 2);
      expect(samples.filter((x) => x.q === "ping-after")).toHaveLength(3 * 2);
      // 회마다: 빈 질문 → 질문 → 빈 질문 순서
      const firstTrial = samples.filter((x) => x.trial === 1).map((x) => x.q);
      expect(firstTrial[0]).toBe("ping");
      expect(firstTrial.at(-1)).toBe("ping-after");
      const meta = JSON.parse(readFileSync(join(out, "run-meta.json"), "utf8")) as Meta;
      expect(meta).toMatchObject({ cond: "yolo", qs: ["A", "H"], memSkippedForLoad: true });
      // 시간 재기 구간: 회마다 하나
      expect(meta.windows).toHaveLength(3);
      expect(meta.windows!.every((w) => w.store === "events" && w.endMs >= w.startMs)).toBe(true);
      expect(meta.benchPeakRssKiB).toBeGreaterThan(0);
      expect(meta.sets).toHaveLength(2);
      expect(readFileSync(join(out, "report.md"), "utf8")).toContain("조건: yolo");
    }, 120_000);

    it("a crash while timing still writes this period's files and the report", async () => {
      const out = join(tmp, "crash");
      const real = eventsStore(join(tmp, "crash.db"));
      const broken: Store = { ...real, reopen: async () => { throw new Error("다시 열기 실패"); } };
      await expect(runBench({ gen, out, benches: [{ store: broken }], days: 20, warmup: 1, n: 2 })).rejects.toThrow("다시 열기 실패");
      const same = JSON.parse(readFileSync(join(out, "same-answer.json"), "utf8")) as SameAnswer[];
      expect(same).toHaveLength(1);
      expect(same[0].ok).toBe(true);
      const res = JSON.parse(readFileSync(join(out, "resources.json"), "utf8")) as Resource[];
      expect(res).toHaveLength(1);
      expect(res[0].diskBytes).toBeGreaterThan(0);
      expect(existsSync(join(out, "report.md"))).toBe(true);
    }, 120_000);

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
