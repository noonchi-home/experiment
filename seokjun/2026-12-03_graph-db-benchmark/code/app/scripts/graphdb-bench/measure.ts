/**
 * 시간 재기(설계 7.2절)와 자원 재기.
 * - 같은 질문을 시작점을 돌려 가며 던진다. 처음 warmup번은 버리고 다음 n번을 잰다.
 * - 잰 시간은 로봇 쪽에서 묻고 답(toAnswer까지)을 받기까지다. Neo4j는 스스로 알려 주는 안쪽 시간도 따로 적는다.
 * - 메모리: SQLite는 그 저장소 파일만 연 별도 프로세스의 rss, Neo4j는 `docker stats --no-stream`.
 */
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { DAY_QUESTIONS, type Params, type QName } from "./questions";
import { ask, paramsOf, type Store, type StoreName } from "./stores/store";

/** q가 "ping"인 줄은 빈 질문(왕복 비용만) 잰 값이다 */
export interface Sample { store: StoreName; q: QName | "ping"; months: number; depth: number | null; trial: 1 | 2 | 3; ms: number; innerMs: number | null }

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

/** 메모리 재는 별도 프로세스: 표준 입력으로 {file, jobs}를 받아, 파일을 읽기 전용으로 열고 질문마다 시작점을 한 번씩 돌린 뒤 rss를 낸다 */
const MEM_CHILD = `
const { DatabaseSync } = require("node:sqlite");
let input = "";
process.stdin.setEncoding("utf8").on("data", (d) => { input += d; }).on("end", () => {
  const { file, jobs } = JSON.parse(input);
  input = "";
  const base = process.memoryUsage().rss;
  const db = new DatabaseSync(file, { readOnly: true });
  for (const { text, params } of jobs) { const st = db.prepare(text); for (const p of params) st.all(p); }
  process.stdout.write(JSON.stringify({ base, rss: process.memoryUsage().rss }));
  db.close();
});`;

/** SQLite 저장소 메모리: rssBytes는 질문을 돈 뒤, baseBytes는 파일을 열기 전(빈 node 프로세스) */
export function sqliteRss(file: string, jobs: { text: string; params: Record<string, unknown>[] }[]): Promise<{ rssBytes: number; baseBytes: number }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--no-warnings", "-e", MEM_CHILD], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    child.stdout.setEncoding("utf8").on("data", (d: string) => { out += d; });
    child.stderr.setEncoding("utf8").on("data", (d: string) => { err += d; });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(err || `메모리 재는 프로세스가 ${code}로 끝났다`));
      try {
        const { base, rss } = JSON.parse(out) as { base: number; rss: number };
        resolve({ rssBytes: rss, baseBytes: base });
      } catch (e) {
        reject(new Error(`메모리 재는 프로세스의 출력을 읽지 못했다: ${String(e)} / ${out.slice(0, 200)}`));
      }
    });
    child.stdin.end(JSON.stringify({ file, jobs }));
  });
}

const UNITS: Record<string, number> = { B: 1, KIB: 2 ** 10, MIB: 2 ** 20, GIB: 2 ** 30, TIB: 2 ** 40, KB: 1e3, MB: 1e6, GB: 1e9 };
/** 「434.5MiB / 7.604GiB」 → 앞 값의 바이트 */
export function parseDockerMem(s: string): number {
  const m = /^\s*([\d.]+)\s*([A-Za-z]+)/.exec(s);
  const unit = m && UNITS[m[2].toUpperCase()];
  if (!m || !unit) throw new Error(`docker stats 메모리 값을 읽지 못했다: ${s}`);
  return Math.round(Number(m[1]) * unit);
}

/** Neo4j 컨테이너 메모리(`docker stats --no-stream`) */
export async function dockerMem(container: string): Promise<number> {
  const { stdout } = await promisify(execFile)("docker", ["stats", "--no-stream", "--format", "{{.MemUsage}}", container]);
  return parseDockerMem(stdout);
}
