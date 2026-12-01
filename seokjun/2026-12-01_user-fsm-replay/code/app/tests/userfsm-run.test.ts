import { describe, expect, it } from "vitest";
import type { UserFsm } from "../src/brain/userfsm/fsm.js";
import { UserFsmRunner } from "../src/brain/userfsm/run.js";

// 2026-11-28 회의 예시 FSM(음수·TV시청), 타이머 10초
const example = (): UserFsm => ({
  states: [
    { id: "음수 중", timerSec: 10, next: [
      { on: ["자리 떠남"], action: "Start_Timer", to: "음수 중" },
      { on: ["물을 마심"], action: "Stop_Timer", to: "음수 중" },
      { on: ["Timeout"], action: "컵 치우기", to: "음수 끝" },
      { on: ["TV 켜짐"], action: "컵 치우기", to: "TV시청 중" },
    ] },
    { id: "음수 끝", next: [
      { on: ["물을 마심"], to: "음수 중" },
      { on: ["소파에 앉음", "TV 켜짐"], action: "TV 켜기", to: "TV시청 중" },
    ] },
    { id: "TV시청 중", timerSec: 10, next: [
      { on: ["자리 떠남"], action: "Start_Timer", to: "TV시청 중" },
      { on: ["소파에 앉음"], action: "Stop_Timer", to: "TV시청 중" },
      { on: ["Timeout"], action: "TV 끄기", to: "TV시청 끝" },
    ] },
    { id: "TV시청 끝", next: [
      { on: ["소파에 앉음", "TV 켜짐"], action: "TV 켜기", to: "TV시청 중" },
    ] },
  ],
});

const s = (sec: number) => sec * 1000;
const cam = (sec: number, trigger: string, state?: string) => ({ t: s(sec), trigger, ...(state ? { state } : {}) });

describe("사용자 FSM 움직이기", () => {
  it("회의 예시: LLM 상태 두 번으로 대기에서 나감, 타이머 다시 안 켬, Timeout, 가전 트리거는 카메라 시각을 기다림, 이미 켜진 TV는 안 켬, 화살표 없는 트리거는 무시", () => {
    const r = new UserFsmRunner(example());
    expect(r.state).toBe("대기");
    expect(r.camera(cam(0, "물을 마심", "음수 중"))).toEqual([{ t: s(0), kind: "ignore", trigger: "물을 마심", from: "대기" }]);
    expect(r.camera(cam(2, "없음", "음수 중"))).toEqual([{ t: s(2), kind: "align", trigger: "상태 맞춤", from: "대기", to: "음수 중" }]);
    expect(r.camera(cam(4, "자리 떠남"))).toEqual([{ t: s(4), kind: "timer_start", trigger: "자리 떠남" }]);
    expect(r.camera(cam(6, "자리 떠남"))).toEqual([{ t: s(6), kind: "skip", trigger: "자리 떠남", action: "Start_Timer" }]);
    expect(r.camera(cam(16, "없음"))).toEqual([
      { t: s(14), kind: "action", trigger: "Timeout", action: "컵 치우기" },
      { t: s(14), kind: "move", trigger: "Timeout", from: "음수 중", to: "음수 끝" },
    ]);
    r.appliance({ t: s(19), trigger: "TV 켜짐" });
    expect(r.camera(cam(18, "없음"))).toEqual([]);
    expect(r.camera(cam(20, "없음"))).toEqual([
      { t: s(19), kind: "skip", trigger: "TV 켜짐", action: "TV 켜기" },
      { t: s(19), kind: "move", trigger: "TV 켜짐", from: "음수 끝", to: "TV시청 중" },
    ]);
    expect(r.camera(cam(22, "휴대폰을 듦", "TV시청 중"))).toEqual([{ t: s(22), kind: "ignore", trigger: "휴대폰을 듦", from: "TV시청 중" }]);
    expect(r.state).toBe("TV시청 중");
  });

  // TV시청 중으로 맞춘 뒤 0:04 자리 떠남, 0:14 Timeout → TV 끄기, TV시청 끝
  const toTvEnd = (fsm = example()) => {
    const r = new UserFsmRunner(fsm);
    r.camera(cam(0, "없음", "TV시청 중"));
    r.camera(cam(2, "없음", "TV시청 중"));
    r.camera(cam(4, "자리 떠남"));
    r.camera(cam(16, "없음"));
    expect(r.state).toBe("TV시청 끝");
    return r;
  };

  it("LLM이 두 번 연속 말한 상태로 맞춘다. 화살표가 없으면 행동 없이 옮긴다", () => {
    const r = toTvEnd();
    expect(r.camera(cam(18, "물을 마심", "음수 중"))).toEqual([{ t: s(18), kind: "ignore", trigger: "물을 마심", from: "TV시청 끝" }]);
    expect(r.camera(cam(20, "없음", "음수 중"))).toEqual([{ t: s(20), kind: "align", trigger: "상태 맞춤", from: "TV시청 끝", to: "음수 중" }]);
  });

  it("상태를 맞출 때 「지금 → 그 상태」 화살표가 있으면 그 행동을 한다", () => {
    const fsm = example();
    fsm.states[3]!.next.push({ on: ["컵을 듦"], action: "컵에 물 채워 주기", to: "음수 중" });
    const r = toTvEnd(fsm);
    r.camera(cam(18, "없음", "음수 중"));
    expect(r.camera(cam(20, "없음", "음수 중"))).toEqual([
      { t: s(20), kind: "action", trigger: "상태 맞춤", action: "컵에 물 채워 주기" },
      { t: s(20), kind: "move", trigger: "상태 맞춤", from: "TV시청 끝", to: "음수 중" },
    ]);
  });

  it("한 번만 말한 상태로는 옮기지 않고, FSM에 없는 상태는 기록만 한다", () => {
    const r = new UserFsmRunner(example());
    r.camera(cam(0, "없음", "음수 중"));
    r.camera(cam(2, "없음", "음수 중"));
    expect(r.camera(cam(4, "없음", "TV시청 중"))).toEqual([]);
    expect(r.camera(cam(6, "없음", "음수 중"))).toEqual([]);
    expect(r.state).toBe("음수 중");
    r.camera(cam(8, "없음", "독서 중"));
    expect(r.camera(cam(10, "없음", "독서 중"))).toEqual([{ t: s(10), kind: "unknown_state", trigger: "상태 맞춤", from: "음수 중", to: "독서 중" }]);
    expect(r.state).toBe("음수 중");
  });

  // 2026-12-01 5차 실험 버그: 「음수 끝」을 두 번 말하자 「시간 다 됨 / 컵 치우기」를 기다림 없이 했다
  const drinkingThenLeft = () => {
    const r = new UserFsmRunner(example());
    r.camera(cam(0, "없음", "음수 중"));
    r.camera(cam(2, "없음", "음수 중"));
    expect(r.camera(cam(4, "자리 떠남"))).toEqual([{ t: s(4), kind: "timer_start", trigger: "자리 떠남" }]);
    return r;
  };

  it("타이머가 도는 동안 낮 AI가 「~ 끝」을 두 번 말해도 상태를 맞추지 않고 타이머를 기다린다(기다림 없이 컵 치우기 안 함)", () => {
    const r = drinkingThenLeft();
    expect(r.camera(cam(6, "없음", "음수 끝"))).toEqual([]);
    expect(r.camera(cam(8, "없음", "음수 끝"))).toEqual([]);
    expect(r.state).toBe("음수 중");
    expect(r.camera(cam(14, "없음", "음수 끝"))).toEqual([
      { t: s(14), kind: "action", trigger: "Timeout", action: "컵 치우기" },
      { t: s(14), kind: "move", trigger: "Timeout", from: "음수 중", to: "음수 끝" },
    ]);
  });

  it("타이머가 안 돌 때 「~ 끝」을 두 번 말하면 「시간 다 됨」 화살표의 행동 없이 상태만 옮긴다", () => {
    const r = new UserFsmRunner(example());
    r.camera(cam(0, "없음", "음수 중"));
    r.camera(cam(2, "없음", "음수 중"));
    r.camera(cam(4, "없음", "음수 끝"));
    expect(r.camera(cam(6, "없음", "음수 끝"))).toEqual([{ t: s(6), kind: "align", trigger: "상태 맞춤", from: "음수 중", to: "음수 끝" }]);
  });

  it("타이머가 돌아도 다른 활동을 두 번 말하면 바로 돕는 화살표(TV 켜짐 / 컵 치우기)로 맞춘다", () => {
    const r = drinkingThenLeft();
    r.camera(cam(6, "없음", "TV시청 중"));
    expect(r.camera(cam(8, "없음", "TV시청 중"))).toEqual([
      { t: s(8), kind: "action", trigger: "상태 맞춤", action: "컵 치우기" },
      { t: s(8), kind: "move", trigger: "상태 맞춤", from: "음수 중", to: "TV시청 중" },
    ]);
    // 상태가 바뀌어 타이머가 꺼졌으니 0:14에 시간 다 됨이 나오지 않는다
    expect(r.camera(cam(20, "없음", "TV시청 중"))).toEqual([]);
  });

  it("첫날(빈 FSM)은 관찰만 한다: 상태도 행동도 없다", () => {
    const r = new UserFsmRunner({ states: [] });
    expect(r.camera(cam(0, "물을 마심", "음수 중"))).toEqual([{ t: s(0), kind: "ignore", trigger: "물을 마심", from: "대기" }]);
    expect(r.camera(cam(2, "자리 떠남", "음수 중"))).toEqual([
      { t: s(2), kind: "ignore", trigger: "자리 떠남", from: "대기" },
      { t: s(2), kind: "unknown_state", trigger: "상태 맞춤", from: "대기", to: "음수 중" },
    ]);
    expect(r.state).toBe("대기");
  });

  // 심부름: TV시청 중, 0:04 자리 떠남(타이머 10초), 0:07~0:09 로봇이 자리를 못 봄 → 3초 센 채로 멈춤(남은 7초)
  const errand = () => {
    const r = new UserFsmRunner(example());
    r.camera(cam(0, "없음", "TV시청 중"));
    r.camera(cam(2, "없음", "TV시청 중"));
    expect(r.camera(cam(4, "자리 떠남"))).toEqual([{ t: s(4), kind: "timer_start", trigger: "자리 떠남" }]);
    expect(r.camera(cam(7, "자리 안 보임"))).toEqual([]);
    expect(r.camera(cam(9, "자리 안 보임"))).toEqual([]);
    return r;
  };

  it("심부름 뒤 다시 보니 사용자가 앉아 있으면 타이머만 끄고 TV는 그대로", () => {
    const r = errand();
    expect(r.camera(cam(11, "소파에 앉음", "TV시청 중"))).toEqual([{ t: s(11), kind: "timer_stop", trigger: "소파에 앉음" }]);
    expect(r.camera(cam(30, "없음", "TV시청 중"))).toEqual([]);
    expect(r.state).toBe("TV시청 중");
  });

  it("심부름 뒤 다시 보니 자리가 비어 있으면 남은 7초를 이어서 센다(멈추지 않았으면 0:14에 끝났을 것)", () => {
    const r = errand();
    expect(r.camera(cam(11, "없음"))).toEqual([]);
    expect(r.camera(cam(17, "없음"))).toEqual([]);
    expect(r.camera(cam(19, "없음"))).toEqual([
      { t: s(18), kind: "action", trigger: "Timeout", action: "TV 끄기" },
      { t: s(18), kind: "move", trigger: "Timeout", from: "TV시청 중", to: "TV시청 끝" },
    ]);
  });
});
