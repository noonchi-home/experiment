// 실험 B: 요청 22개(집 2곳) × 모델 여러 개. EAI처럼 모듈을 나눠 잰다.
//   ① 목표 해석: 말 → 목표 틀. 정답 목표와 같은가.
//   ②③ 계획: 정답 목표를 주고 계획을 받는다(①의 실수가 ②③ 점수에 섞이지 않게, EAI와 같은 방식).
//      raw = 첫 계획 그대로 / repair = 첫 계획을 PDDL 규칙으로 자동 고침 / feedback = 검사 이유를 돌려주고 다시 받음(최대 3차례, 눈치서버 PlanDraft와 같은 방식)
// 채점: 실행 가능(EAI executability, 실제 사실로 끝까지 돎), 목표 달성(EAI goal success), 검사 통과(모르는 전제를 확인하고 감까지 포함),
//      첫 계획의 오류 종류별 수, 쓸데없는 단계 수, 이동 거리(m, 직선).
// 실행: node --experimental-strip-types --env-file=<키 파일> code/run-eval.ts [모델...] → runs/eval.json, runs/summary.md
import { readFileSync, writeFileSync } from "node:fs";
import { goalOf, sameGoal, type Goal, type GoalSpec } from "./goals.ts";
import { describeWorld, distance, loadWorld, ME, type Scene, type World } from "./home.ts";
import { chatJson, spent, type Msg } from "./llm.ts";
import { feedback, goalMessages, planMessages } from "./prompts.ts";
import { parseSteps, repair, run, type ErrorType, type PlanError, type Step } from "./simulate.ts";

interface Task { id: string; home: string; say: string; goal: GoalSpec; in_scenario?: boolean }
const data = JSON.parse(readFileSync(new URL("../data/tasks.json", import.meta.url), "utf8")) as { scenes: Record<string, Scene>; tasks: Task[] };
// 기본은 가장 싼 급 모델 하나. 결과 이름은 RUN 환경 변수(기본 eval) → runs/<RUN>.json, runs/<RUN>-summary.md
const MODELS = process.argv.slice(2).length ? process.argv.slice(2) : ["qwen/qwen3.7-flash"];
export const RUN = process.env.RUN ?? "eval";
const ROUNDS = 3;

/** 이동 거리: walk_towards 단계마다 지금 선 자리에서 그 자리까지. */
function travel(plan: Step[], w: World): number {
  let at = [...w.state.facts].find((f) => f.startsWith(`next_to ${ME} `))!.split(" ")[2]!;
  let m = 0;
  for (const s of plan) if (s.act === "walk_towards" && w.entities.get(s.args[0]!)?.position) { m += distance(w, at, s.args[0]!); at = s.args[0]!; }
  return Math.round(m * 10) / 10;
}

function score(plan: Step[] | null, w: World, goal: Goal[]) {
  if (!plan) return { executable: false, goalOk: false, checkOk: false, steps: 0, extra: 0, travel_m: 0, errors: [{ step: null, type: "parse" as ErrorType, reason: "계획 모양이 틀림" }] as PlanError[] };
  const truth = run(plan, w, goal, "truth");
  const check = run(plan, w, goal, "check");
  return {
    executable: truth.executable, goalOk: truth.goalOk, checkOk: check.goalOk, steps: plan.length,
    extra: truth.errors.filter((e) => e.type === "additional_step").length, travel_m: travel(plan, w),
    errors: check.errors.map(({ literal: _l, ...e }) => e),
  };
}

async function oneTask(model: string, t: Task) {
  const w = loadWorld(data.scenes[t.home]!);
  const world = describeWorld(w);
  // ① 목표 해석
  const g = await chatJson(model, goalMessages(world, t.say));
  const goalOut = g.json as GoalSpec | null;
  const goalOk = sameGoal(goalOut, t.goal);
  if (t.goal.template === "guide") return { id: t.id, model, say: t.say, goal: { out: goalOut, ok: goalOk }, plan: null };
  // ②③ 계획(정답 목표로). table = VirtualHome PDDL 글을 준 프롬프트, bare = 동작 이름과 인자만(지금 눈치서버 방식)
  const goal = goalOf(t.goal, w);
  const plans = {
    table: await planVariant(model, w, world, goal, false),
    bare: await planVariant(model, w, world, goal, true),
  };
  return {
    id: t.id, model, say: t.say, in_scenario: !!t.in_scenario, home: t.home,
    goal: { out: goalOut, ok: goalOk, facts: goal.filter((g) => !g.house).map((g) => g.text) }, plan: plans,
  };
}

async function planVariant(model: string, w: World, world: string, goal: Goal[], bare: boolean) {
  const msgs: Msg[] = planMessages(world, goal, bare);
  const rounds: { steps: unknown; errors: PlanError[]; ms: number }[] = [];
  let first: Step[] | null = null, last: Step[] | null = null;
  for (let r = 0; r < ROUNDS; r++) {
    const res = await chatJson(model, msgs);
    const parsed = parseSteps(res.json);
    const plan = typeof parsed === "string" ? null : parsed;
    if (r === 0) first = plan;
    last = plan;
    const check = plan ? run(plan, w, goal, "check", false) : null;
    const errors = check ? check.errors : [{ step: null, type: "parse" as ErrorType, reason: typeof parsed === "string" ? parsed : "" }];
    rounds.push({ steps: res.json, errors: errors.map(({ literal: _l, ...e }) => e), ms: res.ms });
    if (check?.goalOk) break;
    msgs.push({ role: "assistant", content: res.text }, { role: "user", content: plan ? feedback(errors) : `JSON 모양이 틀렸다(${errors[0]!.reason}). {"steps":[{"act","args"}]} 모양으로 다시 내라.` });
  }
  const fixed = first ? repair(first, w, goal).plan : null;
  return { first, fixed, last, rounds: rounds.length, raw: score(first, w, goal), repair: score(fixed, w, goal), feedback: score(last, w, goal), log: rounds };
}

async function pool<T, R>(items: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await f(items[k]!); } }));
  return out;
}

const jobs = MODELS.flatMap((m) => data.tasks.map((t) => ({ m, t })));
const results = await pool(jobs, 6, async ({ m, t }) => {
  try { const r = await oneTask(m, t); process.stdout.write("."); return r; }
  catch (e) { process.stdout.write("x"); return { id: t.id, model: m, say: t.say, error: String(e) }; }
});
console.log(`호출 ${spent.calls}번, $${spent.usd.toFixed(4)}`);
writeFileSync(new URL(`../runs/${RUN}.json`, import.meta.url), JSON.stringify({ models: MODELS, at: new Date().toISOString(), reasoning: process.env.REASONING ?? "off", spent, results }, null, 2) + "\n");
export type EvalResult = Awaited<ReturnType<typeof oneTask>> & { error?: string };

await import("./summarize.ts");
