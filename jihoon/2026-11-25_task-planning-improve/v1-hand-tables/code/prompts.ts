// 프롬프트는 집·일과 상관없이 하나다. 작업 이름, 예시 시나리오, 맥주 같은 특정 물건은 넣지 않는다.
// 집마다 바뀌는 것은 describeWorld(물건과 사실)와 목표 사실뿐이다.
import { ACTIONS } from "./actions.ts";
import { show, type Literal } from "./facts.ts";
import { GOAL_TEMPLATES } from "./goals.ts";
import type { Msg } from "./llm.ts";
import type { PlanError } from "./simulate.ts";

export const GOAL_SYSTEM = [
  "당신은 집안일 도우미의 목표 해석 모듈이다. 사용자의 말을 아래 목표 틀 하나로 바꾼다.",
  "목표 틀:", ...GOAL_TEMPLATES.map((t) => `- ${t}`),
  "인자에는 주어진 물건 목록의 id만 쓴다. guide의 topic은 짧은 한국어 낱말로 쓴다.",
  '답은 JSON 하나: {"template": "...", 그 틀의 인자들}. 예: {"template":"put","object":"<id>","dest":"<id>"}',
].join("\n");

export const PLAN_SYSTEM = [
  "당신은 집안일 도우미의 계획 모듈이다. 폰을 든 사람(도우미)이 할 단계를 짠다.",
  "쓸 수 있는 동작(전제는 그 단계 직전에 참이어야 하고, 결과는 그 단계 뒤에 참이 된다):",
  ...ACTIONS.map((a) => `- ${a.doc}`),
  "규칙: 인자에는 물건 목록의 id만 쓴다. 손은 한 번에 물건 하나만 든다. 목표 사실이 모두 참이 되는 가장 짧은 계획을 낸다.",
  '답은 JSON 하나: {"steps": [{"act": "<동작 이름>", "args": ["<id>", ...]}, ...]}',
].join("\n");

/** 비교군: 지금 눈치서버처럼 동작 이름(어휘)만 주고 전제·결과 표는 주지 않는다. 나머지(집 설명, 목표 사실, 답 모양)는 같다. */
export const PLAN_SYSTEM_BARE = [
  "당신은 집안일 도우미의 계획 모듈이다. 폰을 든 사람(도우미)이 할 단계를 짠다.",
  "쓸 수 있는 동작:",
  ...ACTIONS.map((a) => `- ${a.name}(${a.params.map((x) => x.name).join(", ")}): ${a.ko}`),
  "규칙: 인자에는 물건 목록의 id만 쓴다. 손은 한 번에 물건 하나만 든다. 목표 사실이 모두 참이 되는 가장 짧은 계획을 낸다.",
  '답은 JSON 하나: {"steps": [{"act": "<동작 이름>", "args": ["<id>", ...]}, ...]}',
].join("\n");

export function goalMessages(world: string, say: string): Msg[] {
  return [{ role: "system", content: GOAL_SYSTEM }, { role: "user", content: `${world}\n\n사용자의 말: "${say}"` }];
}

export function planMessages(world: string, goal: Literal[], bare = false): Msg[] {
  // 집 규칙의 closed 사실들은 한 줄로 묶어 보여 준다(뜻은 같다)
  const closed = goal.filter((l) => !l.neg && l.fact.startsWith("closed ")).map((l) => l.fact.split(" ")[1]);
  const rest = goal.filter((l) => l.neg || !l.fact.startsWith("closed "));
  const lines = [...rest.map((l) => `- ${show(l)}`), ...(closed.length ? [`- closed: ${closed.join(", ")} (처음 닫혀 있던 문은 끝에 모두 닫혀 있어야 함)`] : [])];
  return [{ role: "system", content: bare ? PLAN_SYSTEM_BARE : PLAN_SYSTEM }, { role: "user", content: `${world}\n\n목표 사실(끝났을 때 모두 참):\n${lines.join("\n")}` }];
}

/** 검사 결과를 돌려주는 글(눈치서버 PlanDraft처럼 틀린 단계 번호와 까닭). */
export function feedback(errors: PlanError[]): string {
  const lines = errors.filter((e) => e.type !== "additional_step").map((e) => `- ${e.step ? `${e.step}번 단계: ` : ""}[${e.type}] ${e.reason}`);
  return `미리 돌려 본 결과 계획이 틀렸다:\n${lines.join("\n")}\n고친 계획 전체를 같은 JSON 모양으로 다시 내라.`;
}
