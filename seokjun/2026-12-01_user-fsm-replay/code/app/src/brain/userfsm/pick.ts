// 4단계: 2초마다 World State 키워드 글(최근 10초, keyword 쪽 keywordText가 만든다)을 받아 LLM에게 「지금 상태 + 트리거」를 묻는다.
// 답은 run.ts(UserFsmRunner.camera)에 넘긴다. LLM은 정오 쪽 PamLlm을 고치지 않고 빌려 쓴다(생각하기 끔).
// 지시문에는 행동 이름·사용자 습관을 넣지 않는다(정답 누설 방지).
// 한 장만 보고 믿지 않기는 World State가 한다(두 번 이어지면 확인됨). 같은 변화를 두 번 세지 않도록, 코드가 「직전에 성공한 판단의 글에 없던 줄」에
// 「(새로)」를 붙이고 그 줄에서만 트리거를 고르게 한다. 시각으로 가르지 않는다: World State는 변화를 몇 초 늦게 알려 줄 수 있다
// (2026-12-01 물 마시기 영상: 15:24:34 「컵 싱크대 안」이 15:24:39 글에 처음 나옴).
import type { PamLlm } from "../pam/llm.js";
import type { Generation, PamMessage } from "../pam/prompt.js";
import type { UserFsm } from "./fsm.js";
import { NOTHING, SEAT_UNSEEN, type CameraResult } from "./run.js";

/** FSM을 지시문에 넣을 글로: 상태마다 한 줄, 화살표는 「트리거 또는 … / 행동 → 갈 상태」. */
export const fsmText = (fsm: UserFsm): string =>
  fsm.states.map((s) => `\n- ${s.id}${s.timerSec ? ` (타이머 ${s.timerSec}초)` : ""}: ${s.next.map((e) => `${e.on.join(" 또는 ")} / ${e.action ?? "행동 없음"} → ${e.to}`).join("; ") || "(화살표 없음)"}`).join("");

/** 카메라 트리거 하나: 이름과 World State 낱말로 쓴 기준. */
export interface CameraTrigger { name: string; rule: string }
/** 하는 일 짝: 트리거 이름 앞부분(「마시기」) = 상태 이름 앞부분(「음수」). keyword 목록에서 받는다(없으면 지시문에 안 넣음). */
export interface ActivityPair { trigger: string; state: string }
export interface PickLists { states: readonly string[]; triggers: readonly CameraTrigger[]; activities?: readonly ActivityPair[] }
export interface Picked { result: CameraResult; raw: string | null; rejected: string[] }

export const UNKNOWN_STATE = "모름";
/** keyword 쪽 keywordText가 더하는 사람 자리 줄(src/brain/keyword/text.ts, 가지 feat/keyword-vocab). */
export const SEAT_VACANT = "사람 있던 자리 보임, 사람 없음";
export const SEAT_OUT_OF_VIEW = "사람 있던 자리 화면 밖";
const GENERATION: Generation = { temperature: 0, enable_thinking: false };

export class TriggerPicker {
  /** 직전에 성공한 판단의 글에 있던, 「(새로)」를 가릴 줄들. */
  private seen = new Set<string>();

  constructor(
    private readonly llm: Pick<PamLlm, "complete">,
    private readonly lists: PickLists,
    private readonly o: { offsetMinutes?: number; timeoutMs?: number } = {},
  ) {}

  /** 「(새로)」를 가릴 줄: 시각으로 시작하는 변화 줄과 사람 자리 줄(글자가 2초마다 바뀌지 않는다). 「~초째」가 붙는 다른 [지속] 줄은 늘 바뀌어 가리지 않는다. */
  private static watched(line: string): boolean {
    return /^\d{2}:\d{2}:\d{2} /.test(line) || line.includes(SEAT_VACANT) || line.includes(SEAT_OUT_OF_VIEW);
  }

  /** 직전 글에 없던 줄에 「(새로) 」를 붙인 관찰 글. */
  marked(text: string): string {
    return text.trim().split(/\r?\n/).map((l) => (TriggerPicker.watched(l) && !this.seen.has(l) ? `(새로) ${l}` : l)).join("\n");
  }

  // 낮 지시문은 PAM 논문 판단 지시문(src/brain/pam/prompts/paper/predictor_fsm.txt)을 한국어로 옮겨 뼈대로 쓰고(역할·환경·입력·할 일·기억은 참고·
  // 관찰 한 문장과 까닭 한 문장을 먼저 쓰고 답), 우리 일(할 일 대신 「지금 상태 + 트리거」를 목록에서 고름, 「(새로)」 줄)을 끼웠다.
  messages(text: string, currentState: string, fsm?: UserFsm): PamMessage[] {
    const { states, triggers } = this.lists;
    const system = [
      "너는 집 안 생활을 돕는 가사 로봇의 «상황 판단» 부분이다. 2초마다 사람의 지금 상태 하나와, 방금 새로 일어난 변화(트리거) 하나를 고른다.",
      "로봇이 무엇을 할지는 네가 정하지 않는다. 네가 고른 상태와 트리거를 보고 로봇의 기억(사용자 FSM)이 정한다. 그러니 «도와야 하나»가 아니라 «지금 무슨 일이 있나»만 정확히 고른다.",
      "",
      "# 환경",
      "- 한 사람이 사는 집이다. 로봇의 카메라와 마이크가 본 것·들은 것을 World State가 정해진 낱말로 적어 준다. 너는 사진을 보지 않고 이 글만 본다.",
      "",
      "# 입력",
      "- [지금 상태]: 로봇이 지금 알고 있는 사람의 상태. 맨 처음은 «대기»다.",
      "- [사용자 FSM]: 로봇의 기억. 상태와 «트리거 / 행동 → 갈 상태» 화살표. 참고용이다(아래 «기억은 참고»).",
      "- [관찰]: 최근 약 10초의 관찰 글. 사진 한 장 한 장에 보인 사실만 적혀 있다(무슨 활동을 하는지는 적혀 있지 않다). 줄 모양은 이렇다.",
      "  · 관계는 3칸 줄 «{주어}{관계}{대상}»이다. 예: «{사람}{앉아 있다}{?}», «{사람}{들고 있다}{컵 cup_1}», «{사람}{입에 대고 있다}{컵·병·캔}», «{컵 cup_4}{안에 있다}{싱크대}», «{사람}{가까이 있다}{냉장고}». «?»는 대상을 모른다는 뜻이다.",
      "  · 속성은 «주어 값»이다. 예: «컵 cup_3 속이 비침», «사람 서 있음», «사람 보임 · 거실·복도», 가전 줄.",
      "  · «HH:MM:SS 내용»: 그 시각에 바뀐 것(변화 줄). 시각은 일이 일어난 때다. 늦게 알려져서 직전 판단보다 앞 시각일 수 있다. «HH:MM:SS~HH:MM:SS 내용 N번»은 같은 변화가 여러 번 나온 것이다.",
      "  · «[지속] 내용: HH:MM:SS부터 N초째»: 지금도 이어지는 것.",
      "  · «(새로)»가 앞에 붙은 줄: 직전 판단 뒤에 새로 들어온 줄. 로봇 코드가 붙인다.",
      "  · «(짐작)»: 아직 확인되지 않은 값. «사람이 말함: 「…」»: 들은 말. [때]·[눈] 줄: 날짜와 로봇 위치(참고).",
      "",
      "# 할 일 1: 지금 상태 고르기",
      `- 상태 목록에서 하나, 또는 «${UNKNOWN_STATE}»: ${states.join(", ")}`,
      ...(this.lists.activities?.length
        ? [`- 상태 이름의 활동과 트리거 «~ 시작»·«~ 멈춤»의 하는 일은 이렇게 같은 것이다: ${this.lists.activities.map((a) => `${a.trigger} = ${a.state}`).join(", ")}`]
        : []),
      "- 관찰 전체를 본다(«(새로)»와 상관없이). 관찰에는 활동 이름이 없으니, 사람이 무엇을 들고 있는지, 입에 대고 있는지, 어디에 있는지, 무엇 가까이 있는지 같은 3칸 줄과 그 변화를 보고 지금 무슨 활동을 하는지 판단한다.",
      "- 「활동 중」: 그 활동을 하고 있는 것이 지금 관찰로 보인다.",
      "- 「활동 끝」: 바로 앞까지 그 활동을 했는데(지금 상태가 그 활동의 「~ 중」이었다) 지금은 멈췄고, 아직 다른 활동이 시작되지 않았다.",
      `- 사람이 보이고 무슨 활동인지 관찰로 분명하면 «${UNKNOWN_STATE}»이라고 하지 말고 그 상태를 고른다.`,
      `- 사람이 안 보이거나, 사람은 보이는데 무슨 활동인지 관찰로 가릴 수 없으면 «${UNKNOWN_STATE}»다.`,
      "",
      "# 할 일 2: 트리거 고르기",
      `- 트리거 목록에서 하나, 또는 «${NOTHING}», «${SEAT_UNSEEN}». 괄호는 관찰 글로 알아내는 기준이다. 괄호가 없는 트리거(하는 일의 «~ 시작»·«~ 멈춤» 등)는 3칸 줄의 변화를 보고 그 일이 시작되거나 멈췄는지 판단한다.`,
      ...triggers.map((x) => (x.rule ? `  · ${x.name} (${x.rule})` : `  · ${x.name}`)),
      `- «[지속] ${SEAT_OUT_OF_VIEW}» 줄이 있으면 트리거는 «${SEAT_UNSEEN}»이다. 그 줄이 없으면 «${SEAT_UNSEEN}»을 고르지 않는다.`,
      "- 그 밖에는 «(새로)»가 붙은 줄에 나온 변화만 트리거로 고른다. 앞에서 이미 판단한 줄(«(새로)» 없음)로는 고르지 않는다. 같은 일을 두 번 세지 않기 위해서다.",
      `- «(새로)» 줄 가운데 트리거에 맞는 것이 여러 개면 하나만 고른다. 사람이 자리를 떠나거나 돌아오는 것, 물건을 넣는 것, 활동이 시작되거나 멈추는 것처럼 상태를 바꾸는 변화를 먼저 고른다. 맞는 것이 없으면 «${NOTHING}».`,
      "",
      "# 기억은 참고",
      "- [사용자 FSM]은 참고용이다. FSM에 나온 트리거가 관찰에 맞으면 그 이름을 쓴다. 하지만 FSM에 없는 트리거라도 관찰에 맞으면 고른다. 그 기록이 밤에 FSM을 고치는 재료가 된다.",
      "- FSM 화살표의 행동이 그럴듯해 보인다는 까닭으로 관찰에 없는 트리거를 고르지 않는다.",
      "",
      "# 답",
      "- observation: 지금 장면을 한 문장으로(사람, 사람이 다루는 물건, 바뀐 것 중심).",
      "- reasoning: 상태와 트리거를 고른 까닭을 한 문장으로(어느 줄 때문인지).",
      "- JSON 하나로만 답한다(설명·마크다운 없이):",
      '{"observation": "<한 문장>", "reasoning": "<한 문장>", "state": "<상태 또는 모름>", "trigger": "<트리거 또는 없음·자리 안 보임>"}',
    ].join("\n");
    const user = [
      `[지금 상태] ${currentState}`,
      `[사용자 FSM] ${fsm && fsm.states.length ? fsmText(fsm) : "(아직 없음)"}`,
      "[관찰] («(새로)»는 직전 판단 뒤에 새로 들어온 줄)",
      this.marked(text) || "(없음)",
    ].join("\n");
    return [{ role: "system", content: system }, { role: "user", content: [{ type: "text", text: user }] }];
  }

  /** t 시각의 키워드 글을 받아 LLM에게 묻고, run.ts에 넘길 카메라 결과를 돌려준다. 실패하면 상태는 모름, 트리거는 없음. */
  async pick(text: string, t: number, currentState: string, fsm?: UserFsm): Promise<Picked> {
    const rejected: string[] = [];
    let raw: string | null = null;
    let state = UNKNOWN_STATE;
    let trigger = NOTHING;
    try {
      raw = await this.llm.complete(this.messages(text, currentState, fsm), GENERATION, "predictor", this.o.timeoutMs ?? 10_000);
      const body = raw.match(/\{[\s\S]*\}/)?.[0];
      let answer: { state?: unknown; trigger?: unknown } | null = null;
      try { answer = body ? JSON.parse(body) : null; } catch { answer = null; }
      if (!answer) rejected.push("답이 JSON이 아니다");
      else {
        this.seen = new Set(text.trim().split(/\r?\n/).filter(TriggerPicker.watched));
        if (answer.state === UNKNOWN_STATE || (typeof answer.state === "string" && this.lists.states.includes(answer.state))) state = answer.state;
        else rejected.push(`목록에 없는 상태: ${String(answer.state)}`);
        const names = [NOTHING, SEAT_UNSEEN, ...this.lists.triggers.map((x) => x.name)];
        if (typeof answer.trigger !== "string" || !names.includes(answer.trigger)) rejected.push(`목록에 없는 트리거: ${String(answer.trigger)}`);
        else if (answer.trigger === SEAT_UNSEEN && !text.includes(SEAT_OUT_OF_VIEW)) rejected.push(`«${SEAT_OUT_OF_VIEW}» 줄이 없는데 고른 «${SEAT_UNSEEN}»`);
        else trigger = answer.trigger;
      }
    } catch (e) {
      rejected.push(`LLM 실패: ${(e as Error).message}`);
    }
    return { result: { t, trigger, ...(state === UNKNOWN_STATE ? {} : { state }) }, raw, rejected };
  }
}
