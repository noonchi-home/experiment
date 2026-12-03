/**
 * 측정 실행:
 *   npx tsx scripts/graphdb-bench/run.ts --gen <생성 폴더> --out runs/graphdb/<폴더>
 *     [--stores events,graph-sqlite,neo4j] [--months 3,6,9,12] [--days N] [--warmup 20] [--n 200] [--neo4j-fresh]
 *     [--cond idle] [--qs A,B,H] [--load]
 * --load는 시간 재기 동안 YOLO 부하 컨테이너(GRAPHDB_BENCH_LOAD_CONTAINER)를 켜 둔다(load/control.ts). --cond 기본값이 "yolo"가 된다.
 * --cond는 조건 이름(기본 idle), --qs는 잴 질문만 고른다(기본 8개 모두. B·G 깊이 묶음은 그 질문이 들어 있을 때만).
 * 시간 재기 전후에 beforeTiming·afterTiming을 한 번씩 부른다(부하를 켜고 끄는 데 쓴다).
 * --days N은 시험용이다: N일 기간 하나만 재고 기간 이름을 months 0으로 적는다.
 * --neo4j-fresh는 기간마다 넣기 전에 Neo4j 컨테이너를 멈추고 neo4j 데이터베이스의 저장 파일과 거래 기록을 지운 뒤 다시 켠다
 *   (stores/neo4j.ts freshCommands. 컨테이너 자료를 지우므로 허락받은 실행에서만 쓴다. 지우는 시간은 넣는 시간에 넣지 않는다).
 * SQLite 메모리는 GRAPHDB_BENCH_IMAGE·GRAPHDB_BENCH_VOLUME·GRAPHDB_BENCH_MOUNT가 모두 있을 때만 잰다(없으면 null).
 * Neo4j 컨테이너 이름은 GRAPHDB_BENCH_NEO4J_CONTAINER(없으면 noonchi-neo4j-bench).
 * 기간마다: 기록 자르기 → 저장소마다 (새 저장소로 되돌리기 →) 넣기(넣는 시간, 디스크) → 같은 답 검사(다르면 그 기간은 재지 않는다)
 *   → 3번 반복(반복마다 다시 열기) 시간 재기(B·G는 깊이별로도) → 메모리.
 * 결과 파일은 report.ts 맨 위 설명에 있다. 기간이 끝날 때마다 파일을 쓰고 보고서를 다시 만든다.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { cpus, release, totalmem, type as osType } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { Catalog } from "./catalog";
import { containerMem, codeLength, evictCacheArgs, sqliteMemContainer, timePing, timeQuestion, usedParams, type Sample } from "./measure";
import { loadControl } from "./load/control";
import { filled, oracleOf, pickParams } from "./params";
import { sameAnswer, type Answers, type Params, type QName } from "./questions";
import type { Line } from "./records";
import { writeReport, type CodeLen, type Meta, type Mismatch, type Resource, type SameAnswer } from "./report";
import { eventsStore } from "./stores/events";
import { graphSqliteStore } from "./stores/graph-sqlite";
import { neo4jStore } from "./stores/neo4j";
import { ask, type Store, type StoreName } from "./stores/store";

/**
 * 저장소 하나. file은 SQLite 파일(메모리를 재는 별도 프로세스가 연다), container는 Neo4j 컨테이너 이름,
 * fresh는 기간마다 넣기 전에 부르는 「새 저장소로 되돌리기」(넣는 시간에 넣지 않는다)
 */
export interface Bench { store: Store; file?: string; container?: string; fresh?: () => Promise<void> }
export interface RunOptions { gen: string; out: string; benches: Bench[]; months?: number[]; days?: number; warmup?: number; n?: number
  /** 조건 이름. 기본 "idle" */
  cond?: string;
  /** 잴 질문. 기본 8개 모두 */
  qs?: QName[];
  /** 시간 재기 전(첫 저장소의 첫 회 앞)과 뒤(마지막 저장소의 마지막 회 뒤, 실패해도 끝에 한 번)에 한 번씩 부른다 */
  beforeTiming?: () => Promise<void>;
  afterTiming?: () => Promise<void>;
  /** 부하 프로그램이 일을 시작한 시각(밀리초, 달력 시각). beforeTiming 뒤에 부른다. 부하가 없으면 없다 */
  loadStartMs?: () => number | null;
}

/** 기간(달) → 날 수 */
export const PERIOD_DAYS: Record<number, number> = { 3: 91, 6: 182, 9: 273, 12: 365 };
const COUNT = 20;
const ALL_QS: QName[] = ["A", "B", "C", "D", "E", "F", "G", "H"];
const DEPTHS: [QName, number[]][] = [["B", [1, 2, 3, 4, 5, 6]], ["G", [2, 3, 4, 5, 6]]];
const NEO4J_CONTAINER = process.env.GRAPHDB_BENCH_NEO4J_CONTAINER ?? "noonchi-neo4j-bench";
const execCmd = (cmd: string, args: string[]): Promise<unknown> => promisify(execFile)(cmd, args);
/** `/proc/vmstat` 글 → 스왑으로 들어온 쪽 수와 나간 쪽 수(한 쪽 = 4KiB). 못 읽으면 null */
export function parseVmstatSwap(text: string): { swapIn: number; swapOut: number } | null {
  const get = (key: string): number | null => { const m = new RegExp(`^${key} (\\d+)$`, "m").exec(text); return m ? Number(m[1]) : null; };
  const swapIn = get("pswpin"), swapOut = get("pswpout");
  return swapIn === null || swapOut === null ? null : { swapIn, swapOut };
}
const readSwap = (): { swapIn: number; swapOut: number } | null => {
  try { return parseVmstatSwap(readFileSync("/proc/vmstat", "utf8")); } catch { return null; }
};

/** 측정 컨테이너 설정(환경변수 셋 모두 있어야 SQLite 메모리를 잰다) */
function memEnv(): { image: string; volume: string; mountAt: string } | null {
  const { GRAPHDB_BENCH_IMAGE: image, GRAPHDB_BENCH_VOLUME: volume, GRAPHDB_BENCH_MOUNT: mountAt } = process.env;
  return image && volume && mountAt ? { image, volume, mountAt } : null;
}

/** `docker info --format '{{json .}}'` 글 → CPU 수·메모리·서버 버전. 읽지 못하면 null */
export function parseDockerInfo(text: string): { cpus: number; memBytes: number; serverVersion: string } | null {
  try {
    const j = JSON.parse(text) as { NCPU?: unknown; MemTotal?: unknown; ServerVersion?: unknown };
    if (typeof j.NCPU !== "number" || typeof j.MemTotal !== "number" || typeof j.ServerVersion !== "string") return null;
    return { cpus: j.NCPU, memBytes: j.MemTotal, serverVersion: j.ServerVersion };
  } catch { return null; }
}
async function readDockerInfo(): Promise<ReturnType<typeof parseDockerInfo>> {
  try {
    const { stdout } = await promisify(execFile)("docker", ["info", "--format", "{{json .}}"]);
    return parseDockerInfo(stdout);
  } catch { return null; }
}

const readJson = <T>(f: string): T => JSON.parse(readFileSync(f, "utf8")) as T;
const log = (msg: string): void => { console.log(`[${new Date().toTimeString().slice(0, 8)}] ${msg}`); };

/** 설정 값 글(512.00MiB, 512m 등) → 바이트. 읽지 못하면 null */
export function settingBytes(v: unknown): number | null {
  const m = /^\s*([\d.]+)\s*([kmgt]?)(?:i?b)?\s*$/i.exec(String(v ?? ""));
  if (!m) return null;
  return Number(m[1]) * 1024 ** (m[2] ? "kmgt".indexOf(m[2].toLowerCase()) + 1 : 0);
}

/** Neo4j 메모리 설정(힙, 페이지 캐시. 정하지 않은 값은 「기본값」)과 JVM이 실제로 쓰는 최대 힙, 페이지 캐시 바이트 */
async function neo4jMemory(s: Store): Promise<{ text: string; pageCacheBytes: number | null }> {
  const { rows } = await s.runRaw(
    "SHOW SETTINGS YIELD name, value WHERE name IN ['server.memory.heap.initial_size', 'server.memory.heap.max_size', 'server.memory.pagecache.size'] RETURN name, value ORDER BY name",
    {}, Infinity);
  const settings = rows.map((r) => `${String(r.name)} ${r.value === null || r.value === "" ? "기본값" : String(r.value)}`).join(", ");
  const heap = await s.runRaw(
    "CALL dbms.queryJmx('java.lang:type=Memory') YIELD attributes RETURN attributes.HeapMemoryUsage.value.properties.max AS max", {}, Infinity);
  const max = Number(heap.rows[0]?.max);
  const page = rows.find((r) => r.name === "server.memory.pagecache.size");
  return {
    text: `${settings}, 실제 최대 힙 ${max.toLocaleString("en-US")}바이트(${(max / 2 ** 30).toFixed(2)}GiB)`,
    pageCacheBytes: settingBytes(page?.value),
  };
}

export async function runBench(o: RunOptions): Promise<void> {
  const warmup = o.warmup ?? 20, n = o.n ?? 200;
  const QS = ALL_QS.filter((q) => (o.qs ?? ALL_QS).includes(q));
  if (!QS.length) throw new Error("잴 질문이 없다");
  mkdirSync(o.out, { recursive: true });
  const genMeta = readJson<{ seed: number; days: number; lineCount: number }>(join(o.gen, "meta.json"));
  const catalog = readJson<Catalog>(join(o.gen, "catalog.json"));
  const lines = readFileSync(join(o.gen, "lines.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Line);
  // 밤 줄은 그날 마지막 줄이다: N일 기간 = N번째 밤 줄까지
  const nights = lines.flatMap((l, i) => (l.kind === "night" ? [i] : []));
  const periods = o.days !== undefined
    ? [{ months: 0, days: o.days }]
    : (o.months ?? [3, 6, 9, 12]).map((m) => {
      if (!PERIOD_DAYS[m]) throw new Error(`기간은 3, 6, 9, 12달 중 하나다: ${m}`);
      return { months: m, days: PERIOD_DAYS[m] };
    });

  const stores = o.benches.map((b) => b.store.name);
  const samplesFile = join(o.out, "samples.jsonl");
  writeFileSync(samplesFile, "");
  let timingOn = false, timingDone = false;
  /** 시간 재기 뒤 처리는 한 번만 부른다 */
  const stopTiming = async (): Promise<void> => {
    if (!timingOn || timingDone) return;
    timingDone = true;
    await o.afterTiming?.();
  };
  const same: SameAnswer[] = [], res: Resource[] = [];
  const code: CodeLen[] = o.benches.flatMap((b) =>
    QS.map((q) => ({ store: b.store.name, q, ...codeLength(b.store.queryText(q), b.store.name === "neo4j" ? "//" : "--") })));
  const neo = o.benches.find((b) => b.store.name === "neo4j");
  const neoMem = neo ? await neo4jMemory(neo.store) : null;
  const meta: Meta = {
    seed: genMeta.seed, lineCount: genMeta.lineCount, genDays: genMeta.days, periods: [], stores,
    count: COUNT, warmup, n,
    machine: {
      cores: cpus().length, mhz: cpus()[0]?.speed ?? 0, memGiB: Math.round(totalmem() / 2 ** 30),
      os: `${osType()} ${release()}`, node: process.version,
    },
    neo4jMemory: neoMem?.text ?? null,
    neo4jPageCacheBytes: neoMem?.pageCacheBytes ?? null,
    neo4jFresh: !!neo?.fresh,
    docker: await readDockerInfo(),
    inContainer: existsSync("/.dockerenv"),
    cond: o.cond ?? "idle",
    qs: QS,
    sets: [],
    windows: [],
    loadStartMs: null,
    memSkippedForLoad: !!o.beforeTiming,
    swap: null,
    benchPeakRssKiB: process.resourceUsage().maxRSS,
  };
  const swap0 = readSwap();
  if (swap0) meta.swap = { inStart: swap0.swapIn, outStart: swap0.swapOut, inEnd: swap0.swapIn, outEnd: swap0.swapOut };
  /** 지금까지의 결과를 파일로 쓰고 보고서를 다시 만든다 */
  const flush = (): void => {
    const sw = readSwap();
    if (meta.swap && sw) { meta.swap.inEnd = sw.swapIn; meta.swap.outEnd = sw.swapOut; }
    meta.benchPeakRssKiB = process.resourceUsage().maxRSS;
    writeFileSync(join(o.out, "same-answer.json"), JSON.stringify(same, null, 2));
    writeFileSync(join(o.out, "resources.json"), JSON.stringify(res, null, 2));
    writeFileSync(join(o.out, "code-length.json"), JSON.stringify(code, null, 2));
    writeFileSync(join(o.out, "run-meta.json"), JSON.stringify(meta, null, 2));
    writeReport(o.out);
  };

  try {
    for (const { months, days } of periods) {
      if (days > nights.length) throw new Error(`기록이 ${nights.length}일뿐이라 ${days}일 기간을 자를 수 없다`);
      const cut = lines.slice(0, nights[days - 1] + 1);
      meta.periods.push({ months, days, lines: cut.length });
      log(`기간 ${months > 0 ? `${months}달` : `${days}일`}: ${cut.length.toLocaleString("en-US")}줄`);

      // 시작점: 세 저장소에 같은 것을 준다. 묶음마다 개수, 서로 다른 개수, 정답이 빈 답인 개수를 적는다(대체로 채운 묶음이 보이게)
      const or = oracleOf(cut, catalog); // pickParams와 같은 정답 계산기(같은 cut 배열이면 한 번만 만든다)
      const sets: { q: QName; depth: number | null; ps: Params[QName][] }[] = [];
      for (const q of QS) sets.push({ q, depth: null, ps: pickParams(q, cut, catalog, genMeta.seed, COUNT) });
      for (const [q, ds] of DEPTHS.filter(([q]) => QS.includes(q))) for (const d of ds) sets.push({ q, depth: d, ps: pickParams(q, cut, catalog, genMeta.seed, COUNT, d) });
      for (const { q, depth, ps } of sets) {
        meta.sets.push({
          months, q, depth, count: ps.length,
          distinct: new Set(ps.map((p) => JSON.stringify(p))).size,
          empty: ps.filter((p) => !filled(q, or.ask(q, p as never) as Answers[QName])).length,
        });
      }
      const usable = sets.filter((x) => x.ps.length);

      // 넣기: 넣는 시간과 디스크
      for (const b of o.benches) {
        if (b.fresh) await b.fresh();
        const { ms } = await b.store.load(cut, catalog);
        const { diskBytes } = await b.store.size();
        res.push({ store: b.store.name, months, loadMs: ms, diskBytes, mem: null, baseMem: null });
        log(`  ${b.store.name} 넣기 ${(ms / 1000).toFixed(1)}초, 디스크 ${(diskBytes / 2 ** 20).toFixed(1)}MiB`);
      }

      // 같은 답 검사: 잴 시작점 모두를 정답 계산기와 비교한다
      const mismatches: Mismatch[] = [];
      let checked = 0;
      for (const b of o.benches) {
        for (const { q, depth, ps } of usable) {
          for (const p of ps) {
            checked++;
            const want = or.ask(q, p as never) as Answers[QName];
            let got: unknown;
            try { got = (await ask(b.store, q, p as never)).answer; } catch (e) { got = { error: String(e) }; }
            if (!sameAnswer(q, want, got as Answers[QName])) mismatches.push({ store: b.store.name, q, depth, params: p, want, got });
          }
        }
      }
      same.push({ months, days, ok: !mismatches.length, stores, checked, mismatches });
      log(`  같은 답 검사 ${checked}번, 다름 ${mismatches.length}`);
      if (mismatches.length) { flush(); continue; }

      // 시간: 저장소마다 3번, 반복마다 다시 연다
      let emptyMem: { anonBytes: number; fileBytes: number } | null = null;
      for (const [bi, b] of o.benches.entries()) {
        for (const trial of [1, 2, 3] as const) {
          await b.store.reopen();
          if (!timingOn) { timingOn = true; await o.beforeTiming?.(); meta.loadStartMs = o.loadStartMs?.() ?? null; }
          const startMs = Date.now();
          // 빈 질문을 질문 앞(저장소를 막 다시 연 뒤)과 뒤(질문으로 데워진 뒤) 두 번 잰다
          const ping = async (q: "ping" | "ping-after"): Promise<void> => {
            const pr = await timePing(b.store, { warmup, n });
            appendFileSync(samplesFile, pr.ms.map((ms, i) => JSON.stringify({ store: b.store.name, q, months, depth: null, trial, ms, innerMs: pr.innerMs[i] ?? null } satisfies Sample)).join("\n") + "\n");
          };
          await ping("ping");
          for (const { q, depth, ps } of usable) {
            const r = await timeQuestion(b.store, q, ps, { warmup, n });
            const out: Sample[] = r.ms.map((ms, i) => ({ store: b.store.name, q, months, depth, trial, ms, innerMs: r.innerMs[i] ?? null }));
            appendFileSync(samplesFile, out.map((x) => JSON.stringify(x)).join("\n") + "\n");
          }
          await ping("ping-after");
          meta.windows!.push({ store: b.store.name, months, trial, startMs, endMs: Date.now() });
          log(`  ${b.store.name} ${trial}번째 끝`);
        }
        // 마지막 저장소의 마지막 회까지 재면 부하를 끈다(메모리는 그 뒤에 잰다)
        if (bi === o.benches.length - 1 && months === periods[periods.length - 1].months) await stopTiming();
        // 메모리: 시간을 잰 뒤. 부하를 건 실행에서는 재지 않는다(메모리 컨테이너가 부하와 겹치지 않게)
        if (o.beforeTiming) continue;
        const row = res.find((x) => x.store === b.store.name && x.months === months)!;
        // 메모리 재기가 실패해도 시간 잰 결과는 남긴다: 오류를 적고 null로 둔다
        try {
          if (b.file) {
            const env = memEnv();
            if (!env) continue; // 측정 컨테이너 설정이 없으면 SQLite 메모리는 null(보고서 「—」)
            const jobs = usable.filter((x) => x.depth === null).map(({ q, ps }) => {
              const text = b.store.queryText(q);
              return { text, params: ps.map((p) => usedParams(text, p)) };
            });
            // 그 파일의 깨끗한 OS 캐시를 버려, 질문을 돌며 읽은 만큼만 파일 캐시로 잡히게 한다
            await execCmd("dd", evictCacheArgs(b.file));
            row.mem = await sqliteMemContainer({ ...env, file: b.file, jobs });
            emptyMem ??= await sqliteMemContainer({ ...env, file: null, jobs: [] }); // 빈 컨테이너는 기간마다 한 번만
            row.baseMem = emptyMem;
          } else if (b.container) {
            row.mem = await containerMem(b.container);
          }
        } catch (e) { log(`  ${b.store.name} 메모리를 재지 못했다(null로 둔다): ${String(e)}`); }
      }
      flush();
    }
  } finally {
    // 도중에 멈춰도 그때까지의 결과(지금 기간의 넣는 시간·디스크·같은 답 포함)와 보고서를 남긴다
    try { flush(); } catch (e) { console.error("결과 파일을 쓰지 못했다:", e); }
    try { await stopTiming(); } catch (e) { console.error("시간 재기 뒤 처리를 하지 못했다:", e); }
    for (const b of o.benches) await b.store.close();
  }
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const num = (name: string): number | undefined => {
  const v = arg(name);
  if (v === undefined) return undefined;
  if (!/^\d+$/.test(v)) throw new Error(`--${name}은 정수다: ${v}`);
  return Number(v);
};

async function main(): Promise<void> {
  const gen = arg("gen"), out = arg("out");
  if (!gen || !out) {
    console.error("사용법: run.ts --gen <생성 폴더> --out <폴더> [--stores events,graph-sqlite,neo4j] [--months 3,6,9,12] [--days N] [--warmup 20] [--n 200] [--neo4j-fresh] [--cond idle] [--qs A,B,H] [--load]");
    process.exit(1);
  }
  mkdirSync(out, { recursive: true });
  const benches = (arg("stores") ?? "events,graph-sqlite,neo4j").split(",").map((name): Bench => {
    switch (name as StoreName) {
      case "events": { const file = join(out, "events.db"); return { store: eventsStore(file), file }; }
      case "graph-sqlite": { const file = join(out, "graph-sqlite.db"); return { store: graphSqliteStore(file), file }; }
      case "neo4j": {
        const store = neo4jStore(process.env.GRAPHDB_BENCH_NEO4J ?? "bolt://127.0.0.1:7687", NEO4J_CONTAINER);
        // 컨테이너 자료를 지우므로 --neo4j-fresh를 줄 때만 기간마다 새 저장소로 되돌린다
        return { store, container: NEO4J_CONTAINER, fresh: process.argv.includes("--neo4j-fresh") ? () => store.fresh() : undefined };
      }
      default: throw new Error(`모르는 저장소: ${name}`);
    }
  });
  const months = arg("months")?.split(",").map(Number);
  const qs = arg("qs")?.split(",").map((q) => {
    if (!ALL_QS.includes(q as QName)) throw new Error(`--qs는 A~H를 쉼표로 이은 것이다: ${q}`);
    return q as QName;
  });
  let load: ReturnType<typeof loadControl> | undefined;
  if (process.argv.includes("--load")) {
    const container = process.env.GRAPHDB_BENCH_LOAD_CONTAINER;
    if (!container) throw new Error("--load에는 환경변수 GRAPHDB_BENCH_LOAD_CONTAINER(부하 컨테이너 이름)가 필요하다");
    load = loadControl(container, out);
  }
  await runBench({
    gen, out, benches, months, days: num("days"), warmup: num("warmup"), n: num("n"), cond: arg("cond") ?? (load ? "yolo" : undefined), qs,
    beforeTiming: load?.start, afterTiming: load?.stop, loadStartMs: load?.loadStartMs,
  });
  log(`보고서: ${join(out, "report.md")}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e: unknown) => { console.error(e); process.exit(1); });
}
