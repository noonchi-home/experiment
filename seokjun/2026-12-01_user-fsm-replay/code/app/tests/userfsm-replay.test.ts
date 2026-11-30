import { describe, expect, it } from "vitest";
import type { PamMessage } from "../src/brain/pam/prompt.js";
import type { UserFsm } from "../src/brain/userfsm/fsm.js";
import { replayDay, type ReplayLists } from "../src/brain/userfsm/replay.js";

const lists: ReplayLists = {
  states: ["음수 중", "음수 끝", "TV시청 중", "TV시청 끝"],
  cameraTriggers: [{ name: "자리 떠남–소파", rule: "…" }, { name: "컵으로 마심", rule: "…" }, { name: "소파에 앉음", rule: "…" }],
  applianceTriggers: ["TV 켜짐", "TV 꺼짐"],
  actions: ["컵 치우기", "TV 켜기", "TV 끄기"],
};
const night: UserFsm = { states: [
  { id: "음수 중", timerSec: 10, next: [
    { on: ["자리 떠남–소파"], action: "Start_Timer", to: "음수 중" },
    { on: ["Timeout"], action: "컵 치우기", to: "음수 끝" },
    { on: ["TV 켜짐"], action: "컵 치우기", to: "TV시청 중" },
  ] },
  { id: "음수 끝", next: [] },
  { id: "TV시청 중", next: [] },
  { id: "TV시청 끝", next: [] },
] };
const s = (sec: number) => Date.parse("2026-12-01T21:00:00+09:00") + sec * 1000;

/** 낮 판단은 정해 둔 답을, 밤(reflector)은 정해 둔 FSM을 돌려주는 가짜 LLM. */
const fakeLlm = (day: string[], fsm: UserFsm) => ({
  complete: async (_m: PamMessage[], _g: unknown, role: string) => (role === "reflector" ? JSON.stringify(fsm) : day.shift() ?? '{"state":"모름","trigger":"없음"}'),
});
const say = (state: string, trigger: string) => JSON.stringify({ state, trigger });

describe("영상 다시 돌리기", () => {
  it("첫날은 관찰만 하고 밤에 FSM을 만든다. 둘째 날은 그 FSM으로 가전 트리거까지 시각 순서로 처리해 돕는다", async () => {
    const day1 = await replayDay(fakeLlm([say("음수 중", "컵으로 마심"), say("음수 중", "없음")], night), lists, { states: [] }, [
      { t: s(0), text: "21:00:00 사람 마시는 중" },
      { t: s(2), text: "21:00:00 사람 마시는 중" },
    ]);
    expect(day1.happened.filter((h) => h.kind === "action")).toEqual([]);
    expect(day1.night).toMatchObject({ fsm: night, kept: false });

    const day2 = await replayDay(fakeLlm([say("음수 중", "컵으로 마심"), say("음수 중", "없음"), say("모름", "없음")], night), lists, day1.night.fsm, [
      { t: s(100), text: "21:01:40 사람 마시는 중" },
      { t: s(102), text: "21:01:40 사람 마시는 중" },
      { t: s(103), appliance: "TV 켜짐" },
      { t: s(104), text: "21:01:43 TV 켜짐" },
    ]);
    expect(day2.happened.filter((h) => h.kind === "action" || h.kind === "move")).toEqual([
      { t: s(103), kind: "action", trigger: "TV 켜짐", action: "컵 치우기" },
      { t: s(103), kind: "move", trigger: "TV 켜짐", from: "음수 중", to: "TV시청 중" },
    ]);
    expect(day2.picked.map((p) => p.text)).toEqual(["21:01:40 사람 마시는 중", "21:01:40 사람 마시는 중", "21:01:43 TV 켜짐"]);
  });
});
