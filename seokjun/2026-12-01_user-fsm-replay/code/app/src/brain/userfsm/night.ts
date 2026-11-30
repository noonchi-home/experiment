// 5단계: 밤에 그날 낮 기록으로 LLM이 사용자 FSM을 만든다(첫날은 빈 FSM에서, 둘째 날부터는 전날 FSM을 고친다).
// 규칙은 fsm.ts 한 곳(rulesPrompt로 지시문, checkFsm으로 확인). 어기면 어긴 곳을 알려 주고 한 번 더 묻고, 그래도 어기면 전날 FSM을 그대로 쓴다.
// 지시문에는 행동 이름만 넣는다(행동 설명의 「언제 하는지」는 정답 힌트라 넣지 않는다). LLM은 정오 쪽 PamLlm을 빌려 쓴다(생각하기 켬, PAM 논문 반성과 같음).
import type { PamLlm } from "../pam/llm.js";
import type { Generation, PamMessage } from "../pam/prompt.js";
import { checkFsm, rulesPrompt, START_TIMER, STOP_TIMER, TIMEOUT, type Edge, type Lists, type State, type UserFsm } from "./fsm.js";
import { NOTHING, type CameraResult, type Happened } from "./run.js";

export interface NightInput {
  /** 그날 2초마다 LLM이 말한 「지금 상태 + 트리거」(pick.ts 결과)와 가전 트리거. */
  day: readonly CameraResult[];
  /** 그날 FSM 코드가 한 일(run.ts 결과). 화살표가 없어 무시하거나 상태만 맞춘 곳이 고칠 재료다. */
  happened: readonly Happened[];
  /** 전날 FSM. 첫날은 { states: [] }. */
  previous: UserFsm;
  lists: Lists;
}
export interface Built {
  fsm: UserFsm;
  /** 마지막 답에서 어긴 곳(통과면 빈 배열). */
  errors: string[];
  tries: number;
  /** 두 번 다 어겨서 전날 FSM을 그대로 쓰면 true. */
  kept: boolean;
}

const GENERATION: Generation = { temperature: 0.3, enable_thinking: true };
const MAX_TRIES = 2;

const clockOf = (offsetMinutes: number) => (t: number) => new Date(t + offsetMinutes * 60_000).toISOString().slice(11, 19);

/** 낮 기록을 줄로: 상태가 바뀌거나 트리거가 있는 줄만 남긴다(2초마다 같은 줄이 이어지는 것을 줄인다). */
export function dayLines(day: readonly CameraResult[], offsetMinutes = 540): string[] {
  const clock = clockOf(offsetMinutes);
  const out: string[] = [];
  let lastState: string | undefined;
  for (const d of [...day].sort((a, b) => a.t - b.t)) {
    if (d.state === lastState && d.trigger === NOTHING) continue;
    lastState = d.state;
    out.push(`${clock(d.t)} | 상태 ${d.state ?? "모름"} | 트리거 ${d.trigger}`);
  }
  return out;
}

/** FSM 코드가 한 일을 줄로(타이머가 이미 돌던 것 같은 넘어감은 뺀다). */
export function happenedLines(happened: readonly Happened[], offsetMinutes = 540): string[] {
  const clock = clockOf(offsetMinutes);
  const text = (h: Happened): string | null => {
    switch (h.kind) {
      case "move": return `${h.from} → ${h.to} (${h.trigger})`;
      case "align": return `${h.from} → ${h.to} (화살표 없이 상태만 맞춤)`;
      case "unknown_state": return `${h.to}: FSM에 없는 상태라 옮기지 않음`;
      case "ignore": return `${h.from}에서 ${h.trigger}: 탈 화살표가 없어 무시`;
      case "action": return `행동 ${h.action} (${h.trigger})`;
      case "timer_start": return `타이머 켬 (${h.trigger})`;
      case "timer_stop": return `타이머 끔 (${h.trigger})`;
      case "skip": return null;
    }
  };
  return happened.flatMap((h) => { const x = text(h); return x ? [`${clock(h.t)} | ${x}`] : []; });
}

export function nightMessages(i: NightInput, offsetMinutes = 540): PamMessage[] {
  const system = [
    "로봇이 낮에 본 사용자 기록으로 사용자 FSM(유한 상태 기계)을 만든다. 로봇은 이 FSM으로 다음 날 사용자를 돕는다.",
    "FSM은 상태와 화살표로 되어 있다. 화살표는 「트리거 / 행동 → 갈 상태」이고, 트리거가 오면 로봇이 그 행동을 하고 상태를 옮긴다.",
    "",
    "[규칙]",
    rulesPrompt(i.lists),
    "",
    "[만드는 법]",
    "- 오늘 기록에 실제로 나온 활동만 상태로 넣는다.",
    `- 바로 돕지 않고 기다렸다가 도울 때는 화살표 세 개를 한 세트로 쓴다: 떠나는 트리거 / ${START_TIMER}(제자리), 돌아오는 트리거 / ${STOP_TIMER}(제자리), ${TIMEOUT} / 정리 행동 → 「~ 끝」. 이때 「~ 중」에 타이머 초를 정한다.`,
    "- 바로 도와야 할 때는 타이머 없이 「트리거 / 행동」 화살표 하나로 쓴다. 도울 게 없으면 행동을 비운다.",
    "- 전날 FSM이 있으면 처음부터 다시 만들지 말고 고친다: 트리거 조건 고치기, 「또는」으로 트리거 더하기, 화살표 더하기, 타이머 초 조절하기.",
    "- 「탈 화살표가 없어 무시」나 「화살표 없이 상태만 맞춤」이 있었던 곳은 화살표를 더할지 본다.",
    "",
    '답은 JSON 하나로만 쓴다: {"states": [{"id": "음수 중", "timerSec": 10, "next": [{"on": ["트리거"], "action": "행동(없으면 칸을 뺀다)", "to": "갈 상태"}]}]}',
  ].join("\n");
  const user = [
    "[전날 FSM]",
    i.previous.states.length ? JSON.stringify(i.previous) : "(없음, 오늘이 첫날)",
    "",
    "[오늘 기록: 2초마다 판단한 지금 상태와 트리거, 바뀐 줄만]",
    ...(dayLines(i.day, offsetMinutes).length ? dayLines(i.day, offsetMinutes) : ["(없음)"]),
    "",
    "[오늘 로봇 기록]",
    ...(happenedLines(i.happened, offsetMinutes).length ? happenedLines(i.happened, offsetMinutes) : ["(없음)"]),
  ].join("\n");
  return [{ role: "system", content: system }, { role: "user", content: [{ type: "text", text: user }] }];
}

/** LLM 답을 FSM 모양으로 읽는다. 모양이 틀리면 어긴 곳 목록. */
export function parseFsm(raw: string): UserFsm | string[] {
  const body = raw.match(/\{[\s\S]*\}/)?.[0];
  let v: unknown;
  try { v = body ? JSON.parse(body) : undefined; } catch { v = undefined; }
  if (!v || typeof v !== "object" || !Array.isArray((v as { states?: unknown }).states)) return ["답이 {\"states\": [...]} 모양의 JSON이 아니다"];
  const errors: string[] = [];
  const states: State[] = [];
  const isText = (x: unknown): x is string => typeof x === "string" && x.length > 0;
  (v as { states: unknown[] }).states.forEach((s, i) => {
    const o = s as Record<string, unknown>;
    if (!o || typeof o !== "object" || !isText(o.id) || !Array.isArray(o.next)) { errors.push(`states[${i}]: id(글)와 next(목록)가 있어야 한다`); return; }
    if (o.timerSec !== undefined && typeof o.timerSec !== "number") errors.push(`상태 ${o.id}: timerSec는 숫자여야 한다`);
    const next: Edge[] = [];
    o.next.forEach((e, j) => {
      const x = e as Record<string, unknown>;
      if (!x || typeof x !== "object" || !Array.isArray(x.on) || !x.on.every(isText) || !isText(x.to) || (x.action !== undefined && !isText(x.action))) {
        errors.push(`화살표 ${o.id}[${j}]: on(글 목록), to(글), action(글, 없으면 뺌) 모양이어야 한다`);
        return;
      }
      next.push({ on: [...(x.on as string[])], to: x.to, ...(x.action !== undefined ? { action: x.action as string } : {}) });
    });
    states.push({ id: o.id, ...(typeof o.timerSec === "number" ? { timerSec: o.timerSec } : {}), next });
  });
  return errors.length ? errors : { states };
}

/** 밤에 FSM을 만든다. 어기면 한 번 더 묻고, 그래도 어기면 전날 FSM을 그대로 쓴다. */
export async function buildFsm(llm: Pick<PamLlm, "complete">, i: NightInput, o: { offsetMinutes?: number; timeoutMs?: number } = {}): Promise<Built> {
  const messages = nightMessages(i, o.offsetMinutes ?? 540);
  let errors: string[] = [];
  for (let tries = 1; tries <= MAX_TRIES; tries++) {
    let raw: string;
    try {
      raw = await llm.complete(messages, GENERATION, "reflector", o.timeoutMs ?? 300_000);
    } catch (e) {
      errors = [`LLM 실패: ${(e as Error).message}`];
      continue;
    }
    const parsed = parseFsm(raw);
    errors = Array.isArray(parsed) ? parsed : checkFsm(parsed, i.lists);
    if (!errors.length && !Array.isArray(parsed)) return { fsm: parsed, errors, tries, kept: false };
    messages.push({ role: "user", content: [{ type: "text", text: ["[앞 답]", raw, "", "[어긴 곳] 고쳐서 FSM 전체를 다시 답한다.", ...errors].join("\n") }] });
  }
  return { fsm: i.previous, errors, tries: MAX_TRIES, kept: true };
}
