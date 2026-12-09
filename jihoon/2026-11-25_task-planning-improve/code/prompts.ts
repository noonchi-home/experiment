// 프롬프트는 집·일과 상관없이 하나다. 작업 이름, 예시 시나리오, 맥주 같은 특정 물건은 넣지 않는다.
// 동작 설명은 PDDL 파일 글을 그대로 붙인다(table). 비교군(bare)은 동작 이름과 인자만 준다.
import { DOMAIN, ME } from "./home.ts";
import { GOAL_TEMPLATES, type Goal } from "./goals.ts";
import type { Msg } from "./llm.ts";
import type { PlanError } from "./simulate.ts";

export const GOAL_SYSTEM = [
  "당신은 집안일 도우미의 목표 해석 모듈이다. 사용자의 말을 아래 목표 틀 하나로 바꾼다.",
  "목표 틀:", ...GOAL_TEMPLATES.map((t) => `- ${t}`),
  "인자에는 주어진 물건 목록의 id만 쓴다. guide의 topic은 짧은 한국어 낱말로 쓴다.",
  '답은 JSON 하나: {"template": "...", 그 틀의 인자들}. 예: {"template":"put","object":"<id>","dest":"<id>"}',
].join("\n");

type Dom = typeof DOMAIN;
const argsOf = (a: Dom["actions"] extends Map<string, infer A> ? A : never) => a.params.filter((p) => p.type !== "character").map((p) => p.name).join(" ");
const COMMON = [
  `모든 동작의 ?char는 도우미 자신(${ME})이다. args에는 ?char를 빼고 나머지 인자만 순서대로 쓴다.`,
  "인자에는 물건 목록의 id만 쓴다. 목표 조건이 모두 참이 되는 가장 짧은 계획을 낸다.",
  '답은 JSON 하나: {"steps": [{"act": "<동작 이름>", "args": ["<id>", ...]}, ...]}',
];

/** 계획 시스템 글: 그 도메인의 동작 전부(table = PDDL 글 그대로, bare = 이름과 인자만)와 파생 술어. */
export function planSystem(dom: Dom, bare: boolean): string {
  const actions = [...dom.actions.values()];
  const derived = [...dom.derived.values()].map((d) => `- ${d.text}`);
  return [
    "당신은 집안일 도우미의 계획 모듈이다. 폰을 든 사람(도우미)이 할 단계를 짠다.",
    bare ? "쓸 수 있는 동작(이름과 인자):" : "쓸 수 있는 동작(PDDL. precondition은 그 단계 직전에 참이어야 하고, effect는 그 단계 뒤에 참이 된다):",
    ...actions.map((a) => (bare ? `- ${a.name}(${argsOf(a)})` : `- ${a.text}`)),
    ...(derived.length ? ["목표에 쓰는 파생 술어:", ...derived] : []),
    ...COMMON,
  ].join("\n");
}
export const PLAN_SYSTEM = planSystem(DOMAIN, false);
export const PLAN_SYSTEM_BARE = planSystem(DOMAIN, true);

/** 계획 요청: 집 설명 + 목표 조건. 집 규칙(house) 중 문 닫기는 한 줄로 묶는다. dom: 동작을 보여 줄 도메인(기본 VirtualHome + 우리 동작). */
export function planMessages(world: string, goal: Goal[], bare = false, dom: Dom = DOMAIN): Msg[] {
  const main = goal.filter((g) => !g.house).map((g) => `- ${g.text}`);
  const doors = goal.filter((g) => g.house && g.text.startsWith("(closed")).map((g) => g.text.slice(8, -1));
  const rest = goal.filter((g) => g.house && !g.text.startsWith("(closed")).map((g) => `- ${g.text}`);
  const lines = [...main, ...rest, ...(doors.length ? [`- (closed X) — X: ${doors.join(", ")} (처음 닫혀 있던 문은 끝에 모두 닫혀 있어야 함)`] : [])];
  return [{ role: "system", content: planSystem(dom, bare) }, { role: "user", content: `${world}\n\n목표 조건(끝났을 때 모두 참):\n${lines.join("\n")}` }];
}

/** 검사 결과를 돌려주는 글(눈치서버 PlanDraft처럼 틀린 단계 번호와 까닭, EAI 부록 H처럼 오류 종류). */
export function feedback(errors: PlanError[]): string {
  const lines = errors.filter((e) => e.type !== "additional_step").map((e) => `- ${e.step ? `${e.step}번 단계: ` : ""}[${e.type}] ${e.reason}`);
  return `미리 돌려 본 결과 계획이 틀렸다:\n${lines.join("\n")}\n고친 계획 전체를 같은 JSON 모양으로 다시 내라.`;
}
