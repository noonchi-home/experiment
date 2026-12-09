// 목표 틀 5개(EAI 모듈 ① 목표 해석의 출력 모양) → VirtualHome 술어로 쓴 끝 상태 조건(EAI의 node·edge goal).
// 맥주·리모컨·아이스크림 가져오기는 모두 bring(o), 우유 넣기·컵 치우기·빨래 옮기기는 모두 put(o, dest)다.
// (틀을 없애고 EAI처럼 술어 조합을 바로 받는 것은 다음 단계. 이번에는 ②③ 계획 쪽 규칙만 VirtualHome으로 바꿨다.)
import { formula, parseSexp, type Formula } from "./pddl.ts";
import { ME, type World } from "./home.ts";

export type GoalSpec =
  | { template: "bring"; object: string; from?: string }
  | { template: "put"; object: string; dest: string; from?: string }
  | { template: "fill"; object: string; source: string }
  | { template: "device"; device: string; to: "on" | "off" }
  | { template: "guide"; topic: string };

export const GOAL_TEMPLATES = [
  "bring(object, from?): 물건을 사용자에게 가져다준다. 말에 꺼낼 자리가 있으면 from에 그 가구 id(\"냉장고에서 맥주\" → from 냉장고)",
  "put(object, dest, from?): 물건을 다른 자리로 옮긴다(치우기·넣기·옮기기·꽂기). from은 bring과 같다",
  "fill(object, source): 컵 object에 source(마실 것)를 따른다",
  "device(device, to): 가전을 켜거나(on) 끈다(off)",
  "guide(topic): 절차를 말로 안내한다(라면 끓이기 등). 물건을 옮기는 계획이 아니다",
];

export interface Goal { f: Formula; text: string; house?: boolean }

const g = (text: string, house = false): Goal => ({ f: formula(parseSexp(text)[0]!), text, house });

/** 목표 조건. 집 규칙 두 개는 모든 일에 붙는다: 처음 닫혀 있던 가구·가전 문은 닫아 둔다, 손은 비운다. */
export function goalOf(spec: GoalSpec, w: World): Goal[] {
  const out: Goal[] = [];
  if (spec.template === "bring") out.push(g(`(delivered ${spec.object})`));
  else if (spec.template === "put") {
    const p = w.entities.get(spec.dest)?.props ?? [];
    const rel = [...(p.includes("surfaces") ? [`(obj_ontop ${spec.object} ${spec.dest})`] : []), ...(p.includes("containers") ? [`(obj_inside ${spec.object} ${spec.dest})`] : [])];
    if (!rel.length) throw new Error(`${spec.dest}는 surfaces도 containers도 아님`);
    out.push(g(rel.length === 1 ? rel[0]! : `(or ${rel.join(" ")})`));
  } else if (spec.template === "fill") out.push(g(`(obj_inside ${spec.source} ${spec.object})`)); // VirtualHome pour의 결과
  else if (spec.template === "device") out.push(g(`(${spec.to} ${spec.device})`));
  return [...out, ...houseRules(w)];
}

export function houseRules(w: World): Goal[] {
  const doors = [...w.state.facts].filter((f) => f.startsWith("closed ")).map((f) => f.split(" ")[1]!)
    .filter((id) => w.entities.get(id)?.kind === "furniture");
  return [...doors.map((id) => g(`(closed ${id})`, true)), g(`(hands_free ${ME})`, true)];
}

export function sameGoal(a: GoalSpec | null, b: GoalSpec): boolean {
  if (!a || a.template !== b.template) return false;
  if (b.template === "guide") return true;
  return JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
}
