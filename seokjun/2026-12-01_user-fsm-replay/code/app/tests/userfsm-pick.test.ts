import { describe, expect, it } from "vitest";
import type { PamMessage } from "../src/brain/pam/prompt.js";
import type { UserFsm } from "../src/brain/userfsm/fsm.js";
import { fromKeywordLine, TriggerPicker, type Keywords, type PickLists } from "../src/brain/userfsm/pick.js";
import { UserFsmRunner } from "../src/brain/userfsm/run.js";

// 목록은 keyword 쪽(feat/keyword-vocab, src/brain/keyword/lists.ts)에서 정한 값을 검사용으로 옮겨 적은 것이다.
const lists: PickLists = {
  states: ["음수 중", "음수 끝", "밥먹기 중", "밥먹기 끝", "TV시청 중", "TV시청 끝", "휴대폰보기 중", "휴대폰보기 끝", "노트북작업 중", "노트북작업 끝", "설거지 중", "설거지 끝"],
  triggers: [
    { name: "소파에 앉음", rule: "«사람–앉아 있음–소파»가 생김" },
    { name: "의자에 앉음", rule: "«사람–앉아 있음–의자»가 생김" },
    { name: "자리 떠남–소파", rule: "소파가 보이는데 «앉아 있음/누워 있음–소파»가 없어짐" },
    { name: "컵으로 마심", rule: "«사람–마시는 중–컵/잔/병»이 생김" },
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
const s = (sec: number) => Date.parse("2026-11-30T14:00:00+09:00") + sec * 1000;
const frame = (sec: number, relations: string[] = [], visible: string[] = ["소파", "TV"]): Keywords => ({ t: s(sec), relations, visible });
const say = (state: string, trigger: string) => JSON.stringify({ state, trigger });

describe("트리거 고르기", () => {
  it("keyword 쪽 한 줄을 읽는다", () => {
    expect(fromKeywordLine({ t: "2026-11-30T14:00:04+09:00", 관계: ["사람–앉아 있음–소파"], "보이는 물건": ["소파"] }))
      .toEqual({ t: s(4), relations: ["사람–앉아 있음–소파"], visible: ["소파"] });
  });

  it("최근 5장만 보내고, 지시문에 목록·기준·규칙을 넣는다. 행동 이름은 넣지 않는다", async () => {
    const llm = fakeLlm(Array.from({ length: 6 }, () => say("모름", "없음")));
    const p = new TriggerPicker(llm, lists);
    for (let i = 0; i < 6; i++) await p.pick(frame(i * 2), "대기");
    const last = llm.seen[5]!;
    expect(userText(last)).toContain("[지금 상태] 대기");
    expect(userText(last)).toContain("[있던 자리] 모름");
    expect(userText(last)).toContain("[최근 사진 5장, 오래된 것부터]");
    expect(userText(last)).not.toContain("14:00:00 |");
    expect(userText(last)).toContain("14:00:10 |");
    expect(systemText(last)).toContain("밥먹기 중");
    expect(systemText(last)).toContain("컵으로 마심 («사람–마시는 중–컵/잔/병»이 생김)");
    expect(systemText(last)).toContain("끝에서 두 번째 사진에 새로 생겼고 마지막 사진에서도 그대로인 변화만");
    expect(systemText(last)).not.toContain("컵 치우기");
  });

  it("앉은 자리를 기억해서 다음 지시문에 넣는다", async () => {
    const llm = fakeLlm([say("TV시청 중", "소파에 앉음"), say("TV시청 중", "없음")]);
    const p = new TriggerPicker(llm, lists);
    expect((await p.pick(frame(0, ["사람–앉아 있음–소파"]), "대기")).result).toEqual({ t: s(0), trigger: "소파에 앉음", state: "TV시청 중" });
    expect(p.seat).toBe("소파");
    await p.pick(frame(2, ["사람–앉아 있음–소파"]), "대기");
    expect(userText(llm.seen[1]!)).toContain("[있던 자리] 소파");
  });

  it("목록 밖 답·JSON 아닌 답·자리 모를 때 자리 트리거·LLM 실패는 상태 모름, 트리거 없음으로 바꾸고 까닭을 남긴다", async () => {
    const llm = fakeLlm([say("독서 중", "춤춤"), "잘 모르겠어요", say("모름", "자리 떠남–소파"), new Error("시간 초과")]);
    const p = new TriggerPicker(llm, lists);
    expect(await p.pick(frame(0), "대기")).toEqual({ result: { t: s(0), trigger: "없음" }, raw: say("독서 중", "춤춤"), rejected: ["목록에 없는 상태: 독서 중", "목록에 없는 트리거: 춤춤"] });
    expect((await p.pick(frame(2), "대기")).rejected).toEqual(["답이 JSON이 아니다"]);
    expect((await p.pick(frame(4), "대기")).rejected).toEqual(["있던 자리를 모르는데 고른 트리거: 자리 떠남–소파"]);
    expect(await p.pick(frame(6), "대기")).toEqual({ result: { t: s(6), trigger: "없음" }, raw: null, rejected: ["LLM 실패: 시간 초과"] });
  });

  it("답이 run.ts까지 가서 두 번 연속 말한 상태로 맞춰지고, 자리 떠남으로 타이머가 켜진다", async () => {
    const fsm: UserFsm = { states: [
      { id: "TV시청 중", timerSec: 10, next: [{ on: ["자리 떠남–소파"], action: "Start_Timer", to: "TV시청 중" }, { on: ["Timeout"], action: "TV 끄기", to: "TV시청 끝" }] },
      { id: "TV시청 끝", next: [] },
    ] };
    const r = new UserFsmRunner(fsm);
    const p = new TriggerPicker(fakeLlm([say("TV시청 중", "소파에 앉음"), say("TV시청 중", "없음"), say("모름", "자리 떠남–소파")]), lists);
    const step = async (k: Keywords) => r.camera((await p.pick(k, r.state)).result);
    await step(frame(0, ["사람–앉아 있음–소파"]));
    expect(await step(frame(2, ["사람–앉아 있음–소파"]))).toEqual([{ t: s(2), kind: "align", trigger: "상태 맞춤", from: "대기", to: "TV시청 중" }]);
    expect(await step(frame(4))).toEqual([{ t: s(4), kind: "timer_start", trigger: "자리 떠남–소파" }]);
  });
});
