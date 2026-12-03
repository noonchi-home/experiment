// 결과 표(호출 없음): out/의 원본 답에서 칸·트리거·효율을 계산한다. 규칙은 RULES.md(돌리기 전에 고정).
//   npx tsx code/summarize.mts            → out/summary.md, out/summary.json
//   npx tsx code/summarize.mts --pr6      → PR #6 기존 2회분(runs/graded.json)으로 안정성만 다시 셈(무료 확인 숫자와 맞는지 점검)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ARM_ORDER, ARMS, OUT, ROOT, RUNAWAY_TOKENS, frames, type Arm } from "./common.mts";
import { SLOTS, fromOnto, fromSlim, slotsFromInterpret, slotsOf, type Slot, type Slots } from "./facts.mts";

const PRICE_PER_H = 2.75652; // g6e.2xlarge 서울 온디맨드
const KEY = JSON.parse(readFileSync(join(ROOT, "data", "answer_key.json"), "utf8")) as { frames: (Record<string, string> & { t: number })[]; events: { trigger: string; start: number; end: number; main?: boolean }[] };
const files = frames().map((f) => f.file);
const N = files.length;
const readJsonl = (f: string) => (existsSync(f) ? readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const pct = (x: number) => (Number.isFinite(x) ? `${Math.round(x * 1000) / 10}%` : "-");
const r1 = (x: number) => (Number.isFinite(x) ? String(Math.round(x * 10) / 10) : "-");
const range = (xs: number[], f: (x: number) => string) => (xs.length > 1 ? `${f(Math.min(...xs))}~${f(Math.max(...xs))}` : "-");

/** 그 칸의 정답으로 받는 값들(앞뒤 1장 허용: 정답이 바뀌는 이웃의 값도 받음). 정답이 skip이면 null(채점 안 함). */
function accept(i: number, s: Slot): Set<string> | null {
  const v = KEY.frames[i]![s]!;
  if (v === "skip") return null;
  const ok = new Set([v]);
  for (const j of [i - 1, i + 1]) { const w = KEY.frames[j]?.[s]; if (w !== undefined && w !== "skip" && w !== v) ok.add(w); }
  return ok;
}
const strictOk = (i: number, s: Slot, v: string) => KEY.frames[i]![s] === v;
const BLANK = "unknown";

// ── 칸 읽기 ──
type Cell = Slots | null;
interface RepSlots { arm: Arm; rep: number; cells: Cell[]; invalid: number; offVocab: number; dropped: number; interpretFail: number; errors: number }
function loadSlots(arm: Arm, rep: number, tag = ""): RepSlots | null {
  const desc = readJsonl(join(OUT, `describe${tag}-${arm}-r${rep}.jsonl`));
  if (!desc.length) return null;
  const mode = ARMS[arm].mode;
  const interp = mode === "free" ? new Map(readJsonl(join(OUT, `interpret${tag}-${arm}-r${rep}.jsonl`)).map((r) => [r.i, r])) : null;
  const res: RepSlots = { arm, rep, cells: Array(N).fill(null), invalid: 0, offVocab: 0, dropped: 0, interpretFail: 0, errors: 0 };
  for (const d of desc) {
    if (d.error) { res.errors++; continue; }
    if (mode === "free") {
      const it = interp!.get(d.i);
      const s = it?.text ? slotsFromInterpret(it.text) : null;
      if (!s) res.interpretFail++;
      res.cells[d.i] = s;
    } else {
      const p = mode === "onto" ? fromOnto(d.text, files[d.i]!) : fromSlim(d.text);
      if (p.invalid || !p.facts) { res.invalid++; continue; }
      res.offVocab += p.facts.offVocab; res.dropped += p.facts.dropped;
      res.cells[d.i] = slotsOf(p.facts);
    }
  }
  return res;
}
function loadPr6(): RepSlots[] {
  const G = JSON.parse(readFileSync(join(ROOT, "runs", "graded.json"), "utf8")) as { rows: any[] };
  const map: Record<string, Arm> = { A: "F27", C: "O27", D: "F9", B: "O9" };
  const out: RepSlots[] = [];
  for (const [old, arm] of Object.entries(map)) for (const rep of [1, 2]) {
    const rows = G.rows.filter((r) => r.arm === old && r.rep === rep);
    if (!rows.length) continue;
    const cells: Cell[] = Array(N).fill(null);
    for (const r of rows) if (r.slots) cells[r.i] = r.slots;
    out.push({ arm, rep, cells, invalid: rows.filter((r) => r.invalid).length, offVocab: 0, dropped: 0, interpretFail: 0, errors: rows.filter((r) => r.error).length });
  }
  return out;
}

// ── ① 칸 정확도 ──
interface Acc { correct: number; answered: number; scored: number; strict: number }
function accOf(rs: RepSlots, slots: readonly Slot[] = SLOTS, only?: (i: number) => boolean): Acc {
  const a: Acc = { correct: 0, answered: 0, scored: 0, strict: 0 };
  for (let i = 0; i < N; i++) {
    if (only && !only(i)) continue;
    for (const s of slots) {
      const ok = accept(i, s);
      if (!ok) continue;
      a.scored++;
      const v = rs.cells[i]?.[s];
      if (v === undefined || v === BLANK) continue;
      a.answered++;
      if (ok.has(v)) a.correct++;
      if (strictOk(i, s, v)) a.strict++;
    }
  }
  return a;
}
const accRate = (a: Acc) => a.correct / a.answered;

/** 안정성: 정답이 있는 칸(skip 제외)에서 회차들 값이 모두 같은 비율, 그리고 1·2회차만 견준 비율(PR #6 무료 확인과 같은 셈). 답 없음도 값 하나로 본다. */
function stability(reps: RepSlots[]): { all: number; r12: number; cells: number; dist: Record<string, number> } | null {
  if (reps.length < 2) return null;
  let same = 0, s12 = 0, cells = 0;
  const dist: Record<string, number> = {};
  for (let i = 0; i < N; i++) for (const s of SLOTS) {
    if (!accept(i, s)) continue;
    cells++;
    const vs = reps.map((r) => r.cells[i]?.[s] ?? "(없음)");
    const counts = new Map<string, number>(); for (const v of vs) counts.set(v, (counts.get(v) ?? 0) + 1);
    const top = Math.max(...counts.values());
    dist[`${top}/${vs.length}`] = (dist[`${top}/${vs.length}`] ?? 0) + 1;
    if (top === vs.length) same++;
    if (vs[0] === vs[1]) s12++;
  }
  return { all: same / cells, r12: s12 / cells, cells, dist };
}

// ── ② 트리거 ──
const NOT_PICK = new Set(["none", "seat out of view"]);
const inWin = (t: number, e: { start: number; end: number }) => t >= e.start - 2 && t <= e.end + 8;
interface TrigRep { caught: number; of: number; hits: (number | null)[]; wrong: string[]; leftSeat: boolean; formatBreak: number; callFail: number; delays: number[] }
function trigOf(arm: Arm, rep: number, tag = ""): TrigRep | null {
  const rows = readJsonl(join(OUT, `trigger${tag}-${arm}-r${rep}.jsonl`)).sort((a, b) => a.i - b.i);
  if (!rows.length) return null;
  // 연달아 같은 트리거는 한 번(첫 장)만 센다.
  const picks: { t: number; trigger: string }[] = [];
  let prev: string | null = null;
  for (const r of rows) {
    const tr = typeof r.trigger === "string" && !NOT_PICK.has(r.trigger) ? r.trigger : null;
    if (tr && tr !== prev) picks.push({ t: r.t, trigger: tr });
    prev = tr;
  }
  const main = KEY.events.filter((e) => e.main !== false);
  const hits = main.map((e) => picks.find((p) => p.trigger === e.trigger && inWin(p.t, e))?.t ?? null);
  const wrong = picks.filter((p) => !KEY.events.some((e) => p.trigger === e.trigger && inWin(p.t, e))).map((p) => `${p.t}s ${p.trigger}`);
  const seat = KEY.events.filter((e) => e.main === false);
  return {
    caught: hits.filter((h) => h !== null).length, of: main.length, hits, wrong,
    leftSeat: seat.some((e) => picks.some((p) => p.trigger === e.trigger && inWin(p.t, e))),
    formatBreak: rows.filter((r) => (r.rejected ?? []).some((x: string) => /JSON이 아니다|목록에 없는 트리거|목록에 없는 상태/.test(x))).length,
    callFail: rows.filter((r) => (r.rejected ?? []).some((x: string) => /LLM 실패/.test(x))).length,
    delays: hits.flatMap((h, k) => (h === null ? [] : [h - main[k]!.start])),
  };
}

// ── 효율 ──
interface Eff { n: number; in: number; out: number; ms: number; runaway: number; outNoRun: number; msNoRun: number }
function effOf(rows: any[]): Eff {
  const ok = rows.filter((r) => r.usage);
  const run = (r: any) => r.usage.completion > RUNAWAY_TOKENS || r.finish === "length";
  const calm = ok.filter((r) => !run(r));
  return {
    n: ok.length, in: mean(ok.map((r) => r.usage.prompt)), out: mean(ok.map((r) => r.usage.completion)), ms: mean(ok.map((r) => r.ms)),
    runaway: ok.filter(run).length, outNoRun: mean(calm.map((r) => r.usage.completion)), msNoRun: mean(calm.map((r) => r.ms)),
  };
}
/** 단계 비용을 방식에 나눈다: 단계 벽시계 시간 × 시간당 요금, 방식 몫 = 그 방식 호출 시간 합 ÷ 단계 호출 시간 합. 사진 한 장당 $. */
function costPerPhoto(step: string, prefix: string): Partial<Record<Arm, number>> {
  const metas = readJsonl(join(OUT, "meta.jsonl")).filter((m) => m.step === step);
  const out: Partial<Record<Arm, number>> = {};
  for (const m of metas) {
    const rows = (m.arms as Arm[]).flatMap((a) => (m.reps as number[]).flatMap((r) => readJsonl(join(OUT, `${prefix}-${a}-r${r}.jsonl`)).filter((x) => x.ms)));
    const tot = rows.reduce((s, x) => s + x.ms, 0);
    const cost = (m.wallMs / 3_600_000) * PRICE_PER_H;
    for (const a of m.arms as Arm[]) {
      const mine = rows.filter((x) => x.arm === a);
      if (!mine.length) continue;
      out[a] = (out[a] ?? 0) + (cost * mine.reduce((s, x) => s + x.ms, 0)) / tot;
    }
  }
  // 회차 합 → 사진 한 장당
  for (const a of Object.keys(out) as Arm[]) {
    const n = readJsonl(join(OUT, "meta.jsonl")).filter((m) => m.step === step && (m.arms as Arm[]).includes(a)).reduce((s, m) => s + (m.reps as number[]).length * N, 0);
    out[a] = out[a]! / n;
  }
  return out;
}

// ── 실행 ──
const pr6 = process.argv.includes("--pr6");
if (pr6) {
  const all = loadPr6();
  const lines = ["# PR #6 기존 2회분 안정성 다시 세기(5칸, 정답 skip 제외, 답 없음도 값)", "", "| 방식 | 1·2회 같은 칸 | 칸 수 |", "|---|---|---|"];
  for (const arm of ARM_ORDER) { const st = stability(all.filter((r) => r.arm === arm)); if (st) lines.push(`| ${arm} | ${pct(st.r12)} | ${st.cells} |`); }
  console.log(lines.join("\n"));
  process.exit(0);
}

const repsOf = (arm: Arm) => [1, 2, 3, 4, 5].map((r) => loadSlots(arm, r)).filter((x): x is RepSlots => !!x);
const S: Record<string, any> = { describe: {}, trigger: {}, eff: {} };
const md: string[] = ["# 결과 요약 (자동 생성, code/summarize.mts)", "", `규칙: RULES.md. 정확도 = 답한 칸 중 맞은 비율(정답이 바뀌는 순간 앞뒤 1장 허용), 응답률 = 답한 칸 ÷ 채점 칸, 엄격 = 허용 없이 맞은 칸 ÷ 채점 칸. 회차 평균(범위).`, "",
  "## ① 사진 설명 5칸", "", "| 방식 | 회차 | 정확도 | 응답률 | 엄격 | 자세 | 병 들기 | 따르기 | 마시기 | 컵 자리 | f09~f14 병·컵 자리 |", "|---|---|---|---|---|---|---|---|---|---|---|"];
const SLOT_KO: Record<Slot, string> = { posture: "자세", holding_bottle: "병 들기", pouring: "따르기", drinking: "마시기", cup_place: "컵 자리" };
for (const arm of ARM_ORDER) {
  const reps = repsOf(arm);
  if (!reps.length) continue;
  const accs = reps.map((r) => accOf(r));
  const perSlot = Object.fromEntries(SLOTS.map((s) => [s, mean(reps.map((r) => accRate(accOf(r, [s]))))]));
  const f0914 = mean(reps.map((r) => accRate(accOf(r, ["holding_bottle", "cup_place"], (i) => i >= 8 && i <= 13))));
  const st = stability(reps);
  S.describe[arm] = {
    reps: reps.length, acc: accs.map(accRate), resp: accs.map((a) => a.answered / a.scored), strict: accs.map((a) => a.strict / a.scored), perSlot, f0914, stability: st,
    invalid: reps.map((r) => r.invalid), offVocab: reps.map((r) => r.offVocab), dropped: reps.map((r) => r.dropped), interpretFail: reps.map((r) => r.interpretFail), errors: reps.map((r) => r.errors),
  };
  const d = S.describe[arm];
  md.push(`| ${arm} | ${reps.length} | ${pct(mean(d.acc))} (${range(d.acc, pct)}) | ${pct(mean(d.resp))} | ${pct(mean(d.strict))} | ${SLOTS.map((s) => pct(perSlot[s]!)).join(" | ")} | ${pct(f0914)} |`);
}
md.push("", "### 안정성 (같은 사진을 여러 번: 정답 있는 칸에서 회차 값이 모두 같은 비율)", "", "| 방식 | 회차 | 모두 같음 | 1·2회차 같음 | 칸 수 | 가장 많은 값 횟수 분포 |", "|---|---|---|---|---|---|");
for (const arm of ARM_ORDER) {
  const d = S.describe[arm];
  if (!d) continue;
  md.push(d.stability ? `| ${arm} | ${d.reps} | ${pct(d.stability.all)} | ${pct(d.stability.r12)} | ${d.stability.cells} | ${Object.entries(d.stability.dist).sort().map(([k, v]) => `${k}: ${v}`).join(", ")} |`
    : `| ${arm} | ${d.reps} | - (1회) | - | - | PR #6 OpenRouter 2회분 참고: O27 89%, O9 72%(정답표 고친 뒤 셈) |`);
}
md.push("", "### 형식 깨짐 (회차 합)", "", "| 방식 | JSON 깨짐 | 낱말장 밖 낱말 | 서버가 버릴 관찰 | 해석 실패 | 호출 오류 |", "|---|---|---|---|---|---|");
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
for (const arm of ARM_ORDER) { const d = S.describe[arm]; if (d) md.push(`| ${arm} | ${sum(d.invalid)} | ${sum(d.offVocab)} | ${sum(d.dropped)} | ${sum(d.interpretFail)} | ${sum(d.errors)} |`); }

// 트리거
md.push("", "## ② 트리거 (같은 27B 판단, 정답 FSM 3, 온도 0)", "", "| 방식 | 회차 | 잡은 사건 | 잘못 고른 트리거 | 평균 지연(초) | 모든 회차에서 잡은 사건 | 형식 깨짐 | 호출 실패 | left seat(따로) |", "|---|---|---|---|---|---|---|---|---|");
const main = KEY.events.filter((e) => e.main !== false);
for (const arm of ARM_ORDER) {
  const ts = [1, 2, 3, 4, 5].map((r) => trigOf(arm, r)).filter((x): x is TrigRep => !!x);
  if (!ts.length) continue;
  const always = main.filter((_, k) => ts.every((t) => t.hits[k] !== null)).length;
  S.trigger[arm] = ts;
  md.push(`| ${arm} | ${ts.length} | ${r1(mean(ts.map((t) => t.caught)))}/${main.length} (${range(ts.map((t) => t.caught), String)}) | ${r1(mean(ts.map((t) => t.wrong.length)))} | ${r1(mean(ts.flatMap((t) => t.delays)))} | ${always}/${main.length} | ${sum(ts.map((t) => t.formatBreak))} | ${sum(ts.map((t) => t.callFail))} | ${ts.map((t) => (t.leftSeat ? "✓" : "✗")).join("")} |`);
}
md.push("", "사건별 (회차마다 잡은 시각 − 사건 시작, 초; ✗ = 못 잡음)", "", `| 방식 | ${main.map((e) => `${e.trigger}@${e.start}`).join(" | ")} |`, `|---|${main.map(() => "---").join("|")}|`);
for (const arm of ARM_ORDER) {
  const ts = S.trigger[arm] as TrigRep[] | undefined;
  if (!ts) continue;
  md.push(`| ${arm} | ${main.map((e, k) => ts.map((t) => (t.hits[k] === null ? "✗" : r1(t.hits[k]! - e.start))).join(" ")).join(" | ")} |`);
}
for (const arm of ARM_ORDER) { const ts = S.trigger[arm] as TrigRep[] | undefined; if (ts?.some((t) => t.wrong.length)) md.push(`- ${arm} 잘못: ${ts.map((t, k) => `r${k + 1}[${t.wrong.join(", ")}]`).join(" ")}`); }

// 효율
const descCost = { ...costPerPhoto("describe", "describe") };
const intCost = costPerPhoto("interpret", "interpret");
const trigCost = costPerPhoto("trigger", "trigger");
md.push("", "## ③ 비용·시간 (사진 한 장당)", "", `비용 = 단계 GPU 시간 × $${PRICE_PER_H}/시간을 방식별 호출 시간 비율로 나눈 값(동시 16개로 돌린 본 실행 기준). 혼자 보낼 때 시간 = 동시 1개로 6장(f06·f12·f18·f24·f30·f33) 잰 값(태그 lat). 폭주 = 출력 ${RUNAWAY_TOKENS}토큰 초과 또는 길이 잘림.`, "",
  "| 방식 | 입력 토큰 | 출력 토큰 | 출력(폭주 뺌) | 폭주 | 시간 ms(동시16) | 시간 ms(폭주 뺌) | 해석 출력 토큰 | 해석 ms | 혼자 시간 ms(설명+해석) | 비용 $/장(설명+해석) | 트리거 $/장 |", "|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const arm of ARM_ORDER) {
  const rows = [1, 2, 3, 4, 5].flatMap((r) => readJsonl(join(OUT, `describe-${arm}-r${r}.jsonl`)));
  if (!rows.length) continue;
  const e = effOf(rows);
  const free = ARMS[arm].mode === "free";
  const it = free ? effOf([1, 2, 3, 4, 5].flatMap((r) => readJsonl(join(OUT, `interpret-${arm}-r${r}.jsonl`)))) : null;
  const lat = effOf(readJsonl(join(OUT, `describe-lat-${arm}-r1.jsonl`)));
  const latI = free ? effOf(readJsonl(join(OUT, `interpret-lat-${arm}-r1.jsonl`))) : null;
  const latMs = lat.n ? lat.ms + (latI?.n ? latI.ms : 0) : NaN;
  const cost = (descCost[arm] ?? NaN) + (free ? intCost[arm] ?? NaN : 0);
  S.eff[arm] = { describe: e, interpret: it, latMs, costPerPhoto: cost, triggerCostPerPhoto: trigCost[arm] ?? null };
  md.push(`| ${arm} | ${Math.round(e.in)} | ${Math.round(e.out)} | ${Math.round(e.outNoRun)} | ${e.runaway} | ${Math.round(e.ms)} | ${Math.round(e.msNoRun)} | ${it ? Math.round(it.out) : "-"} | ${it ? Math.round(it.ms) : "-"} | ${Number.isFinite(latMs) ? Math.round(latMs) : "-"} | ${Number.isFinite(cost) ? cost.toFixed(5) : "-"} | ${trigCost[arm]?.toFixed(5) ?? "-"} |`);
}
const metas = readJsonl(join(OUT, "meta.jsonl"));
md.push("", "### 단계별 GPU 시간", "", "| 단계 | 방식 | 회차 | 호출 | 동시 | 걸린 시간 | 오류 |", "|---|---|---|---|---|---|---|",
  ...metas.map((m) => `| ${m.step} | ${(m.arms ?? []).join(",")} | ${(m.reps ?? []).join(",")} | ${m.n} | ${m.conc} | ${Math.round(m.wallMs / 1000)}초 | ${m.errors ?? "-"} |`));
writeFileSync(join(OUT, "summary.json"), JSON.stringify(S, null, 1));
writeFileSync(join(OUT, "summary.md"), md.join("\n") + "\n");
console.log(md.join("\n"));
