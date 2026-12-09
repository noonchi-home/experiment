// 계획을 VirtualHome PDDL 규칙으로 미리 돌린다(EAI의 실행 검사를 트윈 상태 위에서).
// 오류는 EAI 분류: 문법(parse·hallucination·arg_count), 실행(affordance·missing_step·wrong_order), 그 뒤 additional_step, goal_unmet.
//   affordance = 전제 중 변하지 않는 속성(grabbable·can_open …)이 거짓. missing_step·wrong_order = 바꿀 수 있는 사실이 거짓.
// unknown_precondition은 우리가 더한 것: 전제가 '모름'이면 확인(check)이 먼저다.
// 동작마다 규칙을 따로 쓴 코드는 없다. 고치기도 "빠진 사실을 결과로 만드는 동작"을 도메인에서 찾아 넣는다.
import { applyChange, canMake, changeOf, cloneState, effectAtoms, evalF, isStatic, litText, paramEnv, type Action, type Ctx, type Lit, type Res, type State } from "./pddl.ts";
import { ME, type World } from "./home.ts";
import type { Goal } from "./goals.ts";

export interface Step { act: string; args: string[] }
export type ErrorType = "parse" | "hallucination" | "arg_count" | "affordance" | "missing_step" | "wrong_order" | "unknown_precondition" | "goal_unmet" | "additional_step";
export interface PlanError { step: number | null; type: ErrorType; reason: string; literal?: Lit; options?: Lit[] }
export interface RunResult { executable: boolean; goalOk: boolean; errors: PlanError[]; states: State[] }

const ctx = (w: World, s: State, know: boolean): Ctx => ({ dom: w.dom, objects: w.objects, s, know });
const litVal = (w: World, s: State, l: Lit, know = false) => evalF({ k: "atom", pred: l.pred, args: l.args }, new Map(), ctx(w, s, know), l.neg).v;

export function parseSteps(raw: unknown): Step[] | string {
  const arr = (raw && typeof raw === "object" && "steps" in raw ? (raw as { steps: unknown }).steps : raw) as unknown;
  if (!Array.isArray(arr)) return "steps 배열이 없습니다";
  const out: Step[] = [];
  for (const [i, s] of arr.entries()) {
    if (!s || typeof s !== "object" || typeof (s as Step).act !== "string" || !Array.isArray((s as Step).args)) return `${i + 1}번 단계 모양이 {act, args} 가 아닙니다`;
    out.push({ act: (s as Step).act.toLowerCase(), args: (s as Step).args.map(String) });
  }
  return out;
}

/** 단계 → 동작과 모든 인자(?char = 도우미를 앞에 붙임). 문법 오류면 오류. */
function ground(st: Step, w: World): { a: Action; args: string[] } | PlanError {
  const a = w.dom.actions.get(st.act);
  if (!a) return { step: null, type: "hallucination", reason: `없는 동작 ${st.act}` };
  const withChar = a.params[0]?.type === "character";
  const args = withChar && st.args[0] === ME && st.args.length === a.params.length ? st.args.slice(1) : st.args;
  const ps = withChar ? a.params.slice(1) : a.params;
  if (args.length !== ps.length) return { step: null, type: "arg_count", reason: `${st.act}는 인자 ${ps.length}개(${ps.map((p) => p.name).join(" ")})` };
  for (const x of args) if (!w.objects.has(x) || x === ME) return { step: null, type: "hallucination", reason: `이 집에 없는 물건 ${x}` };
  return { a, args: withChar ? [ME, ...args] : args };
}

export const stepText = (s: Step) => `${s.act}(${s.args.join(", ")})`;

/** 물건이 어디 있는지(놓인 곳·든 곳) 계획 쪽에서 모르는가: 위치 사실이 '모름'뿐이고 확실한 것이 없다. */
export function placeUnknown(s: State, o: string): boolean {
  const isPlace = (f: string) => { const [p, a, b] = f.split(" "); return ((p === "obj_inside" || p === "obj_ontop") && a === o) || ((p === "holds_rh" || p === "holds_lh" || p === "has") && b === o); };
  const known = [...s.facts].some((f) => isPlace(f) && !s.unknown.has(f));
  return !known && [...s.unknown].some(isPlace);
}

/**
 * 동작 결과 적용. 우리가 더한 규칙 두 가지(VirtualHome은 모든 것을 아는 시뮬레이터라 없다):
 *  - 어디 있는지 모르는 물건 쪽으로 걸어가면, 그 결과(그 옆에 있음)도 '모름'이다.
 *  - check(x)는 x 안·위에 대해 모르던 사실을 확인한다. 다른 자리의 사실은 그대로 모른다.
 */
function doStep(s: State, a: Action, args: string[], w: World): void {
  const ch = changeOf(a, args, ctx(w, s, true));
  if (a.name === "walk_towards" && placeUnknown(s, args[1]!)) ch.unsure.push(...ch.add, ...ch.del);
  applyChange(s, ch);
  if (a.name === "check") {
    const x = args[1]!;
    const hit = [...s.unknown].filter((f) => f.split(" ").slice(1).includes(x));
    const items = new Set(hit.flatMap((f) => f.split(" ").slice(1)).filter((y) => y !== ME && y !== x));
    for (const f of hit) s.unknown.delete(f);
    // 거기서 확인한 물건이 도우미 옆인지도 이제 안다(그 물건의 다른 자리 사실은 건드리지 않는다)
    for (const f of [...s.unknown]) { const [p, c, y] = f.split(" "); if (p === "next_to" && c === ME && items.has(y!)) s.unknown.delete(f); }
  }
}

const pre = (a: Action, args: string[], s: State, w: World, know: boolean): Res => evalF(a.pre, paramEnv(a, args), ctx(w, s, know));

/** 그 상태에서 바로 할 수 있고(전제가 다 참), 하면 l이 참이 되나. */
function achieves(st: Step, s: State, w: World, l: Lit): boolean {
  const g = ground(st, w);
  if ("type" in g || pre(g.a, g.args, s, w, false).v !== true) return false;
  const t = cloneState(s);
  doStep(t, g.a, g.args, w);
  return litVal(w, t, l) === true;
}

/** 바꿀 수 있는 사실 중 먼저 볼 것(모르는 것보다 거짓인 것). */
const pick = (need: Lit[], w: World) => need.find((l) => !l.unknown && canMake(w.dom, l)) ?? need.find((l) => canMake(w.dom, l)) ?? need[0];

export function run(plan: Step[], w: World, goal: Goal[], mode: "check" | "truth" = "check", extra = true): RunResult {
  const know = mode === "check";
  const s = cloneState(w.state);
  const states: State[] = [];
  const errors: PlanError[] = [];
  let executable = true;
  for (const [i, st] of plan.entries()) {
    states.push(cloneState(s));
    const g = ground(st, w);
    if ("type" in g) { errors.push({ ...g, step: i + 1 }); executable = false; break; }
    const r = pre(g.a, g.args, s, w, know);
    if (r.v !== true) {
      let bad: PlanError;
      const fixed = r.need.filter((l) => isStatic(w.dom, l.pred));
      if (r.v === null) {
        const l = r.need.find((x) => x.unknown) ?? r.need[0]!;
        bad = { step: i + 1, type: "unknown_precondition", reason: `${st.act}의 전제 ${litText(l)}를 모름(아직 못 봄)`, literal: l };
      } else if (fixed.length) {
        const l = fixed[0]!;
        const e = w.entities.get(l.args[0]!);
        bad = { step: i + 1, type: "affordance", reason: `${st.act}의 전제 ${litText(l)}: ${l.args[0]}(${e?.vh ?? "?"})는 ${l.neg ? "" : "속성 "}${l.pred}${l.neg ? "가 참" : "가 없음"}`, literal: l };
      } else {
        const l = pick(r.need, w)!;
        const options = (r.alts ?? [r.need]).map((n) => pick(n, w)).filter((x): x is Lit => !!x && !isStatic(w.dom, x.pred));
        const later = plan.slice(i + 1).findIndex((x) => achieves(x, s, w, l));
        bad = later >= 0
          ? { step: i + 1, type: "wrong_order", reason: `${st.act}의 전제 ${litText(l)}가 거짓. ${i + 2 + later}번 단계가 그것을 만들지만 더 뒤에 있음`, literal: l, options }
          : { step: i + 1, type: "missing_step", reason: `${st.act}의 전제 ${litText(l)}가 거짓. 그것을 만드는 단계가 없음`, literal: l, options };
      }
      errors.push(bad); executable = false; break;
    }
    doStep(s, g.a, g.args, w);
  }
  states.push(cloneState(s));
  let goalOk = executable;
  if (executable) {
    for (const gl of goal) {
      const r = evalF(gl.f, new Map(), ctx(w, s, know));
      if (r.v === true) continue;
      goalOk = false;
      const l = pick(r.need, w);
      const options = (r.alts ?? [r.need]).map((n) => pick(n, w)).filter((x): x is Lit => !!x && !isStatic(w.dom, x.pred));
      errors.push({ step: null, type: "goal_unmet", reason: `끝났을 때 ${gl.text}가 참이 아님${l ? `(${litText(l)}${r.v === null ? " 모름" : ""})` : ""}`, literal: l, options });
    }
  }
  if (goalOk && extra) {
    for (let i = 0; i < plan.length; i++) {
      const r = run([...plan.slice(0, i), ...plan.slice(i + 1)], w, goal, mode, false);
      if (r.goalOk) errors.push({ step: i + 1, type: "additional_step", reason: `${stepText(plan[i]!)}를 빼도 목표가 이뤄짐` });
    }
  }
  return { executable, goalOk, errors, states };
}

/**
 * l을 참으로 만드는 동작을 도메인에서 찾는다: 결과(조건부 결과 포함)에 l의 술어가 있는 동작마다 인자를 맞춰 보고,
 * 상태 s에서 해 보아 l이 참이 되는 것 중 전제가 가장 많이 맞는 것. 없으면 null.
 */
export function achiever(l: Lit, s: State, w: World, know = false): Step | null {
  let best: { st: Step; cost: number } | null = null;
  for (const a of w.dom.actions.values()) {
    for (const atom of effectAtoms(a.eff, l.neg ? "del" : "add")) {
      if (atom.pred !== l.pred || atom.args.length !== l.args.length) continue;
      const env = new Map<string, string>();
      if (!atom.args.every((x, k) => (x.startsWith("?") ? (env.get(x) ?? l.args[k]) === l.args[k] && !!env.set(x, l.args[k]!) : x === l.args[k]))) continue;
      let envs = [env];
      for (const p of a.params) {
        if (env.has(p.name)) continue;
        const ids = p.type === "character" ? [ME] : [...w.objects].filter(([id, t]) => t === p.type && id !== ME).map(([id]) => id);
        envs = envs.flatMap((e) => ids.map((id) => new Map(e).set(p.name, id)));
      }
      for (const e of envs) {
        const args = a.params.map((p) => e.get(p.name)!);
        const t = cloneState(s);
        const r = pre(a, args, s, w, false);
        if (r.need.some((x) => isStatic(w.dom, x.pred))) continue;
        doStep(t, a, args, w);
        if (litVal(w, t, l, know) !== true) continue;
        const cost = r.v === true ? 0 : r.need.length;
        if (!best || cost < best.cost) best = { st: { act: a.name, args: a.params[0]?.type === "character" ? args.slice(1) : args }, cost };
      }
    }
  }
  return best?.st ?? null;
}

export interface Repair { kind: "insert" | "move"; at: number; step: Step; why: string }

/**
 * 고치기: 처음 오류가 빠진 단계·순서·모름·목표 미달이면, 그 사실을 만드는 동작을 도메인에서 찾아 넣는다.
 * 할 수 없는 동작(affordance)이나 없는 물건은 고치지 않는다(그건 계획 모델에 이유를 돌려준다).
 */
export function repair(plan: Step[], w: World, goal: Goal[], maxFix = 12): { plan: Step[]; repairs: Repair[]; result: RunResult } {
  const p = [...plan];
  const repairs: Repair[] = [];
  for (let n = 0; n < maxFix; n++) {
    const r = run(p, w, goal, "check", false);
    const e = r.errors[0];
    if (!e?.literal) break;
    const l = e.literal;
    const first = (s: State) => { for (const o of e.options?.length ? e.options : [l]) { const f = achiever(o, s, w); if (f) return f; } return null; };
    if (e.type === "missing_step" && e.step) {
      const fix = first(r.states[e.step - 1]!);
      if (!fix) break;
      p.splice(e.step - 1, 0, fix);
      repairs.push({ kind: "insert", at: e.step, step: fix, why: e.reason });
    } else if (e.type === "wrong_order" && e.step) {
      const s = r.states[e.step - 1]!;
      const j = p.findIndex((x, k) => k >= e.step! && (e.options?.length ? e.options : [l]).some((o) => achieves(x, s, w, o)));
      const [moved] = p.splice(j, 1);
      p.splice(e.step - 1, 0, moved!);
      repairs.push({ kind: "move", at: e.step, step: moved!, why: e.reason });
    } else if (e.type === "unknown_precondition" && e.step) {
      // 모르는 사실이 걸린 물건이 어디 안·위에 있는지(그것도 모름) 찾아, 거기를 확인한다.
      // 아니면(예: 모르는 물건 쪽으로 걸어가서 지금 어디 앞인지 모름) 그 사실을 확실히 만드는 동작을 넣는다.
      const s = r.states[e.step - 1]!;
      // 시험용 정답(본 적 없는 물건의 실제 자리, w.hidden)은 계획 쪽이 모르는 것이라 쓰지 않는다: 마지막 기록이나 짐작만 본다.
      const where = [...s.unknown].filter((f) => !w.hidden.has(f)).map((f) => f.split(" ")).find(([pr, o]) => (pr === "obj_inside" || pr === "obj_ontop") && l.args.includes(o!))?.[2];
      const fix = where ? { act: "check", args: [where] } : achiever(l, s, w, true);
      if (!fix) break;
      p.splice(e.step - 1, 0, fix);
      repairs.push({ kind: "insert", at: e.step, step: fix, why: e.reason });
    } else if (e.type === "goal_unmet") {
      // 목표 미달: 만드는 동작을, 그 전제가 맞는 가장 늦은 때에 넣는다(없으면 끝에 넣고 다음 차례에 그 전제를 채운다).
      const last = r.states[r.states.length - 1]!;
      const fix = first(last) ?? first(w.state);
      if (!fix) break;
      const g = ground(fix, w) as { a: Action; args: string[] };
      let at = p.length;
      for (let k = r.states.length - 1; k >= 1; k--) {
        if (pre(g.a, g.args, r.states[k]!, w, true).v === true) { at = k; break; }
      }
      p.splice(at, 0, fix);
      repairs.push({ kind: "insert", at: at + 1, step: fix, why: e.reason });
    } else break;
  }
  return { plan: p, repairs, result: run(p, w, goal, "check") };
}
