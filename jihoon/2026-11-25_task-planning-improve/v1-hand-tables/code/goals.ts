// 목표 틀 5개(EAI 모듈 ① 목표 해석의 출력 모양). 일은 작업 이름이 아니라 "끝났을 때 참이어야 할 사실"로 쓴다.
// 맥주·리모컨·아이스크림 가져오기는 모두 bring(o), 우유 넣기·컵 치우기·빨래 옮기기는 모두 put(o, dest)다.
import { fact, lit, type Literal } from "./facts.ts";
import type { World } from "./home.ts";

export type GoalSpec =
  | { template: "bring"; object: string }
  | { template: "put"; object: string; dest: string }
  | { template: "fill"; object: string; source: string }
  | { template: "device"; device: string; to: "on" | "off" }
  | { template: "guide"; topic: string };

export const GOAL_TEMPLATES = [
  "bring(object): 물건을 사용자에게 가져다준다 → delivered object (사용자가 받았거나 사용자 손이 닿는 면 위)",
  "put(object, dest): 물건을 다른 자리로 옮긴다(치우기·넣기·옮기기) → dest가 면이면 on object dest, 그릇이면 inside object dest",
  "fill(object, source): 컵 object를 source(마실 것)로 채운다 → filled object source",
  "device(device, to): 가전을 켜거나 끈다 → to가 on이면 power_on device, off면 not power_on device",
  "guide(topic): 절차를 말로 안내한다(라면 끓이기 등). 물건을 옮기는 계획이 아니다",
];

/** 목표 사실. 집 규칙 두 개는 모든 일에 같이 붙는다: 처음에 닫혀 있던 문은 닫아 둔다, 손은 비운다. */
export function goalLiterals(g: GoalSpec, w: World): Literal[] {
  const out: Literal[] = [];
  if (g.template === "bring") out.push(lit(fact("delivered", g.object)));
  else if (g.template === "put") out.push(lit(w.entities.get(g.dest)?.props.includes("surface") ? fact("on", g.object, g.dest) : fact("inside", g.object, g.dest)));
  else if (g.template === "fill") out.push(lit(fact("filled", g.object, g.source)));
  else if (g.template === "device") out.push(lit(fact("power_on", g.device), g.to === "off"));
  return [...out, ...houseRules(w)];
}

export function houseRules(w: World): Literal[] {
  return [...[...w.state.facts].filter((f) => f.startsWith("closed ")).map((f) => lit(f)), lit("handempty")];
}

export function sameGoal(a: GoalSpec | null, b: GoalSpec): boolean {
  if (!a || a.template !== b.template) return false;
  if (b.template === "guide") return true; // 안내 주제는 자유 글이라 틀만 본다
  return JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
}
