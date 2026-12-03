/**
 * 종합 보고서 한 장: 실행 폴더 여럿(씨앗 1·2·3, YOLO, Neo4j 메모리 내려 보기)을 모아 표 여섯 개로 쓴다.
 *   npx tsx scripts/graphdb-bench/summary.ts --runs seed1=<폴더>,seed2=<폴더>,yolo=<폴더>,neo4j-2g-1g=<폴더>,… --out <파일>
 * 실행 이름: seed1·seed2·seed3(한가한 때. seed1은 12달 값을 쓴다), yolo, 「neo4j-」로 시작하는 이름(메모리 내려 보기. 준 순서대로, 첫 번째가 기준).
 * 없거나 못 읽는 실행은 「재지 않음」으로 적는다. 보고서에는 컴퓨터 경로를 적지 않는다.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { QName } from "./questions";
import type { StoreName } from "./stores/store";
import { BUDGET_MS, summarize, type Sample } from "./measure";
import { fmt, loadCpuText, mib, Q_NAME, QS, readLoadLines, type Meta, type Resource } from "./report";

const NOT_MEASURED = "재지 않음";
const STORES: StoreName[] = ["events", "graph-sqlite", "neo4j"];
const STORE_LABEL: Record<StoreName, string> = { events: "가 (기록 표)", "graph-sqlite": "나 (SQLite 점·선 표)", neo4j: "다 (Neo4j)" };
const DAY_QS: QName[] = ["A", "B", "H"];
const MAIN_MONTHS = 12;

export interface RunRef { name: string; dir: string }
interface Loaded { samples: Sample[]; meta: Meta | null; res: Resource[]; dir: string }

const readJsonOr = <T>(f: string, fallback: T): T => {
  try { return JSON.parse(readFileSync(f, "utf8")) as T; } catch { return fallback; }
};
/** 실행 폴더 읽기. 폴더나 시간 파일이 없으면 null */
function load(run: RunRef | undefined): Loaded | null {
  if (!run || !existsSync(join(run.dir, "samples.jsonl"))) return null;
  const samples: Sample[] = [];
  for (const l of readFileSync(join(run.dir, "samples.jsonl"), "utf8").split("\n")) {
    try { if (l.trim()) samples.push(JSON.parse(l) as Sample); } catch { /* 건너뜀 */ }
  }
  if (!samples.length) return null;
  return { samples, meta: readJsonOr<Meta | null>(join(run.dir, "run-meta.json"), null), res: readJsonOr<Resource[]>(join(run.dir, "resources.json"), []), dir: run.dir };
}

/** 12달(없으면 가장 긴 기간)의 질문 값(깊이 묶음 아닌 것) */
function values(r: Loaded, store: StoreName, q: QName | "ping" | "ping-after"): number[] {
  const mainMonths = r.samples.some((s) => s.months === MAIN_MONTHS) ? MAIN_MONTHS : Math.max(...r.samples.map((s) => s.months));
  return r.samples.filter((s) => s.store === store && s.q === q && s.months === mainMonths && s.depth === null).map((s) => s.ms);
}
const median = (xs: number[]): number | null => (xs.length ? summarize(xs).median : null);
const table = (head: string[], rows: string[][]): string[] => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)];

export function buildSummary(runs: RunRef[]): string {
  const by = (name: string): Loaded | null => load(runs.find((r) => r.name === name));
  const seeds = ["seed1", "seed2", "seed3"].map((n) => ({ name: n, run: by(n) }));
  const seed1 = seeds[0].run;
  const yolo = by("yolo");
  const sweep = runs.filter((r) => r.name.startsWith("neo4j-")).map((r) => ({ name: r.name, run: load(r) }));
  const out: string[] = ["# 그래프 DB 비교: 종합 보고서", ""];

  // 1. 조건
  const meta = [seed1, ...seeds.slice(1).map((s) => s.run)].find((r) => r?.meta)?.meta ?? null;
  out.push("## 1. 조건", "");
  out.push(meta?.docker
    ? `- Docker: CPU ${meta.docker.cpus}개, 메모리 ${(meta.docker.memBytes / 2 ** 30).toFixed(1)}GiB, 서버 ${meta.docker.serverVersion}. 측정 코드는 ${meta.inContainer ? "컨테이너 안" : "컨테이너 밖"}에서 돌았다.`
    : `- Docker: ${NOT_MEASURED}(조건을 읽지 못했다)`);
  out.push("- 이미지: 측정 컨테이너 `node:22.15.0-bookworm-slim`(로봇 서버 이미지와 같음), Neo4j `neo4j:5.26`.");
  if (meta) out.push(`- 기록: 만든 기록 ${meta.genDays}일 ${meta.lineCount.toLocaleString("en-US")}줄. 시작점 ${meta.count}개, 연습 ${meta.warmup}번, ${meta.n}번, 3회.`);
  out.push("- **이 노트북 숫자는 실제 서버 숫자가 아니다.** 같은 노트북에서 저장소끼리 견준 값이고, 서로 견주는 데만 쓴다.", "");

  // 2. 빈 질문
  out.push("## 2. 빈 질문 가운데 값 (밀리초, 12달): 질문 뒤에 잰 값 (괄호 = 질문 앞에 잰 값)", "");
  out.push(...table(["실행", ...STORES.map((s) => STORE_LABEL[s])], runs.map((ref) => {
    const r = load(ref);
    return [ref.name, ...STORES.map((s) => {
      const before = r ? median(values(r, s, "ping")) : null, after = r ? median(values(r, s, "ping-after")) : null;
      if (before === null && after === null) return NOT_MEASURED;
      return `${after === null ? "—" : fmt(after)} (앞 ${before === null ? "—" : fmt(before)})`;
    })];
  })));
  if (!runs.length) out.push(`- ${NOT_MEASURED}`);
  out.push("");

  // 3. 씨앗별
  out.push("## 3. 씨앗별 12달 가운데 값 (밀리초) — 씨앗 1 / 2 / 3, 흔들린 폭 = 가장 큰 값 ÷ 가장 작은 값", "");
  const qsOf = (r: Loaded | null): QName[] => QS.filter((q) => r?.samples.some((s) => s.q === q));
  const seedQs = QS.filter((q) => seeds.some((s) => qsOf(s.run).includes(q)));
  if (!seedQs.length) out.push(`- ${NOT_MEASURED}`);
  else {
    out.push(...table(["질문", ...STORES.map((s) => STORE_LABEL[s])], seedQs.map((q) => [`${q} ${Q_NAME[q]}`, ...STORES.map((s) => {
      const ms = seeds.map((x) => (x.run ? median(values(x.run, s, q)) : null));
      const got = ms.filter((m): m is number => m !== null);
      if (!got.length) return NOT_MEASURED;
      const spread = got.length > 1 ? ` (×${(Math.max(...got) / Math.min(...got)).toFixed(1)})` : "";
      return ms.map((m) => (m === null ? NOT_MEASURED : fmt(m))).join(" / ") + spread;
    })])));
  }
  out.push("");

  // 4. 한가할 때 vs YOLO
  out.push("## 4. 낮 질문(A·B·H): 한가할 때 vs YOLO 돌 때 (가운데 값 / 느린 쪽 5%, 예산 안 비율)", "");
  const cell = (r: Loaded | null, s: StoreName, q: QName): string => {
    const xs = r ? values(r, s, q) : [];
    if (!xs.length) return NOT_MEASURED;
    const sm = summarize(xs);
    return `${fmt(sm.median)} / ${fmt(sm.p95)}, ${((100 * xs.filter((x) => x <= BUDGET_MS[q]).length) / xs.length).toFixed(1)}%`;
  };
  if (!seed1 && !yolo) out.push(`- ${NOT_MEASURED}`);
  else {
    out.push(...table(["질문", "조건", ...STORES.map((s) => STORE_LABEL[s])], DAY_QS.flatMap((q) => [
      [q, "한가할 때", ...STORES.map((s) => cell(seed1, s, q))],
      [q, "YOLO", ...STORES.map((s) => cell(yolo, s, q))],
    ])));
  }
  const ll = yolo ? readLoadLines(yolo.dir) : [];
  const full = ll.filter((l) => !l.partial);
  out.push("", ll.length && full.length
    ? `- 부하: 초당 ${Math.round(summarize(full.map((l) => l.frames!)).median)}장(가운데 값), 장당 ${fmt(summarize(ll.map((l) => l.medianMs!)).median)}밀리초(가운데 값)${loadCpuText(ll)}.`
    : `- 부하: ${NOT_MEASURED}`, "");

  // 5. Neo4j 메모리 내려 보기
  out.push("## 5. Neo4j 메모리 내려 보기 (8개 질문 가운데 값 밀리초, 괄호 = 첫 설정 대비 몇 배)", "");
  const sweepRuns = sweep.filter((s) => s.run);
  if (!sweepRuns.length) out.push(`- ${NOT_MEASURED}`);
  else {
    const base = sweepRuns[0].run!;
    out.push(`- 기준: ${sweepRuns[0].name}`, "");
    out.push(...table(["설정 (힙-페이지 캐시)", ...QS], sweep.map(({ name, run }) => [name, ...QS.map((q) => {
      if (!run) return NOT_MEASURED;
      const m = median(values(run, "neo4j", q)), b = median(values(base, "neo4j", q));
      return m === null ? "—" : `${fmt(m)}${b ? ` (×${(m / b).toFixed(1)})` : ""}`;
    })])));
  }
  out.push("");

  // 6. 메모리
  out.push("## 6. 메모리 (같은 자: 컨테이너 cgroup memory.stat의 프로그램(2판 anon, 1판 rss) · 파일 캐시(2판 file, 1판 cache), MiB = 2^20바이트. Neo4j 파일 캐시는 컨테이너를 마지막으로 다시 켠 뒤 처음 읽힌 쪽만 센다)", "");
  const memRows: string[][] = [];
  const memOf = (name: string, r: Loaded | null, store: StoreName): string[] => {
    const x = r?.res.find((y) => y.store === store && y.months === MAIN_MONTHS) ?? r?.res.filter((y) => y.store === store).at(-1);
    if (!x?.mem) return [name, STORE_LABEL[store], NOT_MEASURED];
    const sub = x.baseMem ? ` (빈 컨테이너 빼면 ${mib(x.mem.anonBytes - x.baseMem.anonBytes)} · ${mib(x.mem.fileBytes - x.baseMem.fileBytes)})` : "";
    return [name, STORE_LABEL[store], `프로그램 ${mib(x.mem.anonBytes)} · 파일 캐시 ${mib(x.mem.fileBytes)}${sub}${x.mem.cgroup ? ` [cgroup ${x.mem.cgroup}판]` : ""}`];
  };
  for (const s of STORES) memRows.push(memOf("seed1", seed1, s));
  for (const { name, run } of sweep) memRows.push(memOf(name, run, "neo4j"));
  out.push(...table(["실행", "저장소", "메모리"], memRows), "");
  return out.join("\n");
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const spec = arg("runs"), out = arg("out");
  if (!spec || !out) { console.error("사용법: summary.ts --runs 이름=폴더,이름=폴더,… --out <파일>"); process.exit(1); }
  const runs = spec.split(",").filter(Boolean).map((p) => {
    const i = p.indexOf("=");
    if (i < 1) throw new Error(`--runs 항목은 이름=폴더다: ${p}`);
    return { name: p.slice(0, i), dir: p.slice(i + 1) };
  });
  writeFileSync(out, buildSummary(runs));
  console.log(`종합 보고서: ${out}`);
}
