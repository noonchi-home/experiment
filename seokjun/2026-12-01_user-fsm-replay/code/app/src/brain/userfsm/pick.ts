// 4단계: 2초마다 키워드 한 줄을 받아 LLM에게 「지금 상태 + 트리거」를 묻는다. 답은 run.ts(UserFsmRunner.camera)에 넘긴다.
// LLM은 정오 쪽 PamLlm을 고치지 않고 빌려 쓴다(생각하기 끔, PAM 논문 판단과 같음). 지시문에는 행동 이름·사용자 습관을 넣지 않는다(정답 누설 방지).
// 트리거는 「끝에서 두 번째 사진에 새로 생겼고 마지막 사진에서도 그대로인 변화」만 고른다(2026-11-30 사용자 결정: 한 장만 보고 믿지 않는다).
import type { PamLlm } from "../pam/llm.js";
import type { Generation, PamMessage } from "../pam/prompt.js";
import { NOTHING, SEAT_UNSEEN, type CameraResult } from "./run.js";

/** 사진 한 장의 키워드(keyword 쪽이 2초마다 보낸다). t는 밀리초. */
export interface Keywords { t: number; relations: string[]; visible: string[] }
/** 카메라 트리거 하나: 이름과 키워드로 알아내는 기준. */
export interface CameraTrigger { name: string; rule: string }
export interface PickLists { states: readonly string[]; triggers: readonly CameraTrigger[] }
export interface Picked { result: CameraResult; raw: string | null; rejected: string[] }

export const UNKNOWN_STATE = "모름";
export const WINDOW = 5;
/** 이 트리거가 나오면 그 사람이 있던 자리를 기억한다. */
const SEAT_OF: Record<string, string> = { "소파에 앉음": "소파", "소파에 누움": "소파", "의자에 앉음": "의자" };
const SEAT_TRIGGERS = (name: string) => name === SEAT_UNSEEN || name.startsWith("자리 떠남");
const GENERATION: Generation = { temperature: 0, enable_thinking: false };

/** keyword 쪽 한 줄({"t":"2026-11-30T14:03:24+09:00","관계":[…],"보이는 물건":[…]})을 Keywords로. */
export function fromKeywordLine(line: { t: string; 관계: string[]; "보이는 물건": string[] }): Keywords {
  const t = Date.parse(line.t);
  if (!Number.isFinite(t)) throw new Error(`키워드 시각을 읽을 수 없다: ${line.t}`);
  return { t, relations: [...line.관계], visible: [...line["보이는 물건"]] };
}

const clock = (t: number) => new Date(t + 9 * 3_600_000).toISOString().slice(11, 19);

export class TriggerPicker {
  private frames: Keywords[] = [];
  /** 그 사람이 있던 자리(소파·의자). 모르면 null. */
  seat: string | null = null;

  constructor(
    private readonly llm: Pick<PamLlm, "complete">,
    private readonly lists: PickLists,
    private readonly timeoutMs = 10_000,
  ) {}

  messages(currentState: string): PamMessage[] {
    const { states, triggers } = this.lists;
    const system = [
      "집 안 카메라 사진에서 뽑은 키워드를 보고, 사람의 지금 상태 하나와 트리거 하나를 고른다.",
      'JSON 하나로만 답한다: {"state": "…", "trigger": "…"}',
      `- 상태는 이 목록에서 하나, 또는 «${UNKNOWN_STATE}»: ${states.join(", ")}`,
      `- 사람이 안 보이거나 확실하지 않으면 상태는 «${UNKNOWN_STATE}»로 쓴다.`,
      `- 트리거는 이 목록에서 하나, 또는 «${NOTHING}», «${SEAT_UNSEEN}» (괄호는 키워드로 알아내는 기준):`,
      ...triggers.map((x) => `  · ${x.name} (${x.rule})`),
      "- 트리거는 끝에서 두 번째 사진에 새로 생겼고 마지막 사진에서도 그대로인 변화만 고른다. 그보다 앞 사진은 비교용이다. 그런 변화가 없으면 «없음».",
      `- 있던 자리가 마지막 사진의 «보이는 물건»에 없으면 «${SEAT_UNSEEN}»을 고른다.`,
      "- 있던 자리가 보이는데 사람이 그 자리에 없으면 «자리 떠남–(그 자리)»를 고른다.",
      `- 있던 자리가 «모름»이면 «자리 떠남»과 «${SEAT_UNSEEN}»은 고르지 않는다.`,
    ].join("\n");
    const lines = this.frames.map((f) => `${clock(f.t)} | 관계: ${f.relations.join(", ") || "(없음)"} | 보이는 물건: ${f.visible.join(", ") || "(없음)"}`);
    const user = [`[지금 상태] ${currentState}`, `[있던 자리] ${this.seat ?? "모름"}`, `[최근 사진 ${this.frames.length}장, 오래된 것부터]`, ...lines].join("\n");
    return [{ role: "system", content: system }, { role: "user", content: [{ type: "text", text: user }] }];
  }

  /** 사진 한 장의 키워드를 받아 LLM에게 묻고, run.ts에 넘길 카메라 결과를 돌려준다. 실패하면 상태는 모름, 트리거는 없음. */
  async pick(k: Keywords, currentState: string): Promise<Picked> {
    this.frames = [...this.frames, k].slice(-WINDOW);
    const rejected: string[] = [];
    let raw: string | null = null;
    let state = UNKNOWN_STATE;
    let trigger = NOTHING;
    try {
      raw = await this.llm.complete(this.messages(currentState), GENERATION, "predictor", this.timeoutMs);
      const body = raw.match(/\{[\s\S]*\}/)?.[0];
      const answer = body ? (JSON.parse(body) as { state?: unknown; trigger?: unknown }) : null;
      if (!answer) rejected.push("답이 JSON이 아니다");
      else {
        if (answer.state === UNKNOWN_STATE || (typeof answer.state === "string" && this.lists.states.includes(answer.state))) state = answer.state;
        else rejected.push(`목록에 없는 상태: ${String(answer.state)}`);
        const names = [NOTHING, SEAT_UNSEEN, ...this.lists.triggers.map((x) => x.name)];
        if (typeof answer.trigger !== "string" || !names.includes(answer.trigger)) rejected.push(`목록에 없는 트리거: ${String(answer.trigger)}`);
        else if (this.seat === null && SEAT_TRIGGERS(answer.trigger)) rejected.push(`있던 자리를 모르는데 고른 트리거: ${answer.trigger}`);
        else trigger = answer.trigger;
      }
    } catch (e) {
      rejected.push(`LLM 실패: ${(e as Error).message}`);
    }
    const seat = SEAT_OF[trigger];
    if (seat) this.seat = seat;
    return { result: { t: k.t, trigger, ...(state === UNKNOWN_STATE ? {} : { state }) }, raw, rejected };
  }
}
