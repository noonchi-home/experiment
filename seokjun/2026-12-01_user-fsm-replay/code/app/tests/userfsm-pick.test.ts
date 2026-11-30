import { describe, expect, it } from "vitest";
import type { PamMessage } from "../src/brain/pam/prompt.js";
import type { UserFsm } from "../src/brain/userfsm/fsm.js";
import { TriggerPicker, type PickLists } from "../src/brain/userfsm/pick.js";
import { UserFsmRunner } from "../src/brain/userfsm/run.js";

// 목록은 keyword 쪽(feat/keyword-vocab, src/brain/keyword/lists.ts)에서 정한 값 일부를 검사용으로 옮겨 적은 것이다.
const lists: PickLists = {
  states: ["음수 중", "음수 끝", "밥먹기 중", "밥먹기 끝", "TV시청 중", "TV시청 끝", "휴대폰보기 중", "휴대폰보기 끝", "노트북작업 중", "노트북작업 끝", "설거지 중", "설거지 끝"],
  triggers: [
    { name: "소파에 앉음", rule: "사람 「소파 위」와 「앉아 있음」이 됨" },
    { name: "자리 떠남–소파", rule: "사람이 「소파 위」였는데 「사람 있던 자리 보임, 사람 없음」이 됨" },
    { name: "컵으로 마심", rule: "사람 「마시는 중」이 되거나 컵 「마심」" },
  ],
};

/** 정해 둔 답을 차례로 돌려주는 가짜 LLM. 받은 글도 모아 둔다. */
const fakeLlm = (answers: (string | Error)[]) => {
  const seen: PamMessage[][] = [];
  return {
    seen,
    complete: async (messages: PamMessage[]) => {
      seen.push(messages);
      const a = answers.shift();
      if (a === undefined) throw new Error("답이 더 없다");
      if (a instanceof Error) throw a;
      return a;
    },
  };
};
const userText = (m: PamMessage[]) => (m[1] as { content: { text: string }[] }).content[0]!.text;
const systemText = (m: PamMessage[]) => (m[0] as { content: string }).content;
const s = (sec: number) => Date.parse("2026-12-01T21:04:00+09:00") + sec * 1000;
const say = (state: string, trigger: string) => JSON.stringify({ state, trigger });
const sitting = "21:04:00 사람 앉아 있음\n21:04:00 사람 소파 위\n21:04:00 사람 TV 보는 중";

describe("트리거 고르기", () => {
  it("지시문에 지금 상태·직전 판단·관찰 글·목록·기준·규칙을 넣는다. 행동 이름은 넣지 않는다", async () => {
    const llm = fakeLlm([say("모름", "없음")]);
    await new TriggerPicker(llm, lists).pick(sitting, s(2), "대기");
    const m = llm.seen[0]!;
    expect(userText(m)).toBe(`[지금 상태] 대기\n[직전 판단] 없음\n[관찰]\n${sitting}`);
    expect(systemText(m)).toContain("밥먹기 중");
    expect(systemText(m)).toContain("소파에 앉음 (사람 「소파 위」와 「앉아 있음」이 됨)");
    expect(systemText(m)).toContain("«[지속] 사람 있던 자리 화면 밖» 줄이 있으면 트리거는 «자리 안 보임»");
    expect(systemText(m)).toContain("[직전 판단] 시각보다 뒤에 생긴 변화만");
    expect(systemText(m)).not.toContain("컵 치우기");
  });

  it("직전 판단은 마지막으로 성공한 판단의 시각이다(실패한 판단은 세지 않는다)", async () => {
    const llm = fakeLlm([say("TV시청 중", "소파에 앉음"), new Error("시간 초과"), say("TV시청 중", "없음")]);
    const p = new TriggerPicker(llm, lists);
    await p.pick(sitting, s(2), "대기");
    await p.pick(sitting, s(4), "대기");
    await p.pick(sitting, s(6), "대기");
    expect(userText(llm.seen[1]!)).toContain("[직전 판단] 21:04:02");
    expect(userText(llm.seen[2]!)).toContain("[직전 판단] 21:04:02");
  });

  it("목록 밖 답·JSON 아닌 답·LLM 실패는 상태 모름, 트리거 없음으로 바꾸고 까닭을 남긴다", async () => {
    const llm = fakeLlm([say("독서 중", "춤춤"), "잘 모르겠어요", new Error("시간 초과")]);
    const p = new TriggerPicker(llm, lists);
    expect(await p.pick("", s(0), "대기")).toEqual({ result: { t: s(0), trigger: "없음" }, raw: say("독서 중", "춤춤"), rejected: ["목록에 없는 상태: 독서 중", "목록에 없는 트리거: 춤춤"] });
    expect((await p.pick("", s(2), "대기")).rejected).toEqual(["답이 JSON이 아니다"]);
    expect(await p.pick("", s(4), "대기")).toEqual({ result: { t: s(4), trigger: "없음" }, raw: null, rejected: ["LLM 실패: 시간 초과"] });
  });

  it("답이 run.ts까지 가서 상태를 맞추고, 자리 떠남으로 타이머를 켜고, 자리 안 보임으로 멈춘다", async () => {
    const fsm: UserFsm = { states: [
      { id: "TV시청 중", timerSec: 10, next: [{ on: ["자리 떠남–소파"], action: "Start_Timer", to: "TV시청 중" }, { on: ["Timeout"], action: "TV 끄기", to: "TV시청 끝" }] },
      { id: "TV시청 끝", next: [] },
    ] };
    const r = new UserFsmRunner(fsm);
    const p = new TriggerPicker(fakeLlm([
      say("TV시청 중", "소파에 앉음"), say("TV시청 중", "없음"), say("모름", "자리 떠남–소파"), say("모름", "자리 안 보임"), say("모름", "없음"),
    ]), lists);
    const step = async (sec: number) => r.camera((await p.pick(sitting, s(sec), r.state)).result);
    await step(0);
    expect(await step(2)).toEqual([{ t: s(2), kind: "align", trigger: "상태 맞춤", from: "대기", to: "TV시청 중" }]);
    expect(await step(4)).toEqual([{ t: s(4), kind: "timer_start", trigger: "자리 떠남–소파" }]);
    expect(await step(6)).toEqual([]);
    // 0:06~0:16은 멈춰 있었으니 0:16에 다시 세면 남은 8초 → 0:24에 끝난다
    expect(await step(16)).toEqual([]);
    expect(r.camera({ t: s(24), trigger: "없음" })).toEqual([
      { t: s(24), kind: "action", trigger: "Timeout", action: "TV 끄기" },
      { t: s(24), kind: "move", trigger: "Timeout", from: "TV시청 중", to: "TV시청 끝" },
    ]);
  });
});
