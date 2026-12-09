// 실험 C: EAI VirtualHome 과제(남이 만든 문제)로 계획 재기. 목표는 EAI가 준 조건 그대로(EAI 행동 순서 시험과 같은 조건, ① 건너뜀).
//   raw = 첫 계획 / repair = 규칙으로 자동 고침 / feedback = 검사 이유를 돌려주고 다시 받음(최대 3차례)
// 실행: RUN=eai-qwen N=50 node --experimental-strip-types --env-file=<키 파일> code/run-eai.ts [모델] → runs/<RUN>.json, runs/<RUN>-summary.md
import { writeFileSync } from "node:fs";
import { describeEai, loadAll, sample, type EaiTask } from "./eai-tasks.ts";
import { chatJson, spent, type Msg } from "./llm.ts";
import { feedback, planMessages } from "./prompts.ts";
import { parseSteps, repair, run, type ErrorType, type PlanError, type Step } from "./simulate.ts";
import type { Goal } from "./goals.ts";
import type { World } from "./home.ts";

const MODEL = process.argv[2] ?? "qwen/qwen3.7-flash";
const RUN = process.env.RUN ?? "eai";
const N = Number(process.env.N ?? 50);
const ROUNDS = 3;

const ok = (plan: Step[] | null, w: World, goal: Goal[]) => {
  if (!plan) return { goalOk: false, executable: false, error: "parse" as ErrorType };
  const r = run(plan, w, goal, "check", false);
  return { goalOk: r.goalOk, executable: r.executable, error: r.errors.find((e) => e.type !== "additional_step")?.type ?? null };
};

async function variant(t: EaiTask, bare: boolean) {
  const msgs: Msg[] = planMessages(describeEai(t.w), t.goal, bare, t.w.dom);
  let first: Step[] | null = null, last: Step[] | null = null, rounds = 0;
  const log: { steps: unknown; errors: Omit<PlanError, "literal">[] }[] = [];
  for (let r = 0; r < ROUNDS; r++) {
    rounds++;
    const res = await chatJson(MODEL, msgs);
    const parsed = parseSteps(res.json);
    const plan = typeof parsed === "string" ? null : parsed;
    if (r === 0) first = plan;
    last = plan;
    const check = plan ? run(plan, t.w, t.goal, "check", false) : null;
    const errors = check ? check.errors : [{ step: null, type: "parse" as ErrorType, reason: typeof parsed === "string" ? parsed : "" }];
    log.push({ steps: res.json, errors: errors.map(({ literal: _l, ...e }) => e) });
    if (check?.goalOk) break;
    msgs.push({ role: "assistant", content: res.text }, { role: "user", content: plan ? feedback(errors) : `JSON 모양이 틀렸다(${errors[0]!.reason}). {"steps":[{"act","args"}]} 모양으로 다시 내라.` });
  }
  const fixed = first ? repair(first, t.w, t.goal).plan : null;
  return { raw: ok(first, t.w, t.goal), repair: ok(fixed, t.w, t.goal), feedback: ok(last, t.w, t.goal), rounds, steps: first?.length ?? 0, gold_steps: t.gold?.length ?? 0, first, log };
}

async function pool<T, R>(items: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await f(items[k]!); } }));
  return out;
}

const tasks = sample(loadAll(), N);
const results = await pool(tasks, 6, async (t) => {
  try {
    const r = { id: t.id, task: t.task, goal: t.goal.map((g) => g.text), table: await variant(t, false), bare: await variant(t, true) };
    process.stdout.write(".");
    return r;
  } catch (e) { process.stdout.write("x"); return { id: t.id, task: t.task, error: String(e) }; }
});
console.log(`\n호출 ${spent.calls}번, $${spent.usd.toFixed(4)}`);
writeFileSync(new URL(`../runs/${RUN}.json`, import.meta.url), JSON.stringify({ model: MODEL, n: N, at: new Date().toISOString(), reasoning: process.env.REASONING ?? "off", domain: process.env.EAI_OURS === "1" ? "vh+noonchi" : "vh", spent, results }, null, 2) + "\n");

// 요약
const done = results.filter((r): r is Exclude<typeof r, { error: string }> => !("error" in r));
const pct = (k: number) => `${Math.round((100 * k) / done.length)}% (${k}/${done.length})`;
const count = (v: "table" | "bare", s: "raw" | "repair" | "feedback") => done.filter((r) => r[v][s].goalOk).length;
const errs = (v: "table" | "bare") => { const m: Record<string, number> = {}; for (const r of done) { const e = r[v].raw.error; if (e && !r[v].raw.goalOk) m[e] = (m[e] ?? 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", "); };
const lines = [
  `# 실험 C: EAI VirtualHome 과제 ${done.length}개 (무작위, 시드 7)`, "",
  `모델 ${MODEL} · 동작 ${process.env.EAI_OURS === "1" ? "VirtualHome + 우리 4개" : "VirtualHome만"} · 추론 ${process.env.REASONING ?? "끔"} · 호출 ${spent.calls}번 · $${spent.usd.toFixed(4)} · 실패한 과제 ${results.length - done.length}개`, "",
  "목표는 EAI 문제 파일의 :goal 그대로. 검사 통과 = 처음 상태에서 규칙대로 돌려 끝에 목표가 모두 참.", "",
  "| 프롬프트 | raw | repair | feedback | 첫 계획 오류(통과 못 한 것) |", "| --- | --- | --- | --- | --- |",
  `| PDDL 규칙 줌 | ${pct(count("table", "raw"))} | ${pct(count("table", "repair"))} | ${pct(count("table", "feedback"))} | ${errs("table")} |`,
  `| 동작 이름만 | ${pct(count("bare", "raw"))} | ${pct(count("bare", "repair"))} | ${pct(count("bare", "feedback"))} | ${errs("bare")} |`,
  "", "| 과제 | id | 표 raw | 표 repair | 표 feedback | 이름만 raw | 이름만 repair | 이름만 feedback |", "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ...done.map((r) => `| ${r.task} | ${r.id} | ${[r.table.raw, r.table.repair, r.table.feedback, r.bare.raw, r.bare.repair, r.bare.feedback].map((x) => (x.goalOk ? "통과" : x.error ?? "goal_unmet")).join(" | ")} |`),
];
writeFileSync(new URL(`../runs/${RUN}-summary.md`, import.meta.url), lines.join("\n") + "\n");
console.log(lines.slice(0, 9).join("\n"));
