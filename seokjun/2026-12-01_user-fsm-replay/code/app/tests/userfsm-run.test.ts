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

describe("사용자 FSM 움직이기", () => {
  it("회의 예시: 대기에서 시작, 타이머 다시 안 켬, Timeout, 가전 트리거는 카메라 시각을 기다림, 이미 켜진 TV는 안 켬, 갈 곳 없으면 무시", () => {
    const r = new UserFsmRunner(example());
    expect(r.state).toBe("대기");
    expect(r.camera({ t: s(0), trigger: "물을 마심" })).toEqual([{ t: s(0), kind: "jump", trigger: "물을 마심", from: "대기", to: "음수 중" }]);
    expect(r.camera({ t: s(4), trigger: "자리 떠남" })).toEqual([{ t: s(4), kind: "timer_start", trigger: "자리 떠남" }]);
    expect(r.camera({ t: s(6), trigger: "자리 떠남" })).toEqual([{ t: s(6), kind: "skip", trigger: "자리 떠남", action: "Start_Timer" }]);
    expect(r.camera({ t: s(16), trigger: "없음" })).toEqual([
      { t: s(14), kind: "action", trigger: "Timeout", action: "컵 치우기" },
      { t: s(14), kind: "move", trigger: "Timeout", from: "음수 중", to: "음수 끝" },
    ]);
    r.appliance({ t: s(19), trigger: "TV 켜짐" });
    expect(r.camera({ t: s(18), trigger: "없음" })).toEqual([]);
    expect(r.camera({ t: s(20), trigger: "없음" })).toEqual([
      { t: s(19), kind: "skip", trigger: "TV 켜짐", action: "TV 켜기" },
      { t: s(19), kind: "move", trigger: "TV 켜짐", from: "음수 끝", to: "TV시청 중" },
    ]);
    expect(r.camera({ t: s(22), trigger: "휴대폰을 듦" })).toEqual([{ t: s(22), kind: "ignore", trigger: "휴대폰을 듦", from: "TV시청 중" }]);
    expect(r.state).toBe("TV시청 중");
  });

  it("화살표가 없으면 그 트리거로 가는 「~ 중」으로만 가고 행동은 안 한다", () => {
    const r = new UserFsmRunner(example());
    r.camera({ t: s(0), trigger: "소파에 앉음" });
    r.camera({ t: s(2), trigger: "자리 떠남" });
    r.camera({ t: s(13), trigger: "없음" });
    expect(r.state).toBe("TV시청 끝");
    expect(r.camera({ t: s(15), trigger: "물을 마심" })).toEqual([{ t: s(15), kind: "jump", trigger: "물을 마심", from: "TV시청 끝", to: "음수 중" }]);
  });

  // 심부름: TV시청 중, 0:02 자리 떠남(타이머 10초), 0:05~0:09 로봇이 자리를 못 봄 → 3초 센 채로 멈춤(남은 7초)
  const errand = () => {
    const r = new UserFsmRunner(example());
    expect(r.camera({ t: s(0), trigger: "소파에 앉음" })).toEqual([{ t: s(0), kind: "jump", trigger: "소파에 앉음", from: "대기", to: "TV시청 중" }]);
    r.camera({ t: s(2), trigger: "자리 떠남" });
    expect(r.camera({ t: s(5), trigger: "자리 안 보임" })).toEqual([]);
    expect(r.camera({ t: s(7), trigger: "자리 안 보임" })).toEqual([]);
    return r;
  };

  it("심부름 뒤 다시 보니 사용자가 앉아 있으면 타이머만 끄고 TV는 그대로", () => {
    const r = errand();
    expect(r.camera({ t: s(9), trigger: "소파에 앉음" })).toEqual([{ t: s(9), kind: "timer_stop", trigger: "소파에 앉음" }]);
    expect(r.camera({ t: s(30), trigger: "없음" })).toEqual([]);
    expect(r.state).toBe("TV시청 중");
  });

  it("심부름 뒤 다시 보니 자리가 비어 있으면 남은 7초를 이어서 센다(멈추지 않았으면 0:12에 끝났을 것)", () => {
    const r = errand();
    expect(r.camera({ t: s(9), trigger: "없음" })).toEqual([]);
    expect(r.camera({ t: s(15), trigger: "없음" })).toEqual([]);
    expect(r.camera({ t: s(17), trigger: "없음" })).toEqual([
      { t: s(16), kind: "action", trigger: "Timeout", action: "TV 끄기" },
      { t: s(16), kind: "move", trigger: "Timeout", from: "TV시청 중", to: "TV시청 끝" },
    ]);
  });
});
