// 계획을 사실 목록 위에서 미리 돌린다(EAI의 시뮬레이터 실행 검사를 트윈 사실 목록으로 바꾼 것).
// 오류는 EAI 분류를 따른다: 문법(parse·hallucination·arg_count), 실행(affordance·missing_step·wrong_order), 그 뒤 additional_step, goal_unmet.
// unknown_precondition은 우리가 더한 것: 전제가 '모름'이면 확인(look)이나 질문이 먼저다.
import { ACTION } from "./actions.ts";
import { apply, clone, holds, litHolds, show, type Literal, type State } from "./facts.ts";
import type { World } from "./home.ts";

export interface Step { act: string; args: string[] }
export type ErrorType = "parse" | "hallucination" | "arg_count" | "affordance" | "missing_step" | "wrong_order" | "unknown_precondition" | "goal_unmet" | "additional_step";
export interface PlanError { step: number | null; type: ErrorType; reason: string; literal?: Literal }
export interface RunResult {
  executable: boolean;      // 처음 오류 없이 끝까지 돌았나
  goalOk: boolean;          // 끝 상태가 목표를 만족하나
  errors: PlanError[];      // 실행 오류는 처음 하나만(EAI처럼 거기서 멈춤), 그 뒤 목표·쓸데없는 단계
  states: State[];          // states[i] = i번 단계 앞 상태
}

/** 모델 출력 → 단계 목록. 모양이 틀리면 parse 오류 글. */
export function parseSteps(raw: unknown): Step[] | string {
  const arr = (raw && typeof raw === "object" && "steps" in raw ? (raw as { steps: unknown }).steps : raw) as unknown;
  if (!Array.isArray(arr)) return "steps 배열이 없습니다";
  const out: Step[] = [];
  for (const [i, s] of arr.entries()) {
    if (!s || typeof s !== "object" || typeof (s as Step).act !== "string" || !Array.isArray((s as Step).args)) return `${i + 1}번 단계 모양이 {act, args} 가 아닙니다`;
    out.push({ act: (s as Step).act, args: (s as Step).args.map(String) });
  }
  return out;
}

/** 한 단계의 결과를 상태에 적용(look은 그 자리 위·안의 모르는 사실을 확인한다). */
function step(s: State, st: Step, w: World): void {
  const def = ACTION.get(st.act)!;
  const { add, del } = def.eff(st.args, s, w);
  apply(s, add, del);
  if (st.act === "look") {
    const x = st.args[0]!;
    for (const f of [...s.unknown]) if (f.split(" ")[2] === x) s.unknown.delete(f);
  }
}

/** 문법·종류 검사(상태와 무관). */
function staticError(st: Step, w: World): PlanError | null {
  const def = ACTION.get(st.act);
  if (!def) return { step: null, type: "hallucination", reason: `없는 동작 ${st.act}` };
  if (st.args.length !== def.params.length) return { step: null, type: "arg_count", reason: `${st.act}는 인자 ${def.params.length}개(${def.params.map((p) => p.name).join(", ")})` };
  for (const [k, a] of st.args.entries()) {
    const e = w.entities.get(a);
    if (!e) return { step: null, type: "hallucination", reason: `이 집에 없는 물건 ${a}` };
    const need = def.params[k]!.needs.filter((p) => !e.props.includes(p));
    if (need.length) return { step: null, type: "affordance", reason: `${a}(${e.type})는 ${need.join(",")}가 아니라 ${st.act}의 ${def.params[k]!.name}가 될 수 없음` };
  }
  return null;
}

/** 단계가 그 상태에서 바로 할 수 있고(전제가 다 참), 하면 사실 l이 참이 되나. 순서 틀림은 "뒤의 단계를 앞으로 당기면 되는" 경우만이다. */
function achieves(st: Step, s: State, w: World, l: Literal): boolean {
  if (!ACTION.has(st.act) || staticError(st, w)) return false;
  if (ACTION.get(st.act)!.pre(st.args, s, w).some((p) => litHolds(s, p) !== true)) return false;
  const t = clone(s);
  step(t, st, w);
  return litHolds(t, l) === true;
}

/**
 * 계획을 돌린다. mode check = 계획 쪽에서 아는 사실로(모르는 전제는 오류), truth = 실제 사실로(채점용).
 * extra=false면 쓸데없는 단계 찾기를 건너뛴다(안에서 다시 부를 때).
 */
export function run(plan: Step[], w: World, goal: Literal[], mode: "check" | "truth" = "check", extra = true): RunResult {
  const s = clone(w.state);
  const states: State[] = [];
  const errors: PlanError[] = [];
  let executable = true;
  for (const [i, st] of plan.entries()) {
    states.push(clone(s));
    const se = staticError(st, w);
    if (se) { errors.push({ ...se, step: i + 1 }); executable = false; break; }
    const def = ACTION.get(st.act)!;
    let bad: PlanError | null = null;
    for (const l of def.pre(st.args, s, w)) {
      const v = litHolds(s, l, mode === "check");
      if (v === true) continue;
      if (v === null) { bad = { step: i + 1, type: "unknown_precondition", reason: `${st.act}의 전제 ${show(l)}를 모름(아직 못 봄)`, literal: l }; break; }
      const later = plan.slice(i + 1).findIndex((x) => achieves(x, s, w, l));
      bad = later >= 0
        ? { step: i + 1, type: "wrong_order", reason: `${st.act}의 전제 ${show(l)}가 거짓. ${i + 2 + later}번 단계가 그것을 만들지만 더 뒤에 있음`, literal: l }
        : { step: i + 1, type: "missing_step", reason: `${st.act}의 전제 ${show(l)}가 거짓. 그것을 만드는 단계가 없음`, literal: l };
      break;
    }
    if (bad) { errors.push(bad); executable = false; break; }
    step(s, st, w);
  }
  states.push(clone(s));
  const unmet = executable ? goal.filter((l) => litHolds(s, l) !== true) : goal;
  if (executable) for (const l of unmet) errors.push({ step: null, type: "goal_unmet", reason: `끝났을 때 ${show(l)}가 참이 아님`, literal: l });
  const goalOk = executable && unmet.length === 0;
  if (goalOk && extra) {
    for (let i = 0; i < plan.length; i++) {
      const r = run([...plan.slice(0, i), ...plan.slice(i + 1)], w, goal, mode, false);
      if (r.goalOk) errors.push({ step: i + 1, type: "additional_step", reason: `${plan[i]!.act}(${plan[i]!.args.join(", ")})를 빼도 목표가 이뤄짐` });
    }
  }
  return { executable, goalOk, errors, states };
}

/** 빠진 전제를 채우는 기본 동작(표에서 찾는다). 없으면 null. */
function achieverFor(l: Literal, w: World): Step | null {
  const [pred, a, b] = l.fact.split(" ");
  if (pred === "near" && !l.neg) return { act: "go", args: [a!] };
  if (pred === "closed" && l.neg) return { act: "open", args: [a!] };
  if (pred === "closed" && !l.neg) return { act: "close", args: [a!] };
  void b; void w;
  return null;
}

export interface Repair { kind: "insert" | "move"; at: number; step: Step; why: string }

/**
 * 고치기: 처음 오류가 빠진 단계·순서·모름·닫지 않은 문이면 표에서 그 사실을 만드는 동작을 찾아 넣는다.
 * 물건을 집는 순서나 목표 자체가 틀린 것은 고치지 않는다(그건 계획 모델에 이유를 돌려준다).
 */
export function repair(plan: Step[], w: World, goal: Literal[], maxFix = 12): { plan: Step[]; repairs: Repair[]; result: RunResult } {
  let p = [...plan];
  const repairs: Repair[] = [];
  for (let n = 0; n < maxFix; n++) {
    const r = run(p, w, goal, "check", false);
    const e = r.errors[0];
    if (!e) break;
    const l = e.literal;
    if ((e.type === "missing_step") && l && e.step) {
      const fix = achieverFor(l, w);
      if (!fix) break;
      p.splice(e.step - 1, 0, fix);
      repairs.push({ kind: "insert", at: e.step, step: fix, why: e.reason });
    } else if (e.type === "wrong_order" && l && e.step) {
      const s = r.states[e.step - 1]!;
      const j = p.findIndex((x, k) => k >= e.step! && achieves(x, s, w, l));
      const [moved] = p.splice(j, 1);
      p.splice(e.step - 1, 0, moved!);
      repairs.push({ kind: "move", at: e.step, step: moved!, why: e.reason });
    } else if (e.type === "unknown_precondition" && l && e.step) {
      const where = l.fact.split(" ")[2];
      if (!where) break;
      const fix = { act: "look", args: [where] };
      p.splice(e.step - 1, 0, fix);
      repairs.push({ kind: "insert", at: e.step, step: fix, why: e.reason });
    } else if (e.type === "goal_unmet" && l && l.fact.startsWith("closed ") && !l.neg) {
      // 닫지 않은 문: 그 앞에 서 있고 문이 열려 있던 마지막 때 바로 닫는다(없으면 끝에 가서 닫는다).
      const c = l.fact.split(" ")[1]!;
      let at = -1;
      for (let k = r.states.length - 1; k >= 1; k--) {
        const s = r.states[k]!;
        if (holds(s, `near ${c}`) && !holds(s, `closed ${c}`)) { at = k; break; }
      }
      const fix = at >= 0 ? [{ act: "close", args: [c] }] : [{ act: "go", args: [c] }, { act: "close", args: [c] }];
      const pos = at >= 0 ? at : p.length;
      p.splice(pos, 0, ...fix);
      for (const [k, f] of fix.entries()) repairs.push({ kind: "insert", at: pos + k + 1, step: f, why: e.reason });
    } else break;
  }
  return { plan: p, repairs, result: run(p, w, goal, "check") };
}
