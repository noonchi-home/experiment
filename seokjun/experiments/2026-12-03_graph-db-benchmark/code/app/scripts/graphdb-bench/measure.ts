/**
 * 시간 재기(설계 7.2절)와 자원 재기.
 * - 같은 질문을 시작점을 돌려 가며 던진다. 처음 warmup번은 버리고 다음 n번을 잰다.
 * - 잰 시간은 로봇 쪽에서 묻고 답(toAnswer까지)을 받기까지다. Neo4j는 스스로 알려 주는 안쪽 시간도 따로 적는다.
 * - 메모리: 세 저장소 모두 컨테이너의 cgroup memory.stat. 2판 cgroup은 anon(프로그램 메모리)·file(파일 캐시), 1판 cgroup은 rss(프로그램)·cache(파일 캐시)다.
 *   SQLite는 파일만 연 측정 컨테이너를 따로 띄워 잰다.
 */
import { execFile } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { DAY_QUESTIONS, type Params, type QName } from "./questions";
import type { Exec } from "./stores/neo4j";
import { ask, paramsOf, type Store, type StoreName } from "./stores/store";

/** q가 "ping"인 줄은 질문보다 먼저 잰 빈 질문(왕복 비용만), "ping-after"는 질문을 다 잰 뒤 다시 잰 빈 질문이다 */
export interface Sample { store: StoreName; q: QName | "ping" | "ping-after"; months: number; depth: number | null; trial: 1 | 2 | 3; ms: number; innerMs: number | null }

/** 시간 예산: 낮 질문(A, B, H) 50밀리초, 밤 질문 1분 */
export const BUDGET_MS = Object.fromEntries(
  (["A", "B", "C", "D", "E", "F", "G", "H"] as QName[]).map((q) => [q, DAY_QUESTIONS.includes(q) ? 50 : 60_000]),
) as Record<QName, number>;

export async function timeQuestion<Q extends QName>(
  s: Store, q: Q, ps: Params[Q][], o: { warmup: number; n: number } = { warmup: 20, n: 200 },
): Promise<{ ms: number[]; innerMs: number[] }> {
  if (!ps.length) throw new Error(`${q}: 시작점이 없다`);
  const ms: number[] = [], innerMs: number[] = [];
  for (let i = 0; i < o.warmup + o.n; i++) {
    const p = ps[i % ps.length];
    const t0 = performance.now();
    const r = await ask(s, q, p);
    const t = performance.now() - t0;
    if (i < o.warmup) continue;
    ms.push(t);
    if (r.innerMs !== undefined) innerMs.push(r.innerMs);
  }
  return { ms, innerMs };
}

/** 빈 질문: 저장소가 하는 일 없이 왕복만 하는 질문 */
export const PING: Record<StoreName, string> = { events: "SELECT 1", "graph-sqlite": "SELECT 1", neo4j: "RETURN 1" };

/** 빈 질문 시간 재기: timeQuestion과 같은 방법(처음 warmup번 버리고 n번)이고 시작점이 없다 */
export async function timePing(s: Store, o: { warmup: number; n: number } = { warmup: 20, n: 200 }): Promise<{ ms: number[]; innerMs: number[] }> {
  const ms: number[] = [], innerMs: number[] = [];
  for (let i = 0; i < o.warmup + o.n; i++) {
    const t0 = performance.now();
    const r = await s.runRaw(PING[s.name], {}, Infinity);
    const t = performance.now() - t0;
    if (i < o.warmup) continue;
    ms.push(t);
    if (r.innerMs !== undefined) innerMs.push(r.innerMs);
  }
  return { ms, innerMs };
}

/** 정렬한 값에서 비율 f의 값(선형 보간: 위치 f × (개수 - 1)) */
function quantile(sorted: number[], f: number): number {
  const x = f * (sorted.length - 1), i = Math.floor(x);
  return i + 1 < sorted.length ? sorted[i] + (sorted[i + 1] - sorted[i]) * (x - i) : sorted[i];
}

export function summarize(ms: number[]): { median: number; p95: number; min: number; max: number } {
  if (!ms.length) throw new Error("잰 값이 없다");
  const s = [...ms].sort((a, b) => a - b);
  return { median: quantile(s, 0.5), p95: quantile(s, 0.95), min: s[0], max: s[s.length - 1] };
}

/**
 * 질문 글 길이: 설명(SQL은 `--`, Cypher는 `//`부터 줄 끝)을 지우고, 줄마다 앞뒤 빈칸을 자르고 빈칸 여러 개를 하나로 줄인 뒤
 * 빈 줄이 아닌 줄 수와 그 줄들의 글자 수(줄바꿈은 세지 않는다).
 */
export function codeLength(text: string, comment: "--" | "//"): { lines: number; chars: number } {
  const lines = text.split("\n")
    .map((l) => { const i = l.indexOf(comment); return (i >= 0 ? l.slice(0, i) : l).trim().replace(/\s+/g, " "); })
    .filter((l) => l.length > 0);
  return { lines: lines.length, chars: lines.reduce((n, l) => n + l.length, 0) };
}

/** 질문 글에 나오는 $이름의 매개변수만(가·나 저장소의 runRaw와 같다) */
export function usedParams(text: string, p: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(paramsOf(p)).filter(([k]) => new RegExp(`\\$${k}\\b`).test(text)));
}

/**
 * cgroup memory.stat에서 읽은 메모리. cgroup: 어느 판의 파일을 읽었나(2판은 anon·file, 1판은 rss·cache).
 * swapBytes: 1판 memory.stat의 swap 줄(2판은 이 파일에 없어 null)
 */
export interface MemStat { anonBytes: number; fileBytes: number; cgroup: 1 | 2; swapBytes: number | null }

/** memory.stat 글 → 메모리. 2판(anon·file)이면 2판, 아니면 1판(rss·cache). 1판 rss에는 rss_huge가 이미 들어 있다 */
export function parseMemoryStat(text: string): MemStat {
  const find = (key: string): number | null => {
    const m = new RegExp(`^${key} (\\d+)$`, "m").exec(text);
    return m ? Number(m[1]) : null;
  };
  const need = (key: string): number => {
    const v = find(key);
    if (v === null) throw new Error(`memory.stat에 ${key} 줄이 없다`);
    return v;
  };
  if (find("anon") !== null) return { anonBytes: need("anon"), fileBytes: need("file"), cgroup: 2, swapBytes: null };
  return { anonBytes: need("rss"), fileBytes: need("cache"), cgroup: 1, swapBytes: find("swap") };
}

/** 명령 하나를 돌려 표준 출력을 받는다(시험에서 바꿔 끼운다) */
const dockerExec: Exec = (cmd, args) => promisify(execFile)(cmd, args);
const stdoutOf = (r: unknown): string => String((r as { stdout?: unknown } | undefined)?.stdout ?? "");

/** 컨테이너 안에서 memory.stat을 읽는 셸 글: 2판 위치가 없으면 1판 위치 */
export const MEMORY_STAT_CMD = "cat /sys/fs/cgroup/memory.stat 2>/dev/null || cat /sys/fs/cgroup/memory/memory.stat";

/** 컨테이너의 메모리: 컨테이너 안에서 cgroup memory.stat을 읽는다 */
export async function containerMem(container: string, exec: Exec = dockerExec): Promise<MemStat> {
  return parseMemoryStat(stdoutOf(await exec("docker", ["exec", container, "sh", "-c", MEMORY_STAT_CMD])));
}

/** `dd`에 주는 인자: 그 파일의 깨끗한 OS 파일 캐시를 버린다 */
export const evictCacheArgs = (file: string): string[] => ["if=" + file, "iflag=nocache", "count=0"];

/**
 * 메모리 재는 컨테이너 안에서 도는 글: 질문 목록 파일({file, jobs})을 읽고, file이 있으면 읽기 전용으로 열어
 * 질문마다 시작점을 한 번씩 돌린 뒤(file이 null이면 아무것도 열지 않고) `ready`를 찍고 기다린다.
 */
const MEM_CHILD = `
const { DatabaseSync } = require("node:sqlite");
const { file, jobs } = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
if (file) {
  const db = new DatabaseSync(file, { readOnly: true });
  for (const { text, params } of jobs) { const st = db.prepare(text); for (const p of params) st.all(p); }
}
console.log("ready");
setInterval(() => {}, 1 << 30);`;

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** 메모리 재는 컨테이너가 준비될 때까지 기다리는 한도: 밤 질문을 모두 돌리므로 길게 준다 */
const MEM_READY_MS = 20 * 60_000;

/**
 * SQLite 저장소 메모리: 측정 이미지로 새 컨테이너를 띄워(실행 폴더가 든 볼륨을 같은 경로에 붙인다) 파일을 열고 질문을 돈 뒤
 * 컨테이너 메모리를 읽는다. file이 null이면 아무것도 열지 않은 빈 컨테이너다. 질문 목록은 볼륨 안 임시 파일로 넘기고 끝나면 지운다.
 */
export async function sqliteMemContainer(
  o: { image: string; volume: string; mountAt: string; file: string | null; jobs: { text: string; params: Record<string, unknown>[] }[] },
  exec: Exec = dockerExec,
): Promise<MemStat> {
  const name = `noonchi-mem-${process.pid}-${Date.now()}`;
  const jobsFile = `${o.mountAt}/.mem-jobs-${name}.json`;
  writeFileSync(jobsFile, JSON.stringify({ file: o.file, jobs: o.jobs }));
  try {
    // --rm을 쓰지 않는다: 도중에 죽어도 로그가 남게 하고, 아래 finally에서 지운다
    await exec("docker", ["run", "-d", "--name", name, "-v", `${o.volume}:${o.mountAt}`, o.image, "node", "--no-warnings", "-e", MEM_CHILD, jobsFile]);
    const deadline = Date.now() + MEM_READY_MS;
    try {
      while (!stdoutOf(await exec("docker", ["logs", name])).includes("ready")) {
        if (Date.now() > deadline) throw new Error("메모리 재는 컨테이너가 20분 안에 준비되지 않았다");
        const running = stdoutOf(await exec("docker", ["inspect", "-f", "{{.State.Running}}", name])).trim();
        if (running === "false") throw new Error("메모리 재는 컨테이너가 준비 전에 멈췄다");
        await sleep(500);
      }
    } catch (e) {
      // 실패 원인을 알 수 있게 컨테이너 로그 끝 20줄을 오류에 붙인다
      let tail = "";
      try { tail = stdoutOf(await exec("docker", ["logs", "--tail", "20", name])).trim(); } catch { /* 로그를 못 읽으면 붙이지 않는다 */ }
      throw new Error(`${e instanceof Error ? e.message : String(e)}${tail ? `\n--- 컨테이너 로그 끝 20줄 ---\n${tail}` : ""}`);
    }
    return await containerMem(name, exec);
  } finally {
    try { await exec("docker", ["rm", "-f", name]); } catch (e) { console.error("메모리 재는 컨테이너를 지우지 못했다:", e); }
    rmSync(jobsFile, { force: true });
  }
}
