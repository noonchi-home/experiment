import { describe, expect, it } from "vitest";
import { checkFsm, rulesPrompt, type Lists, type UserFsm } from "../src/brain/userfsm/fsm.js";

const lists: Lists = {
  states: ["음수 중", "음수 끝", "TV시청 중", "TV시청 끝"],
  signals: ["자리 떠남", "물을 마심", "TV 켜짐", "소파에 앉음"],
  actions: ["컵 치우기", "TV 켜기", "TV 끄기"],
};

// 2026-11-28 회의 예시 FSM(음수·TV시청, 화살표 10개)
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

const broken = (edit: (f: UserFsm) => void) => { const f = example(); edit(f); return checkFsm(f, lists); };

describe("사용자 FSM 규칙", () => {
  it("회의 예시 FSM은 규칙을 하나도 어기지 않는다", () => {
    expect(checkFsm(example(), lists)).toEqual([]);
  });

  it("지시문은 규칙 9개에 번호를 붙인다", () => {
    const lines = rulesPrompt(lists).split("\n");
    expect(lines).toHaveLength(9);
    expect(lines[0]).toContain("음수 중, 음수 끝, TV시청 중, TV시청 끝");
  });

  it("규칙마다 어긴 FSM을 잡는다", () => {
    expect(broken((f) => { f.states[0]!.id = "멍때림 중"; })).toContain("상태 멍때림 중: 상태 목록에 없다");
    expect(broken((f) => { f.states.push({ id: "음수 끝", next: [] }); })).toContain("상태 음수 끝: 두 번 나온다");
    expect(broken((f) => { f.states.splice(1, 1); })).toContain("상태 음수 중: 짝인 음수 끝이 없다");
    expect(broken((f) => { f.states[3]!.next[0]!.on = ["컵을 노려봄"]; })).toContain("화살표 TV시청 끝[0]: 신호 컵을 노려봄가 신호 목록에 없다");
    expect(broken((f) => { f.states[0]!.next[2]!.action = "빨래 개기"; })).toContain("화살표 음수 중[2]: 행동 빨래 개기이 행동 목록에 없다");
    expect(broken((f) => { f.states[0]!.next.push({ on: ["TV 켜짐"], action: "TV 켜기", to: "TV시청 중" }); })).toContain("상태 음수 중: 신호 TV 켜짐로 탈 화살표가 둘 이상이다");
    expect(broken((f) => { f.states[1]!.timerSec = 10; })).toContain("상태 음수 끝: 「~ 중」이 아닌데 타이머 초가 있다");
    expect(broken((f) => { f.states[0]!.timerSec = 0; })).toContain("상태 음수 중: 타이머 초 0는 0보다 큰 수가 아니다");
    expect(broken((f) => { f.states[0]!.next[3]!.action = "Start_Timer"; })).toContain("화살표 음수 중[3]: Start_Timer는 타이머 있는 「~ 중」의 제자리 화살표에만 쓴다");
    expect(broken((f) => { f.states[1]!.next.push({ on: ["Timeout"], to: "음수 중" }); })).toContain("화살표 음수 끝[2]: Timeout는 타이머 있는 「~ 중」에서만 나간다");
    expect(broken((f) => { f.states[1]!.next[0]!.to = "독서 중"; })).toContain("화살표 음수 끝[0]: 가는 상태 독서 중가 FSM에 없다");
  });

  it("상태 이름은 띄어쓰기 + 중/끝 모양이어야 한다(「집중」은 「~ 중」이 아니다)", () => {
    const l: Lists = { ...lists, states: [...lists.states, "음수중", "집중"] };
    const f = example();
    f.states.push({ id: "음수중", next: [] }, { id: "집중", next: [] });
    const errors = checkFsm(f, l);
    expect(errors).toContain("상태 음수중: 이름이 「활동 이름 중」이나 「활동 이름 끝」 모양이 아니다");
    expect(errors).toContain("상태 집중: 이름이 「활동 이름 중」이나 「활동 이름 끝」 모양이 아니다");
    expect(errors.filter((e) => e.includes("짝인"))).toEqual([]);
  });
});
