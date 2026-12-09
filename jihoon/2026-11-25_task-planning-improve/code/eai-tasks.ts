// EAI VirtualHome 과제(남이 만든 시험 문제)를 우리 검사기가 읽는 World·목표로 바꾼다.
// 원본: EAI 저장소 src/virtualhome_eval/resources/virtualhome/problem_pddl/<과제>/<id>.pddl (338개, 같은 virtualhome.pddl 도메인 기준)
//       정답 계획: resources/virtualhome/gold_pddl_plan.json ("walk_towards character shower" 꼴)
// 물건 이름은 EAI 문제 파일 그대로(종류 이름, 예: fridge). 집 규칙(문 닫기·손 비우기)과 delivered는 붙이지 않는다: 목표는 EAI가 준 조건 그대로다.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DOMAIN, ME, type Entity, type World } from "./home.ts";
import { factOf, formula, isStatic, loadDomain, parseSexp, sexpText, type SExp } from "./pddl.ts";
import type { Goal } from "./goals.ts";
import type { Step } from "./simulate.ts";

/** EAI VirtualHome 도메인만(우리 동작 4개·파생 술어 없음). EAI_OURS=1이면 우리 동작을 더한 DOMAIN(v4 첫 실행과 같은 조건). */
export const VH_DOMAIN = loadDomain(new URL("../data/vh/virtualhome.pddl", import.meta.url));
const EAI_DOMAIN = process.env.EAI_OURS === "1" ? DOMAIN : VH_DOMAIN;

export interface EaiTask { id: string; task: string; w: World; goal: Goal[]; gold: Step[] | null }

/** EAI 저장소 virtualhome 자원 폴더(EAI_DIR 환경 변수로 바꿀 수 있다). */
export const EAI_DIR = process.env.EAI_DIR
  ?? "/private/tmp/claude-501/-Users-hoon-Desktop-----Noonchi-perception-lab/c1e4a0ce-9491-4ada-82b4-3c2e0ce6d396/scratchpad/ext/eai/src/virtualhome_eval/resources/virtualhome";

function section(top: SExp[], key: string): SExp[] {
  return (top.find((x) => Array.isArray(x) && x[0] === key) as SExp[] | undefined)?.slice(1) ?? [];
}

export function loadProblem(text: string, id: string, task: string, gold: string[] | null): EaiTask {
  const top = parseSexp(text)[0] as SExp[];
  const objects = new Map<string, string>();
  let pending: string[] = [];
  const objs = section(top, ":objects");
  for (let i = 0; i < objs.length; i++) {
    const t = objs[i] as string;
    if (t === "-") { const ty = objs[++i] as string; for (const n of pending) objects.set(n, ty); pending = []; } else pending.push(t);
  }
  for (const n of pending) objects.set(n, "object");
  objects.set(ME, "character");

  const facts = new Set<string>();
  for (const a of section(top, ":init")) facts.add(factOf((a as string[])[0]!, (a as string[]).slice(1)));

  const g = formula(section(top, ":goal")[0]!);
  const parts = g.k === "and" ? g.fs : [g];
  const goal: Goal[] = parts.map((f) => ({ f, text: sexpText(toSexp(f)) }));

  const entities = new Map<string, Entity>();
  for (const [o, ty] of objects) {
    if (ty === "character") continue;
    const props = [...facts].filter((f) => { const [p, ...as] = f.split(" "); return as.length === 1 && as[0] === o && isStatic(EAI_DOMAIN, p!); }).map((f) => f.split(" ")[0]!);
    entities.set(o, { id: o, type: o, vh: o, props, added: false, room: null, label: null, position: null, facing_deg: 0, footprint: null, kind: "item" });
  }
  const w: World = { name: `eai:${task}/${id}`, dom: EAI_DOMAIN, entities, objects, state: { facts, unknown: new Set() }, derived: [], hidden: new Set() };
  const steps = gold?.map((line) => { const [act, ...args] = line.trim().split(/\s+/); return { act: act!, args: args.filter((x) => x !== ME) }; }) ?? null;
  return { id, task, w, goal, gold: steps };
}

function toSexp(f: ReturnType<typeof formula>): SExp {
  if (f.k === "atom") return [f.pred, ...f.args];
  if (f.k === "not") return ["not", toSexp(f.f)];
  if (f.k === "and" || f.k === "or") return [f.k, ...f.fs.map(toSexp)];
  return [f.k, f.vars.flatMap((v) => [v.name, "-", v.type]), toSexp(f.f)];
}

export function loadAll(dir = EAI_DIR): EaiTask[] {
  const gold = JSON.parse(readFileSync(join(dir, "gold_pddl_plan.json"), "utf8")) as Record<string, string[]>;
  const out: EaiTask[] = [];
  for (const task of readdirSync(join(dir, "problem_pddl")).sort()) {
    for (const f of readdirSync(join(dir, "problem_pddl", task)).filter((x) => x.endsWith(".pddl")).sort()) {
      const id = f.replace(/\.pddl$/, "");
      out.push(loadProblem(readFileSync(join(dir, "problem_pddl", task, f), "utf8"), id, task, gold[id] ?? null));
    }
  }
  return out;
}

/** 계획 모델에 줄 집 설명(EAI 문제의 물건과 처음 사실 전부. 좌표 없음). */
export function describeEai(w: World): string {
  const ents = [...w.entities.values()];
  const known = [...w.state.facts].filter((f) => !isStatic(w.dom, f.split(" ")[0]!) || f.split(" ").length > 2).sort();
  return [
    `물건(id; 속성). 도우미 자신은 ${ME}.`, ...ents.map((e) => `- ${e.id}; ${e.props.join(",") || "속성 없음"}`),
    "", "아는 사실:", ...known.map((f) => `- ${f}`),
    "- obj_next_to는 양쪽으로 참이다(obj_next_to a b이면 obj_next_to b a).",
  ].join("\n");
}

/** 고정 시드로 n개 고르기(정답 계획이 있는 과제만). */
export function sample(tasks: EaiTask[], n: number, seed = 7): EaiTask[] {
  const pool = tasks.filter((t) => t.gold);
  let x = seed;
  const rnd = () => ((x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const out: EaiTask[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]!);
  return out;
}
