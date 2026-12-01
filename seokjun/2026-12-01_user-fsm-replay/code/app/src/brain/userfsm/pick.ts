// 4단계: 2초마다 World State 키워드 글(최근 10초, keyword 쪽 keywordText가 만든다)을 받아 LLM에게 「지금 상태 + 트리거」를 묻는다.
// 답은 run.ts(UserFsmRunner.camera)에 넘긴다. LLM은 정오 쪽 PamLlm을 고치지 않고 빌려 쓴다(생각하기 끔).
// 지시문에는 행동 이름·사용자 습관을 넣지 않는다(정답 누설 방지).
// 한 장만 보고 믿지 않기는 World State가 한다(두 번 이어지면 확인됨). 같은 변화를 두 번 세지 않도록, 코드가 「직전에 성공한 판단의 글에 없던 줄」에
// 「(새로)」를 붙이고 그 줄에서만 트리거를 고르게 한다. 시각으로 가르지 않는다: World State는 변화를 몇 초 늦게 알려 줄 수 있다
// (2026-12-01 물 마시기 영상: 15:24:34 「컵 싱크대 안」이 15:24:39 글에 처음 나옴).
import type { PamLlm } from "../pam/llm.js";
import type { Generation, PamMessage } from "../pam/prompt.js";
import { NOTHING, SEAT_UNSEEN, type CameraResult } from "./run.js";

/** 카메라 트리거 하나: 이름과 World State 낱말로 쓴 기준. */
export interface CameraTrigger { name: string; rule: string }
export interface PickLists { states: readonly string[]; triggers: readonly CameraTrigger[] }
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

  messages(text: string, currentState: string): PamMessage[] {
    const { states, triggers } = this.lists;
    const system = [
      "집 안 카메라와 마이크 관찰을 정해진 낱말로 적은 글을 보고, 사람의 지금 상태 하나와 트리거 하나를 고른다.",
      'JSON 하나로만 답한다: {"state": "…", "trigger": "…"}',
      `- 상태는 이 목록에서 하나, 또는 «${UNKNOWN_STATE}»: ${states.join(", ")}`,
      `- 사람이 안 보이거나 확실하지 않으면 상태는 «${UNKNOWN_STATE}»로 쓴다.`,
      `- 트리거는 이 목록에서 하나, 또는 «${NOTHING}», «${SEAT_UNSEEN}» (괄호는 관찰 글로 알아내는 기준):`,
      ...triggers.map((x) => `  · ${x.name} (${x.rule})`),
      `- «[지속] ${SEAT_OUT_OF_VIEW}» 줄이 있으면 트리거는 «${SEAT_UNSEEN}»이다. 그 줄이 없으면 «${SEAT_UNSEEN}»을 고르지 않는다.`,
      "- 그 밖에는 «(새로)»가 붙은 줄(직전 판단 뒤에 새로 들어온 줄)에 나온 변화만 트리거로 고른다. 줄 앞의 시각은 일이 일어난 때라 직전 판단보다 앞일 수 있다(늦게 알려진 것). «(새로)» 줄이 없거나 트리거 기준에 맞는 것이 없으면 «없음».",
      "- 상태는 «(새로)»와 상관없이 지금 관찰 전체를 보고 고른다.",
    ].join("\n");
    const user = [
      `[지금 상태] ${currentState}`,
      "[관찰] («(새로)»는 직전 판단 뒤에 새로 들어온 줄)",
      this.marked(text) || "(없음)",
    ].join("\n");
    return [{ role: "system", content: system }, { role: "user", content: [{ type: "text", text: user }] }];
  }

  /** t 시각의 키워드 글을 받아 LLM에게 묻고, run.ts에 넘길 카메라 결과를 돌려준다. 실패하면 상태는 모름, 트리거는 없음. */
  async pick(text: string, t: number, currentState: string): Promise<Picked> {
    const rejected: string[] = [];
    let raw: string | null = null;
    let state = UNKNOWN_STATE;
    let trigger = NOTHING;
    try {
      raw = await this.llm.complete(this.messages(text, currentState), GENERATION, "predictor", this.o.timeoutMs ?? 10_000);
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
