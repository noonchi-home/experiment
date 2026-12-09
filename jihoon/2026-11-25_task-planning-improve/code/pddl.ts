// PDDL 도메인 파일을 읽고 계산한다. VirtualHome 도메인(data/vh/virtualhome.pddl)이 쓰는 문법만:
//   :typing, and·or·not·exists·forall, when(조건부 결과), forall 결과, 그리고 :derived(파생 술어, data/noonchi.pddl).
// 동작 규칙은 코드에 없다. 모두 .pddl 파일에서 온다.
// 사실은 "술어 인자…" 글이다(예: "obj_inside beer_1 fridge_1"). 값은 참·거짓·모름(null) 세 가지(모름은 Kleene 논리).
import { readFileSync } from "node:fs";

export type SExp = string | SExp[];

export function parseSexp(src: string): SExp[] {
  const toks = src.replace(/;[^\n]*/g, "").replace(/\(/g, " ( ").replace(/\)/g, " ) ").split(/\s+/).filter(Boolean);
  let i = 0;
  const read = (): SExp => {
    const t = toks[i++];
    if (t === undefined) throw new Error("PDDL: 괄호가 닫히지 않음");
    if (t === ")") throw new Error("PDDL: 닫는 괄호가 남음");
    if (t !== "(") return t.toLowerCase();
    const out: SExp[] = [];
    while (toks[i] !== ")") out.push(read());
    i++;
    return out;
  };
  const out: SExp[] = [];
  while (i < toks.length) out.push(read());
  return out;
}

export const sexpText = (x: SExp): string => (Array.isArray(x) ? `(${x.map(sexpText).join(" ")})` : x);

export interface Param { name: string; type: string }
export type Formula =
  | { k: "atom"; pred: string; args: string[] }
  | { k: "not"; f: Formula }
  | { k: "and" | "or"; fs: Formula[] }
  | { k: "exists" | "forall"; vars: Param[]; f: Formula };
export type Effect =
  | { k: "add" | "del"; pred: string; args: string[] }
  | { k: "and"; es: Effect[] }
  | { k: "when"; cond: Formula; e: Effect }
  | { k: "forall"; vars: Param[]; e: Effect };

export interface Action { name: string; params: Param[]; pre: Formula; eff: Effect; text: string; from: string }
export interface Derived { name: string; params: Param[]; f: Formula; text: string }
export interface Domain {
  actions: Map<string, Action>;
  derived: Map<string, Derived>;
  /** 어떤 동작이 참으로 만들 수 있는 술어 / 거짓으로 만들 수 있는 술어. 어디에도 없으면 변하지 않는 속성(grabbable 등). */
  adds: Set<string>;
  dels: Set<string>;
}

function typed(l: SExp[]): Param[] {
  const out: Param[] = [];
  let pending: string[] = [];
  for (let i = 0; i < l.length; i++) {
    const t = l[i] as string;
    if (t === "-") { const ty = l[++i] as string; out.push(...pending.map((name) => ({ name, type: ty }))); pending = []; }
    else pending.push(t);
  }
  return [...out, ...pending.map((name) => ({ name, type: "object" }))];
}

export function formula(x: SExp): Formula {
  if (!Array.isArray(x) || x.length === 0) return { k: "and", fs: [] };
  const [h, ...r] = x as [string, ...SExp[]];
  if (h === "and" || h === "or") return { k: h, fs: r.map(formula) };
  if (h === "not") return { k: "not", f: formula(r[0]!) };
  if (h === "exists" || h === "forall") return { k: h, vars: typed(r[0] as SExp[]), f: formula(r[1]!) };
  return { k: "atom", pred: h, args: r as string[] };
}

function effect(x: SExp): Effect {
  if (!Array.isArray(x) || x.length === 0) return { k: "and", es: [] };
  const [h, ...r] = x as [string, ...SExp[]];
  if (h === "and") return { k: "and", es: r.map(effect) };
  if (h === "when") return { k: "when", cond: formula(r[0]!), e: effect(r[1]!) };
  if (h === "forall") return { k: "forall", vars: typed(r[0] as SExp[]), e: effect(r[1]!) };
  if (h === "not") { const a = r[0] as string[]; return { k: "del", pred: a[0]!, args: a.slice(1) }; }
  return { k: "add", pred: h, args: r as string[] };
}

function effectPreds(e: Effect, adds: Set<string>, dels: Set<string>): void {
  if (e.k === "add") adds.add(e.pred);
  else if (e.k === "del") dels.add(e.pred);
  else if (e.k === "and") e.es.forEach((x) => effectPreds(x, adds, dels));
  else effectPreds(e.e, adds, dels);
}

/** .pddl 파일 여러 개를 한 도메인으로 합친다(뒤 파일이 같은 이름을 다시 쓰면 오류). */
export function loadDomain(...files: URL[]): Domain {
  const dom: Domain = { actions: new Map(), derived: new Map(), adds: new Set(), dels: new Set() };
  for (const file of files) {
    const from = file.pathname.split("/").pop()!;
    for (const top of parseSexp(readFileSync(file, "utf8"))) {
      for (const part of (top as SExp[]).slice(1)) {
        if (!Array.isArray(part)) continue;
        if (part[0] === ":action") {
          const name = part[1] as string;
          const get = (k: string) => { const i = part.indexOf(k); return i >= 0 ? part[i + 1]! : []; };
          if (dom.actions.has(name)) throw new Error(`PDDL: 동작 ${name}이 두 번 나옴`);
          dom.actions.set(name, { name, params: typed(get(":parameters") as SExp[]), pre: formula(get(":precondition")), eff: effect(get(":effect")), text: sexpText(part), from });
        } else if (part[0] === ":derived") {
          const head = part[1] as SExp[];
          dom.derived.set(head[0] as string, { name: head[0] as string, params: typed(head.slice(1)), f: formula(part[2]!), text: sexpText(part) });
        }
      }
    }
  }
  for (const a of dom.actions.values()) effectPreds(a.eff, dom.adds, dom.dels);
  return dom;
}

// ---- 계산 ----

export type V = boolean | null;
export interface State { facts: Set<string>; unknown: Set<string> }
/** 땅 사실 하나(참이어야 할 것 또는 거짓이어야 할 것). */
export interface Lit { pred: string; args: string[]; neg: boolean; unknown?: boolean }
export interface Ctx { dom: Domain; objects: Map<string, string>; s: State; know: boolean }

export const factOf = (pred: string, args: string[]) => [pred, ...args].join(" ");
export const litText = (l: Lit) => `${l.neg ? "not " : ""}${factOf(l.pred, l.args)}`;
export const isStatic = (dom: Domain, pred: string) => !dom.adds.has(pred) && !dom.dels.has(pred) && !dom.derived.has(pred);
export const canMake = (dom: Domain, l: Lit) => (l.neg ? dom.dels : dom.adds).has(l.pred);

export function cloneState(s: State): State {
  return { facts: new Set(s.facts), unknown: new Set(s.unknown) };
}

/** 결과: 값과, 참이 아니면 그것을 참으로 만들려면 바꿔야 할 사실들(가장 적은 쪽). alts = 맨 위가 or면 갈래마다의 need(싼 순서). */
export interface Res { v: V; need: Lit[]; alts?: Lit[][] }

const bindArg = (a: string, env: Map<string, string>) => (a.startsWith("?") ? (env.get(a) ?? a) : a);

function groundings(vars: Param[], env: Map<string, string>, c: Ctx): Map<string, string>[] {
  let envs = [env];
  for (const p of vars) {
    const ids = [...c.objects].filter(([, t]) => t === p.type).map(([id]) => id);
    envs = envs.flatMap((e) => ids.map((id) => new Map(e).set(p.name, id)));
  }
  return envs;
}

/** 바꿔야 할 사실 목록의 비용: 변하지 않는 속성은 바꿀 수 없음, 만드는 동작이 없는 사실은 거의 불가, 모르는 사실은 참일 수도 있음. */
function cost(need: Lit[], dom: Domain): number {
  return need.reduce((a, l) => a + (isStatic(dom, l.pred) ? 1000 : !canMake(dom, l) ? 100 : l.unknown ? 0.5 : 1), 0);
}

function combine(conj: boolean, rs: Res[], dom: Domain): Res {
  if (conj) {
    if (rs.every((r) => r.v === true)) return { v: true, need: [] };
    const bad = rs.filter((r) => r.v !== true);
    return { v: bad.some((r) => r.v === false) ? false : null, need: bad.flatMap((r) => r.need), ...(bad.length === 1 && bad[0]!.alts ? { alts: bad[0]!.alts } : {}) };
  }
  if (rs.some((r) => r.v === true)) return { v: true, need: [] };
  if (rs.length === 0) return { v: false, need: [] };
  const v = rs.some((r) => r.v === null) ? null : false;
  // 모름이면 모르는 갈래 중에서(그 갈래가 참일 수 있다)
  const alts = (v === null ? rs.filter((r) => r.v === null) : rs).map((r) => r.need).sort((a, b) => cost(a, dom) - cost(b, dom));
  return { v, need: alts[0]!, alts };
}

export function evalF(f: Formula, env: Map<string, string>, c: Ctx, neg = false): Res {
  switch (f.k) {
    case "atom": {
      const args = f.args.map((a) => bindArg(a, env));
      const d = c.dom.derived.get(f.pred);
      if (d) return evalF(d.f, new Map(d.params.map((p, i) => [p.name, args[i]!])), c, neg);
      const fa = factOf(f.pred, args);
      const unknown = c.know && c.s.unknown.has(fa);
      const v: V = unknown ? null : c.s.facts.has(fa) !== neg;
      return { v, need: v === true ? [] : [{ pred: f.pred, args, neg, ...(unknown ? { unknown } : {}) }] };
    }
    case "not": return evalF(f.f, env, c, !neg);
    case "and": case "or": return combine((f.k === "and") !== neg, f.fs.map((g) => evalF(g, env, c, neg)), c.dom);
    case "exists": case "forall": return combine((f.k === "forall") !== neg, groundings(f.vars, env, c).map((e) => evalF(f.f, e, c, neg)), c.dom);
  }
}

export const paramEnv = (a: Action, args: string[]) => new Map(a.params.map((p, i) => [p.name, args[i]!]));

export interface Change { add: string[]; del: string[]; unsure: string[] }

function collect(e: Effect, env: Map<string, string>, c: Ctx, out: Change): void {
  if (e.k === "add" || e.k === "del") { out[e.k].push(factOf(e.pred, e.args.map((a) => bindArg(a, env)))); return; }
  if (e.k === "and") { for (const x of e.es) collect(x, env, c, out); return; }
  if (e.k === "forall") { for (const g of groundings(e.vars, env, c)) collect(e.e, g, c, out); return; }
  // when: 조건은 동작 직전 상태로 본다(PDDL). 실제 값으로 결과를 정하고, 계획 쪽에서 조건을 모르면 그 결과도 '모름'이 된다.
  const truth = evalF(e.cond, env, { ...c, know: false }).v;
  const belief = evalF(e.cond, env, { ...c, know: true }).v;
  if (!truth && belief !== null) return;
  const sub: Change = { add: [], del: [], unsure: [] };
  collect(e.e, env, c, sub);
  if (truth) { out.add.push(...sub.add); out.del.push(...sub.del); }
  out.unsure.push(...sub.unsure, ...(belief === null ? [...sub.add, ...sub.del] : []));
}

/** 동작의 결과(땅 사실). args는 동작의 모든 인자(?char 포함). */
export function changeOf(a: Action, args: string[], c: Ctx): Change {
  const out: Change = { add: [], del: [], unsure: [] };
  collect(a.eff, paramEnv(a, args), c, out);
  return out;
}

/** 결과 적용: 지울 것 먼저, 그다음 더할 것(PDDL 관례). 계획 쪽에서 아는 결과면 '모름'에서 뺀다. */
export function applyChange(s: State, ch: Change): void {
  for (const f of ch.del) { s.facts.delete(f); s.unknown.delete(f); }
  for (const f of ch.add) { s.facts.add(f); s.unknown.delete(f); }
  for (const f of ch.unsure) s.unknown.add(f);
}

/** 결과 안에서 술어가 같은 사실 틀(조건부 결과 포함, forall 결과 제외): 빠진 사실을 만들 동작을 찾을 때 쓴다. */
export function effectAtoms(e: Effect, polarity: "add" | "del"): { pred: string; args: string[] }[] {
  if (e.k === "add" || e.k === "del") return e.k === polarity ? [{ pred: e.pred, args: e.args }] : [];
  if (e.k === "and") return e.es.flatMap((x) => effectAtoms(x, polarity));
  if (e.k === "when") return effectAtoms(e.e, polarity);
  return [];
}
