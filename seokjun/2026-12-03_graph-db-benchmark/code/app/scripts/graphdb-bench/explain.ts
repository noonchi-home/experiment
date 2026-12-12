/**
 * 질문마다 저장소가 어떻게 답을 찾는지(실행 계획) 적는다. 이미 넣어 둔 저장소를 그대로 읽고, 다시 넣지 않는다.
 *   npx tsx scripts/graphdb-bench/explain.ts --gen <생성 폴더> --out <실행 폴더> [--months 12]
 * - SQLite 둘(가 events.db, 나 graph-sqlite.db): 실행 폴더의 파일을 읽기 전용으로 열어 `EXPLAIN QUERY PLAN <질문 글>`.
 * - Neo4j(다): 지금 들어 있는 자료에 `PROFILE <질문 글>`: 연산자 이름·행 수·db hits 표.
 * 시작점은 run.ts와 같다: 기록을 같은 기간으로 자르고 pickParams(q, 자른 기록, 목록, 씨앗, 20)의 첫 시작점.
 * 결과는 실행 폴더의 plans.md. 저장소에 아직 자료가 없으면 그 저장소 칸에 못 읽었다고 적는다.
 * seed1 실행 직후에 돌린다(그 뒤 다른 실행이 Neo4j에 자료를 덮어쓰면 계획이 그 자료의 것이 된다).
 * 시작 전에 Neo4j의 Record 점 수가 이 기간의 기록 줄 수와 같은지 보고, plans.md 머리에 적는다. 다르면 큰 소리로 경고한다.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import neo4j, { type ProfiledPlan } from "neo4j-driver";
import type { Catalog } from "./catalog";
import { usedParams } from "./measure";
import { pickParams } from "./params";
import type { QName } from "./questions";
import type { Line } from "./records";
import { QS, Q_NAME } from "./report";
import { PERIOD_DAYS } from "./run";
import { eventsStore } from "./stores/events";
import { graphSqliteStore } from "./stores/graph-sqlite";
import { neo4jStore } from "./stores/neo4j";
import { paramsOf, type Store } from "./stores/store";

const readJson = <T>(f: string): T => JSON.parse(readFileSync(f, "utf8")) as T;
const num = (v: unknown): number => (neo4j.isInt(v) ? v.toNumber() : Number(v ?? 0));

/** Neo4j 실행 계획 나무를 들여쓴 표 줄로 펼친다 */
function profileRows(p: ProfiledPlan, depth = 0): string[] {
  const rows = [`| ${"· ".repeat(depth)}${p.operatorType} | ${num(p.rows ?? p.arguments.Rows)} | ${num(p.dbHits ?? p.arguments.DbHits)} |`];
  for (const c of p.children) rows.push(...profileRows(c, depth + 1));
  return rows;
}

/** SQLite 질문 글의 실행 계획(읽기 전용으로 연다) */
function sqlitePlan(file: string, store: Store, q: QName, p: object): string {
  if (!existsSync(file)) return "저장소 파일이 없어 못 읽었다.";
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const text = store.queryText(q);
    const rows = db.prepare(`EXPLAIN QUERY PLAN ${text}`).all(usedParams(text, paramsOf(p)) as Record<string, string | number | null>) as { detail: string }[];
    return ["```", ...rows.map((r) => r.detail), "```"].join("\n");
  } finally { db.close(); }
}

/** Neo4j에 든 Record 점 수. 못 읽으면 null */
async function neo4jRecordCount(url: string): Promise<number | null> {
  const driver = neo4j.driver(url);
  const s = driver.session();
  try {
    const r = await s.run("MATCH (n:Record) RETURN count(n) AS n");
    return num(r.records[0]?.get("n"));
  } catch { return null; } finally { await s.close(); await driver.close(); }
}

/** Neo4j 질문 글의 PROFILE */
async function neo4jProfile(url: string, store: Store, q: QName, p: object): Promise<string> {
  const driver = neo4j.driver(url);
  const s = driver.session();
  try {
    const params = Object.fromEntries(Object.entries(paramsOf(p)).filter(([, v]) => v !== null && v !== undefined)
      .map(([k, v]) => [k, typeof v === "number" && Number.isInteger(v) ? neo4j.int(v) : v]));
    const { summary } = await s.run(`PROFILE ${store.queryText(q)}`, params);
    return summary.profile ? ["| 연산자 | 행 수 | db hits |", "|---|---|---|", ...profileRows(summary.profile)].join("\n") : "실행 계획이 오지 않았다.";
  } catch (e) {
    return `못 읽었다: ${String(e).split("\n")[0]}`;
  } finally { await s.close(); await driver.close(); }
}

async function main(): Promise<void> {
  const arg = (n: string): string | undefined => { const i = process.argv.indexOf(`--${n}`); return i >= 0 ? process.argv[i + 1] : undefined; };
  const gen = arg("gen"), out = arg("out");
  const months = Number(arg("months") ?? 12);
  if (!gen || !out || !PERIOD_DAYS[months]) { console.error("사용법: explain.ts --gen <생성 폴더> --out <실행 폴더> [--months 12]"); process.exit(1); }
  const genMeta = readJson<{ seed: number }>(join(gen, "meta.json"));
  const catalog = readJson<Catalog>(join(gen, "catalog.json"));
  const lines = readFileSync(join(gen, "lines.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Line);
  const nights = lines.flatMap((l, i) => (l.kind === "night" ? [i] : []));
  const days = PERIOD_DAYS[months];
  if (days > nights.length) throw new Error(`기록이 ${nights.length}일뿐이라 ${days}일 기간을 자를 수 없다`);
  const cut = lines.slice(0, nights[days - 1] + 1);

  const fileA = join(out, "events.db"), fileB = join(out, "graph-sqlite.db");
  const url = process.env.GRAPHDB_BENCH_NEO4J ?? "bolt://127.0.0.1:7687";
  const a = eventsStore(fileA), b = graphSqliteStore(fileB), c = neo4jStore(url, process.env.GRAPHDB_BENCH_NEO4J_CONTAINER ?? "noonchi-neo4j-bench");
  const have = await neo4jRecordCount(url);
  const countLine = have === null ? "Neo4j의 Record 점 수를 읽지 못했다."
    : have === cut.length ? `Neo4j의 Record 점 ${have.toLocaleString("en-US")}개 = 이 기간의 기록 줄 수(같음).`
      : `**경고: Neo4j의 Record 점 ${have.toLocaleString("en-US")}개 ≠ 이 기간의 기록 줄 ${cut.length.toLocaleString("en-US")}줄. Neo4j에 든 자료가 이 기간이 아니라서 아래 Neo4j 계획은 믿을 수 없다. seed1을 돌린 직후에 다시 돌린다.**`;
  if (have !== cut.length) console.error(`[경고] ${countLine}`);
  console.log(countLine);
  const md = ["# 실행 계획", "", countLine, "",
    `${months}달 기록(${cut.length.toLocaleString("en-US")}줄)에서 질문마다 첫 시작점 하나로 본 것이다. SQLite는 \`EXPLAIN QUERY PLAN\`, Neo4j는 \`PROFILE\`(연산자마다 행 수와 db hits = 저장소를 읽은 횟수). 저장소를 다시 넣지 않았다.`, ""];
  for (const q of QS) {
    const [p] = pickParams(q, cut, catalog, genMeta.seed, 20);
    md.push(`## ${q} ${Q_NAME[q]}`, "");
    if (!p) { md.push("시작점이 없어 재지 않음.", ""); continue; }
    md.push(`시작점: \`${JSON.stringify(p)}\``, "",
      "가 (기록 표):", "", sqlitePlan(fileA, a, q, p), "",
      "나 (SQLite 점·선 표):", "", sqlitePlan(fileB, b, q, p), "",
      "다 (Neo4j):", "", await neo4jProfile(url, c, q, p), "");
  }
  writeFileSync(join(out, "plans.md"), md.join("\n"));
  console.log(`실행 계획: ${join(out, "plans.md")}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e: unknown) => { console.error(e); process.exit(1); });
}
