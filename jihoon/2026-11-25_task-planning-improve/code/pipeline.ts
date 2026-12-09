// 전체 흐름(EAI 틀 + 자리 모르는 물건만 두 번 묻기):
//   1. 물건 자리를 알면(트윈·World State로 봄)            → EAI대로 계획·검사                (mode known)
//   2. 말에 자리가 있으면("냉장고에서 맥주")               → 그 자리를 믿고 EAI대로              (mode stated)
//   3. 모르면 후보 하나(방 → 가구, locate.ts)를 '모름'으로 넣고 계획 → 확인(check)에서 없으면
//      그 가구를 빼고 다음 후보, 지금 선 자리에서 다시 계획                                   (mode guessed)
// 실행은 흉내다: 시험용 정답(home.ts hidden)으로 확인 단계에서 있나 없나만 본다.
import { goalOf, type Goal, type GoalSpec } from "./goals.ts";
import type { World } from "./home.ts";
import { guess, isLost, setGuess, setStated, type Ask, type Candidate } from "./locate.ts";
import { cloneState, factOf } from "./pddl.ts";
import { repair, run, type Step } from "./simulate.ts";

export type Planner = (w: World, goal: Goal[]) => Promise<Step[]> | Step[];

/** LLM 대신 쓰는 계획기(시험용): 빈 계획을 도메인 규칙으로 채운다. 실제로는 prompts.ts planMessages로 LLM에 받고 simulate.ts로 검사·고친다. */
export const rulePlanner: Planner = (w, goal) => repair([], w, goal, 40).plan;

export interface Attempt { candidate: Candidate; plan: Step[]; found: boolean }
export interface Outcome {
  mode: "known" | "stated" | "guessed";
  /** 마지막에 짠 계획(그 차례의 처음 상태부터). */
  plan: Step[];
  /** 실제로 한 단계 전부(빗나간 후보의 확인까지 포함). */
  done: Step[];
  attempts: Attempt[];
  ok: boolean;
  reason?: string;
}

function lostObjects(spec: GoalSpec, w: World): string[] {
  const ids = spec.template === "bring" || spec.template === "put" ? [spec.object] : spec.template === "fill" ? [spec.object, spec.source] : [];
  return ids.filter((o) => isLost(w.state, o));
}

/** 계획을 끝까지 했을 때: 실제로 목표가 되고(truth), 계획 쪽 검사도 통과하는가(모르는 것을 확인 없이 쓰지 않음). */
function finish(plan: Step[], w: World, goal: Goal[]) {
  const truth = run(plan, w, goal, "truth", false);
  const check = run(plan, w, goal, "check", false);
  return { ok: truth.goalOk && check.goalOk, reason: !check.goalOk ? check.errors[0]?.reason : !truth.goalOk ? truth.errors[0]?.reason : undefined };
}

export async function handle(spec: GoalSpec, w0: World, o: { ask: Ask; plan?: Planner; maxTries?: number }): Promise<Outcome> {
  const planner = o.plan ?? rulePlanner;
  let w: World = { ...w0, state: cloneState(w0.state), hidden: new Set(w0.hidden) };
  const goal = goalOf(spec, w);
  const lost = lostObjects(spec, w);

  if (lost.length === 0) {
    const plan = await planner(w, goal);
    return { mode: "known", plan, done: plan, attempts: [], ...finish(plan, w, goal) };
  }
  if (lost.length > 1) return { mode: "guessed", plan: [], done: [], attempts: [], ok: false, reason: `자리 모르는 물건이 둘 이상(${lost.join(", ")}): 아직 하나만 다룸` };
  const obj = lost[0]!;

  const from = "from" in spec ? spec.from : undefined;
  if (from) {
    setStated(w, w.state, obj, from);
    const plan = await planner(w, goal);
    return { mode: "stated", plan, done: plan, attempts: [], ...finish(plan, w, goal) };
  }

  const tried: string[] = [];
  const attempts: Attempt[] = [];
  const done: Step[] = [];
  for (let i = 0; i < (o.maxTries ?? 3); i++) {
    const c = await guess(w, obj, o.ask, tried);
    if (!c) return { mode: "guessed", plan: [], done, attempts, ok: false, reason: "후보 없음(답이 보기에 없거나 none)" };
    setGuess(w, obj, c);
    const plan = await planner(w, goal);
    const there = w.state.facts.has(factOf(c.relation, [obj, c.place]));
    attempts.push({ candidate: c, plan, found: there });
    const k = plan.findIndex((s) => s.act === "check" && s.args[0] === c.place);
    if (there || k < 0) {
      done.push(...plan);
      return { mode: "guessed", plan, done, attempts, ...finish(plan, w, goal) };
    }
    // 빗나감: 확인 단계까지 실제로 하고(문 열고 봄), 그 가구를 빼고 지금 상태에서 다시
    const r = run(plan.slice(0, k + 1), w, goal, "truth", false);
    if (!r.executable) return { mode: "guessed", plan, done, attempts, ok: false, reason: r.errors[0]?.reason };
    done.push(...plan.slice(0, k + 1));
    w = { ...w, state: r.states[r.states.length - 1]! };
    tried.push(c.place);
  }
  return { mode: "guessed", plan: [], done, attempts, ok: false, reason: `후보 ${o.maxTries ?? 3}개를 다 봤지만 없음` };
}
