// 사용자 FSM을 움직이는 코드(3단계). 트리거를 받아 상태를 옮기고, 로봇이 할 행동과 기록을 내놓는다. LLM은 부르지 않는다.
// 시간은 트리거에 붙은 사진 시각(밀리초)으로 잰다. 「지금」은 카메라 결과(「없음」 포함)의 시각이다.
// 가전 트리거는 카메라 시각이 그 시각을 지날 때까지 기다렸다가 시각 순서로 처리한다.
// 트리거 하나: 지금 상태에 화살표가 있으면 탄다 → 없으면 그 트리거로 가는 「~ 중」이 하나일 때 그리로만 간다(행동 없음, 기록) → 못 정하면 무시.
import { isDoing, START_TIMER, STOP_TIMER, TIMEOUT, type Edge, type State, type UserFsm } from "./fsm.js";

/** 처음 상태. 맨 처음에만 있고 다시 돌아오지 않는다. */
export const IDLE = "대기";
/** 카메라 결과: 있던 자리가 보이는데 바뀐 게 없음. */
export const NOTHING = "없음";
/** 카메라 결과: 있던 자리가 안 보임. 그동안 타이머를 멈춘다. */
export const SEAT_UNSEEN = "자리 안 보임";

export interface Trigger { t: number; trigger: string }
export interface Happened {
  t: number;
  /** move 화살표로 이동, jump 화살표 없이 「~ 중」으로 이동, ignore 무시, action 로봇 행동, skip 이미 되어 있어 넘어감, timer_start·timer_stop 타이머. */
  kind: "move" | "jump" | "ignore" | "action" | "skip" | "timer_start" | "timer_stop";
  trigger: string;
  from?: string;
  to?: string;
  action?: string;
}

const DEVICE_WORDS = ["켜짐", "꺼짐", "열림", "닫힘"];
/** 가전 트리거의 가전 이름(「TV 켜짐」 → 「TV」). 가전 트리거가 아니면 null. */
const deviceOf = (trigger: string): string | null => {
  const i = trigger.lastIndexOf(" ");
  return i > 0 && DEVICE_WORDS.includes(trigger.slice(i + 1)) ? trigger.slice(0, i) : null;
};
/** 그 가전의 마지막 트리거가 이것이면 이미 된 행동(공통 규칙 2). */
const ALREADY: Record<string, string> = { "TV 켜기": "TV 켜짐", "TV 끄기": "TV 꺼짐" };

export class UserFsmRunner {
  state = IDLE;
  /** 남은 밀리초와, 세는 중이면 다시 세기 시작한 시각(멈췄으면 null). */
  private timer: { left: number; since: number | null } | null = null;
  private waiting: Trigger[] = [];
  private devices = new Map<string, string>();

  constructor(private readonly fsm: UserFsm) {}

  /** 가전 트리거. 카메라 시각이 이 시각을 지날 때까지 기다린다. */
  appliance(x: Trigger): void {
    this.waiting.push(x);
  }

  /** 카메라 결과(2초마다, 「없음」·「자리 안 보임」 포함). 이 시각까지 일어난 일을 시각 순서로 처리한다. */
  camera(x: Trigger): Happened[] {
    const out: Happened[] = [];
    const due = this.waiting.filter((w) => w.t <= x.t).sort((a, b) => a.t - b.t);
    this.waiting = this.waiting.filter((w) => w.t > x.t);
    for (const w of due) {
      this.timeout(w.t, out);
      this.handle(w, out);
    }
    this.timeout(x.t, out);
    if (x.trigger === SEAT_UNSEEN) this.pause(x.t);
    else this.resume(x.t);
    if (x.trigger !== NOTHING && x.trigger !== SEAT_UNSEEN) this.handle(x, out);
    return out;
  }

  private current(): State | undefined {
    return this.fsm.states.find((s) => s.id === this.state);
  }

  private pause(t: number): void {
    if (this.timer && this.timer.since !== null) this.timer = { left: this.timer.left - (t - this.timer.since), since: null };
  }

  private resume(t: number): void {
    if (this.timer && this.timer.since === null) this.timer = { left: this.timer.left, since: t };
  }

  /** 타이머가 t까지 끝났으면 끝난 시각에 Timeout을 처리한다. */
  private timeout(t: number, out: Happened[]): void {
    if (!this.timer || this.timer.since === null) return;
    const end = this.timer.since + this.timer.left;
    if (end > t) return;
    this.timer = null;
    const edge = this.current()?.next.find((e) => e.on.includes(TIMEOUT));
    if (edge) this.take(edge, { t: end, trigger: TIMEOUT }, out);
  }

  private handle(x: Trigger, out: Happened[]): void {
    const device = deviceOf(x.trigger);
    if (device) this.devices.set(device, x.trigger);
    const edge = this.current()?.next.find((e) => e.on.includes(x.trigger));
    if (edge) {
      this.take(edge, x, out);
      return;
    }
    const targets = [...new Set(this.fsm.states.flatMap((s) => s.next).filter((e) => e.on.includes(x.trigger) && isDoing(e.to)).map((e) => e.to))];
    const target = targets[0];
    if (targets.length === 1 && target !== undefined && target !== this.state) {
      out.push({ t: x.t, kind: "jump", trigger: x.trigger, from: this.state, to: target });
      this.enter(target);
    } else {
      out.push({ t: x.t, kind: "ignore", trigger: x.trigger, from: this.state });
    }
  }

  private take(edge: Edge, x: Trigger, out: Happened[]): void {
    const from = this.state;
    if (edge.action === START_TIMER) {
      const sec = this.current()?.timerSec;
      if (this.timer) out.push({ t: x.t, kind: "skip", trigger: x.trigger, action: START_TIMER });
      else if (sec !== undefined) {
        this.timer = { left: sec * 1000, since: x.t };
        out.push({ t: x.t, kind: "timer_start", trigger: x.trigger });
      }
    } else if (edge.action === STOP_TIMER) {
      if (!this.timer) out.push({ t: x.t, kind: "skip", trigger: x.trigger, action: STOP_TIMER });
      else {
        this.timer = null;
        out.push({ t: x.t, kind: "timer_stop", trigger: x.trigger });
      }
    } else if (edge.action !== undefined) {
      const done = ALREADY[edge.action];
      const device = done ? deviceOf(done) : null;
      out.push({ t: x.t, kind: device && this.devices.get(device) === done ? "skip" : "action", trigger: x.trigger, action: edge.action });
    }
    if (edge.to !== from) {
      out.push({ t: x.t, kind: "move", trigger: x.trigger, from, to: edge.to });
      this.enter(edge.to);
    }
  }

  /** 다른 상태로 가면 돌던 타이머는 꺼진다(공통 규칙 3). */
  private enter(to: string): void {
    this.state = to;
    this.timer = null;
  }
}
