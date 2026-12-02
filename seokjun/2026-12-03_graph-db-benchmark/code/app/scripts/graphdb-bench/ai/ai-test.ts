/**
 * AI가 질문 글을 짜서 맞히는 시험(설계 7.3절).
 * AI에게는 저장소 구조 설명(schema-*.md)과 질문 문장(questions-ko.ts, 값을 넣은 것)만 준다. 질문별 풀이·예시 질문 글은 주지 않는다.
 * AI가 낸 첫 코드 블록을 그 저장소에서 읽기 전용·60초 제한으로 돌려, 답이 정답 계산기와 같으면 맞힌 것이다.
 * 채점: ok(맞음), wrong(답이 다름), error(실행 또는 답 바꾸기 오류), timeout(시간 넘김), no-query(코드 블록 없음).
 * 질문마다 시작점 하나(pickParams의 첫 시작점)를 모든 저장소·모든 번째에 똑같이 쓴다.
 *
 * 실행(돈이 든다. 먼저 --estimate로 예상 비용을 보고 허락을 받는다):
 *   npx tsx scripts/graphdb-bench/ai/ai-test.ts --gen <생성 폴더> --out <run.ts의 실행 폴더> (--months M | --days N)
 *     --price-in <입력 100만 토큰당 달러> --price-out <출력 100만 토큰당 달러> [--stores events,graph-sqlite,neo4j] [--tries 10] [--estimate]
 * --out은 run.ts의 --out과 같은 실행 폴더다: 끝나면 ai.json(저장소·질문별 맞힌 수)을 쓰고 그 폴더의 report.md를 다시 만든다.
 *   부를 때마다의 기록은 ai.jsonl에 남는다.
 * --estimate는 AI를 부르지 않고 프롬프트 글자 수로 예상 비용만 보인다. 열쇠는 OPENAI_API_KEY 환경변수로만 읽는다.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import OpenAI from "openai";
import type { Catalog } from "../catalog";
import { oracle } from "../oracle";
import { pickParams } from "../params";
import { COLUMNS, sameAnswer, toAnswer, type Answers, type Params, type QName, type Row } from "../questions";
import type { Line } from "../records";
import { writeReport, type AiResult } from "../report";
import { PERIOD_DAYS } from "../run";
import { eventsStore } from "../stores/events";
import { graphSqliteStore } from "../stores/graph-sqlite";
import { neo4jStore } from "../stores/neo4j";
import { QueryTimeout } from "../stores/sqlite-worker";
import { paramsOf, type Store, type StoreName } from "../stores/store";
import { COMMON_KO, QUESTION_KO, ROWS_KO } from "./questions-ko";

export type Message = { role: "system" | "user"; content: string };
/** finishReason은 모델이 답을 끝낸 까닭(stop, length 등). 코드 블록이 없을 때 까닭을 보려고 적는다 */
export interface ChatClient { complete(messages: Message[]): Promise<{ text: string; usage: { prompt: number; completion: number }; finishReason?: string }> }
export type Reason = "ok" | "wrong" | "error" | "timeout" | "no-query";
/** ai.jsonl 한 줄 */
export interface AiRow {
  store: StoreName; q: QName; try: number; ok: boolean; reason: Reason;
  usage: { prompt: number; completion: number }; params: unknown; query: string | null; detail?: string;
  /** 코드 블록이 없을 때만: 끝낸 까닭과 답의 앞 500글자 */
  finishReason?: string; reply?: string;
}

/** 로봇 밤 AI 설정과 같다(생각 켜기 = reasoning_effort medium, temperature는 보내지 않는다) */
export const MODEL = "gpt-5.4-mini";
export const MAX_COMPLETION_TOKENS = 16_384;
const QS: QName[] = ["A", "B", "C", "D", "E", "F", "G", "H"];

/** 실제 OpenAI 클라이언트. 열쇠는 환경변수에서만 읽고, 오류에는 상태 번호와 종류만 남긴다(오류 글에 열쇠 일부가 섞일 수 있다) */
export function openaiClient(): ChatClient {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error("OPENAI_API_KEY 환경변수가 없다");
  // 주소를 고정한다(OPENAI_BASE_URL 환경변수가 있어도 다른 곳으로 보내지 않는다)
  const client = new OpenAI({ apiKey, baseURL: "https://api.openai.com/v1" });
  return {
    async complete(messages) {
      let res: OpenAI.Chat.Completions.ChatCompletion;
      try {
        res = await client.chat.completions.create({
          model: MODEL, messages, reasoning_effort: "medium", max_completion_tokens: MAX_COMPLETION_TOKENS,
        });
      } catch (e) {
        const x = e as { status?: number; code?: string | null; type?: string; name?: string };
        throw new Error(`OpenAI 호출 실패: 상태 ${x.status ?? "-"}, ${x.code ?? x.type ?? x.name ?? "알 수 없음"}`);
      }
      return {
        text: res.choices[0]?.message.content ?? "",
        usage: { prompt: res.usage?.prompt_tokens ?? 0, completion: res.usage?.completion_tokens ?? 0 },
        finishReason: res.choices[0]?.finish_reason ?? undefined,
      };
    },
  };
}

/** 저장소마다 질문 글 문법 이름과 구조 설명 파일 */
export const LANG: Record<StoreName, string> = { events: "SQLite SQL", "graph-sqlite": "SQLite SQL", neo4j: "Neo4j Cypher" };
const SCHEMA_FILE: Record<StoreName, string> = { events: "schema-events.md", "graph-sqlite": "schema-graph-sqlite.md", neo4j: "schema-neo4j.md" };
const schemas = new Map<StoreName, string>();
function schemaOf(s: StoreName): string {
  let t = schemas.get(s);
  if (t === undefined) schemas.set(s, (t = readFileSync(new URL(`./${SCHEMA_FILE[s]}`, import.meta.url), "utf8").trim()));
  return t;
}

/** 매개변수 값 보이기: 글은 따옴표, 수는 그대로 */
const show = (v: unknown): string => (typeof v === "string" ? `'${v}'` : String(v));

/** system = 구조 설명(질문마다 같다), user = 공통 규칙 + 질문 문장 + 넣는 값 + 답 열 + 내는 모양(저장소마다 문법 이름만 다르다) */
export function buildPrompt<Q extends QName>(store: StoreName, q: Q, p: Params[Q]): Message[] {
  const lang = LANG[store];
  const system = [
    `아래 저장소에 묻는 ${lang} 질문 글을 쓴다. 주어진 구조 설명과 질문 문장만 보고 쓴다.`,
    "",
    schemaOf(store),
  ].join("\n");
  const user = [
    `아래 질문에 답하는 ${lang} 질문 글 하나를 써라.`,
    "",
    "## 공통 규칙",
    COMMON_KO,
    "",
    "## 질문",
    (QUESTION_KO[q] as (x: Params[Q]) => string)(p),
    "",
    "## 넣는 값 (매개변수)",
    ...Object.entries(paramsOf(p)).map(([k, v]) => `- \`$${k}\` = ${show(v)}`),
    "",
    "## 답 열",
    `열 이름(이 이름 그대로): ${COLUMNS[q].join(", ")}`,
    ROWS_KO[q],
    "",
    "## 내는 모양",
    "질문 글 하나를 코드 블록 하나로만 낸다. 코드 블록 밖의 설명은 쓰지 않는다.",
  ].join("\n");
  return [{ role: "system", content: system }, { role: "user", content: user }];
}

/** 첫 코드 블록(``` … ```)의 안. 없거나 비었으면 null */
export function extractQuery(reply: string): string | null {
  const m = /```[^\n]*\n([\s\S]*?)```/.exec(reply);
  const body = m?.[1].trim();
  return body ? body : null;
}

/** 토큰 수 × 100만 토큰당 단가(달러) */
export function estimateCost(promptTokens: number, completionTokens: number, pricePerM: { input: number; output: number }): number {
  return (promptTokens * pricePerM.input + completionTokens * pricePerM.output) / 1_000_000;
}

/**
 * AI 질문 글이 낸 행의 모양 검사. toAnswer는 믿는 질문 글(사람이 쓴 것)에 맞춰 너그럽게 읽는다(A·C·D는 첫 행만,
 * G는 첫 행의 판본·거리만 본다). 그래서 AI 답은 바꾸기 전에 행 규칙(questions-ko.ts의 ROWS_KO)을 지켰는지 본다.
 * 어긋나면 그 까닭, 맞으면 null.
 */
export function shapeProblem(q: QName, rows: Row[]): string | null {
  const key = (r: Row, cols: string[]): string => JSON.stringify(cols.map((c) => r[c] ?? null));
  const dup = (cols: string[]): string | null => {
    const seen = new Set<string>();
    for (const r of rows) {
      const k = key(r, cols);
      if (seen.has(k)) return `같은 행이 두 번 나왔다: ${cols.join(", ")} = ${k}`;
      seen.add(k);
    }
    return null;
  };
  switch (q) {
    case "A": return rows.length <= 1 ? null : `행이 ${rows.length}개다(0개 또는 1개여야 한다)`;
    case "C": case "D": return rows.length === 1 ? null : `행이 ${rows.length}개다(1개여야 한다)`;
    case "B": {
      const depths = rows.map((r) => Number(r.depth)).sort((a, b) => a - b);
      if (depths.some((d, i) => d !== i + 1)) return `depth가 1부터 1씩 늘지 않는다: ${JSON.stringify(depths)}`;
      if (new Set(rows.map((r) => key(r, ["room"]))).size > 1) return "room이 행마다 다르다";
      return null;
    }
    case "G": return new Set(rows.map((r) => key(r, ["drop_version", "hops"]))).size <= 1 ? null : "drop_version이나 hops가 행마다 다르다";
    case "E": return dup(COLUMNS.E);
    case "F": return dup(["version", "arrow"]);
    case "H": return rows.length > 3 ? `행이 ${rows.length}개다(3개까지)` : dup(["object"]);
  }
}

export interface AiTestOptions {
  stores: Store[]; client: ChatClient;
  /** 저장소에 넣고 정답 계산기·시작점 고르기에 쓰는 기록(셋이 같은 기록을 본다) */
  lines: Line[]; catalog: Catalog;
  seed: number; out: string;
  tries?: number;
  /** 질문 글 실행 제한 시간. 언제나 유한하다(Neo4j는 유한할 때만 읽기 전용 세션, SQLite는 읽기 전용 별도 프로세스) */
  timeoutMs?: number;
  log?: (row: AiRow) => void;
}

/**
 * 저장소마다 기록을 넣고, 질문 8개 × tries번 AI에게 질문 글을 받아 채점한다. 한 번마다 out/ai.jsonl에 한 줄을 더하고,
 * 다 끝나면 저장소·질문별 맞힌 수를 out/ai.json(report.ts가 읽는 AiResult[])에 쓴다
 */
export async function runAiTest(o: AiTestOptions): Promise<void> {
  const tries = o.tries ?? 10, timeoutMs = o.timeoutMs ?? 60_000;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error(`제한 시간은 유한한 양수다: ${timeoutMs}`);
  mkdirSync(o.out, { recursive: true });
  const file = join(o.out, "ai.jsonl");
  // 돈을 내고 받은 줄을 지우지 않는다: 이미 있으면 시작하지 않는다
  if (existsSync(file)) throw new Error(`이미 ai.jsonl이 있다: ${file}. 새 폴더를 쓴다`);
  writeFileSync(file, "", { flag: "wx" });
  const or = oracle(o.lines, o.catalog);
  const points = QS.map((q) => {
    const p = pickParams(q, o.lines, o.catalog, o.seed, 1)[0];
    if (!p) throw new Error(`${q}: 시작점을 고르지 못했다`);
    return { q, p, want: or.ask(q, p as never) as Answers[QName] };
  });

  for (const s of o.stores) {
    await s.load(o.lines, o.catalog);
    for (const { q, p, want } of points) {
      const messages = buildPrompt(s.name, q, p as never);
      for (let i = 0; i < tries; i++) {
        const { text, usage, finishReason } = await o.client.complete(messages);
        const query = extractQuery(text);
        const row: AiRow = { store: s.name, q, try: i, ok: false, reason: "no-query", usage, params: p, query };
        if (query === null) {
          row.finishReason = finishReason;
          row.reply = text.slice(0, 500);
        } else {
          try {
            const { rows } = await s.runRaw(query, paramsOf(p), timeoutMs);
            const bad = shapeProblem(q, rows);
            if (bad) { row.reason = "wrong"; row.detail = bad; }
            else row.reason = sameAnswer(q, want, toAnswer[q](rows) as Answers[QName]) ? "ok" : "wrong";
          } catch (e) {
            row.reason = e instanceof QueryTimeout ? "timeout" : "error";
            row.detail = String((e as Error)?.message ?? e).slice(0, 500);
          }
        }
        row.ok = row.reason === "ok";
        appendFileSync(file, JSON.stringify(row) + "\n");
        o.log?.(row);
      }
    }
  }
  writeFileSync(join(o.out, "ai.json"), JSON.stringify(aiResults(file), null, 2));
}

/** ai.jsonl → 저장소·질문마다 맞힌 수와 부른 수 */
export function aiResults(file: string): AiResult[] {
  const out: AiResult[] = [];
  for (const r of readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as AiRow)) {
    let x = out.find((y) => y.store === r.store && y.q === r.q);
    if (!x) out.push((x = { store: r.store, q: r.q, correct: 0, tries: 0 }));
    x.tries++;
    if (r.ok) x.correct++;
  }
  return out;
}

// ── 명령 ──

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
function positiveInt(name: string): number | undefined {
  const v = arg(name);
  if (v === undefined) return undefined;
  if (!/^[1-9]\d*$/.test(v)) throw new Error(`--${name}은 양의 정수다: ${v}`);
  return Number(v);
}
function positive(name: string): number | undefined {
  const v = arg(name);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`--${name}은 양수다: ${v}`);
  return n;
}
const log = (msg: string): void => { console.log(`[${new Date().toTimeString().slice(0, 8)}] ${msg}`); };
const usd = (x: number): string => `$${x.toFixed(4)}`;
/** 미리 보기의 글자 → 토큰 가정(한국어가 많은 글이라 영어의 4글자보다 작게 잡는다. 실제 값은 실행 뒤 usage로 다시 계산한다) */
const CHARS_PER_TOKEN = 2;
const NEO4J_CONTAINER = "noonchi-neo4j-bench"; // run.ts와 같은 컨테이너

/** ai.jsonl → 저장소·질문별 맞힌 수와 토큰 합, 예상 비용 */
function summarize(file: string, price: { input: number; output: number }): void {
  const rows = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as AiRow);
  const stores = [...new Set(rows.map((r) => r.store))];
  console.log(`\n| 저장소 | ${QS.join(" | ")} | 합 |`);
  console.log(`|---|${QS.map(() => "---|").join("")}---|`);
  for (const s of stores) {
    const mine = rows.filter((r) => r.store === s);
    const cell = (rs: AiRow[]) => `${rs.filter((r) => r.ok).length}/${rs.length}`;
    console.log(`| ${s} | ${QS.map((q) => cell(mine.filter((r) => r.q === q))).join(" | ")} | ${cell(mine)} |`);
  }
  const reasons = new Map<Reason, number>();
  for (const r of rows) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
  console.log(`\n채점: ${[...reasons].map(([k, n]) => `${k} ${n}`).join(", ")}`);
  const pt = rows.reduce((a, r) => a + r.usage.prompt, 0), ct = rows.reduce((a, r) => a + r.usage.completion, 0);
  console.log(`토큰: 입력 ${pt.toLocaleString("en-US")}, 출력 ${ct.toLocaleString("en-US")} (${rows.length}번)`);
  console.log(`예상 비용(입력 ${price.input}, 출력 ${price.output} 달러/100만 토큰): ${usd(estimateCost(pt, ct, price))}`);
}

async function main(): Promise<void> {
  const gen = arg("gen"), out = arg("out");
  const months = positiveInt("months"), days = positiveInt("days");
  const input = positive("price-in"), output = positive("price-out");
  const tries = positiveInt("tries") ?? 10;
  if (!gen || !out || (months === undefined) === (days === undefined) || input === undefined || output === undefined) {
    console.error("사용법: ai-test.ts --gen <생성 폴더> --out <run.ts의 실행 폴더> (--months M | --days N) --price-in <달러> --price-out <달러> [--stores events,graph-sqlite,neo4j] [--tries 10] [--estimate]");
    process.exit(1);
  }
  const price = { input, output };
  const genMeta = JSON.parse(readFileSync(join(gen, "meta.json"), "utf8")) as { seed: number };
  const catalog = JSON.parse(readFileSync(join(gen, "catalog.json"), "utf8")) as Catalog;
  const all = readFileSync(join(gen, "lines.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Line);
  // 밤 줄은 그날 마지막 줄이다: N일 = N번째 밤 줄까지(run.ts와 같다)
  const nights = all.flatMap((l, i) => (l.kind === "night" ? [i] : []));
  const n = days ?? PERIOD_DAYS[months!];
  if (!n || n > nights.length) throw new Error(`자를 수 없는 기간: ${months ?? ""}달 ${days ?? ""}일(기록 ${nights.length}일)`);
  const lines = all.slice(0, nights[n - 1] + 1);
  const names = (arg("stores") ?? "events,graph-sqlite,neo4j").split(",") as StoreName[];
  const unknown = names.filter((x) => !(x in LANG));
  if (unknown.length || !names.length) throw new Error(`모르는 저장소: ${unknown.join(", ")} (events, graph-sqlite, neo4j 중에서)`);
  log(`${n}일, ${lines.length.toLocaleString("en-US")}줄, 저장소 ${names.join(", ")}, 질문마다 ${tries}번`);

  if (process.argv.includes("--estimate")) {
    // AI를 부르지 않는다: 프롬프트 글자 수로 입력 토큰을 어림하고, 출력은 한 번에 최대(MAX_COMPLETION_TOKENS)로 잡는다
    let chars = 0;
    const points = QS.map((q) => {
      const p = pickParams(q, lines, catalog, genMeta.seed, 1)[0];
      if (!p) throw new Error(`${q}: 시작점을 고르지 못했다`);
      return { q, p };
    });
    for (const s of names) {
      const sc = points.reduce((a, { q, p }) => a + buildPrompt(s, q, p as never).reduce((b, m) => b + m.content.length, 0), 0);
      console.log(`${s}: 질문 8개 프롬프트 ${sc.toLocaleString("en-US")}글자(한 번 평균 ${Math.round(sc / QS.length).toLocaleString("en-US")}글자)`);
      chars += sc * tries;
    }
    const calls = names.length * QS.length * tries;
    const pt = Math.ceil(chars / CHARS_PER_TOKEN), ctMax = calls * MAX_COMPLETION_TOKENS;
    console.log(`부르는 수 ${calls}번, 입력 약 ${pt.toLocaleString("en-US")}토큰(${CHARS_PER_TOKEN}글자 = 1토큰으로 어림)`);
    console.log(`입력만 ${usd(estimateCost(pt, 0, price))}, 출력이 매번 최대 ${MAX_COMPLETION_TOKENS}토큰일 때 상한 ${usd(estimateCost(pt, ctMax, price))}`);
    return;
  }

  const client = openaiClient();
  mkdirSync(out, { recursive: true });
  const stores = names.map((name): Store => {
    switch (name) {
      // run.ts가 같은 폴더에 만든 DB 파일을 덮어쓰지 않게 이름을 달리 한다
      case "events": return eventsStore(join(out, "ai-events.db"));
      case "graph-sqlite": return graphSqliteStore(join(out, "ai-graph-sqlite.db"));
      case "neo4j": return neo4jStore(process.env.GRAPHDB_BENCH_NEO4J ?? "bolt://127.0.0.1:7687", NEO4J_CONTAINER);
      default: throw new Error(`모르는 저장소: ${String(name)}`);
    }
  });
  try {
    await runAiTest({ stores, client, lines, catalog, seed: genMeta.seed, out, tries, log: (r) => log(`${r.store} ${r.q} ${r.try + 1}번째: ${r.reason}`) });
    // run.ts 실행 폴더면 보고서에 AI 줄을 넣어 다시 만든다
    if (existsSync(join(out, "run-meta.json"))) writeReport(out);
  } finally {
    for (const s of stores) await s.close();
    // 도중에 멈춰도 그때까지의 줄로 요약과 비용을 보인다
    try { summarize(join(out, "ai.jsonl"), price); } catch (e) { console.error("요약을 만들지 못했다:", e); }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e: unknown) => { console.error(e); process.exit(1); });
}
