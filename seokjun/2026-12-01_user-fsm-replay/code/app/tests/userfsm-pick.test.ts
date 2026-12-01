import { describe, expect, it } from "vitest";
import type { PamMessage } from "../src/brain/pam/prompt.js";
import type { UserFsm } from "../src/brain/userfsm/fsm.js";
import { TriggerPicker, type PickLists } from "../src/brain/userfsm/pick.js";
import { UserFsmRunner } from "../src/brain/userfsm/run.js";

// 목록은 keyword 쪽(feat/keyword-vocab, src/brain/keyword/lists.ts, 12-02 afd47b78)에서 정한 값 일부를 검사용으로 옮겨 적은 것이다.
const lists: PickLists = {
  states: ["음수 중", "음수 끝", "밥먹기 중", "밥먹기 끝", "TV시청 중", "TV시청 끝", "휴대폰보기 중", "휴대폰보기 끝", "노트북작업 중", "노트북작업 끝", "설거지 중", "설거지 끝"],
  triggers: [
    { name: "앉음", rule: "{사람}{앉아 있다}{…}가 생김" },
    { name: "자리 떠남", rule: "「사람 있던 자리 보임, 사람 없음」이 됨" },
    { name: "마시기 시작", rule: "" },
    { name: "마시기 멈춤", rule: "" },
  ],
  activities: [{ trigger: "마시기", state: "음수" }, { trigger: "먹기", state: "밥먹기" }],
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
  it("지시문에 지금 상태·관찰 글·목록·기준·규칙을 넣는다. 행동 이름은 넣지 않는다", async () => {
    const llm = fakeLlm([say("모름", "없음")]);
    await new TriggerPicker(llm, lists).pick(sitting, s(2), "대기");
    const m = llm.seen[0]!;
    expect(userText(m)).toBe(`[지금 상태] 대기\n[사용자 FSM] (아직 없음)\n[관찰] («(새로)»는 직전 판단 뒤에 새로 들어온 줄)\n${sitting.split("\n").map((l) => `(새로) ${l}`).join("\n")}`);
    // 논문 판단 지시문(predictor_fsm.txt)을 옮긴 칸들
    for (const head of ["# 환경", "# 입력", "# 할 일 1: 지금 상태 고르기", "# 할 일 2: 트리거 고르기", "# 기억은 참고", "# 답"]) expect(systemText(m)).toContain(head);
    expect(systemText(m)).toContain("카메라와 마이크");
    expect(systemText(m)).toContain('{"observation": "<한 문장>", "reasoning": "<한 문장>", "state":');
    expect(systemText(m)).toContain("사람이 보이고 무슨 활동인지 관찰로 분명하면 «모름»이라고 하지 말고");
    // 12-02 슬라이드 방식: 관찰은 3칸 줄이고 활동 이름이 없다
    expect(systemText(m)).toContain("관계는 3칸 줄 «{주어}{관계}{대상}»이다");
    expect(systemText(m)).toContain("관찰에는 활동 이름이 없으니");
    // 기준이 빈 트리거는 빈 괄호 없이 이름만, 하는 일 짝은 한 줄로
    expect(systemText(m).split("\n")).toContain("  · 마시기 시작");
    expect(systemText(m)).not.toContain("마시기 시작 ()");
    expect(systemText(m)).toContain("같은 것이다: 마시기 = 음수, 먹기 = 밥먹기");
    // 자리 이름은 트리거에서 뺐다(12-01): 자리를 짐작해 고르라는 줄이 없어야 한다
    expect(systemText(m)).not.toContain("자리 떠남–");
    expect(systemText(m)).not.toContain("그럴듯한 자리");
    expect(systemText(m)).toContain("밥먹기 중");
    expect(systemText(m)).toContain("  · 앉음 ({사람}{앉아 있다}{…}가 생김)");
    expect(systemText(m)).toContain("그 줄이 없으면 «자리 안 보임»을 고르지 않는다");
    expect(systemText(m)).toContain("그 밖에는 «(새로)»가 붙은 줄에 나온 변화만 트리거로 고른다");
    expect(systemText(m)).not.toContain("컵 치우기");
  });

  it("직전에 성공한 판단의 글에 없던 줄에만 (새로)를 붙인다. 시각이 앞이어도 늦게 들어온 줄은 새로다. 실패한 판단은 세지 않는다", async () => {
    const llm = fakeLlm([say("음수 중", "없음"), new Error("시간 초과"), say("모름", "없음")]);
    const p = new TriggerPicker(llm, lists);
    const t1 = "15:24:32 사람 안 보임\n[지속] 사람 안 보임: 15:24:32부터 5초째\n[지속] 사람 있던 자리 보임, 사람 없음: 15:24:32부터";
    const t2 = "15:24:32 사람 안 보임\n15:24:34 컵 cup_4 싱크대 안\n[지속] 사람 안 보임: 15:24:32부터 7초째\n[지속] 사람 있던 자리 보임, 사람 없음: 15:24:32부터";
    await p.pick(t1, s(37), "음수 중");
    await p.pick(t2, s(39), "음수 중");
    await p.pick(t2, s(41), "음수 중");
    const expected = "15:24:32 사람 안 보임\n(새로) 15:24:34 컵 cup_4 싱크대 안\n[지속] 사람 안 보임: 15:24:32부터 7초째\n[지속] 사람 있던 자리 보임, 사람 없음: 15:24:32부터";
    expect(userText(llm.seen[1]!)).toContain(expected);
    expect(userText(llm.seen[2]!)).toContain(expected);
  });

  it("오늘 쓰는 사용자 FSM을 참고로 넣는다(상태마다 한 줄)", async () => {
    const llm = fakeLlm([say("음수 중", "없음")]);
    const fsm: UserFsm = { states: [
      { id: "음수 중", timerSec: 30, next: [{ on: ["자리 떠남–의자"], action: "Start_Timer", to: "음수 중" }, { on: ["Timeout"], action: "컵 치우기", to: "음수 끝" }] },
      { id: "음수 끝", next: [] },
    ] };
    await new TriggerPicker(llm, lists).pick(sitting, s(2), "음수 중", fsm);
    expect(userText(llm.seen[0]!)).toContain("[사용자 FSM] \n- 음수 중 (타이머 30초): 자리 떠남–의자 / Start_Timer → 음수 중; Timeout / 컵 치우기 → 음수 끝\n- 음수 끝: (화살표 없음)\n[관찰]");
  });

  it("관찰·까닭 칸이 붙은 답도 받는다", async () => {
    const p = new TriggerPicker(fakeLlm(['{"observation": "사람이 소파에 앉아 TV를 본다", "reasoning": "새 줄에 앉아 있음과 소파 위", "state": "TV시청 중", "trigger": "앉음"}']), lists);
    expect(await p.pick(sitting, s(0), "대기")).toMatchObject({ result: { t: s(0), trigger: "앉음", state: "TV시청 중" }, rejected: [] });
  });

  it("«자리 화면 밖» 줄이 없는데 «자리 안 보임»을 고르면 없음으로 바꾼다", async () => {
    const p = new TriggerPicker(fakeLlm([say("모름", "자리 안 보임"), say("모름", "자리 안 보임")]), lists);
    expect(await p.pick("[지속] 사람 있던 자리 보임, 사람 없음: 15:24:32부터", s(0), "음수 중"))
      .toMatchObject({ result: { t: s(0), trigger: "없음" }, rejected: ["«사람 있던 자리 화면 밖» 줄이 없는데 고른 «자리 안 보임»"] });
    expect((await p.pick("[지속] 사람 있던 자리 화면 밖", s(2), "음수 중")).result).toEqual({ t: s(2), trigger: "자리 안 보임" });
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
      { id: "TV시청 중", timerSec: 10, next: [{ on: ["자리 떠남"], action: "Start_Timer", to: "TV시청 중" }, { on: ["Timeout"], action: "TV 끄기", to: "TV시청 끝" }] },
      { id: "TV시청 끝", next: [] },
    ] };
    const r = new UserFsmRunner(fsm);
    const p = new TriggerPicker(fakeLlm([
      say("TV시청 중", "앉음"), say("TV시청 중", "없음"), say("모름", "자리 떠남"), say("모름", "자리 안 보임"), say("모름", "없음"),
    ]), lists);
    const outOfView = "[지속] 사람 있던 자리 화면 밖";
    const step = async (sec: number, text = sitting) => r.camera((await p.pick(text, s(sec), r.state)).result);
    await step(0);
    expect(await step(2)).toEqual([{ t: s(2), kind: "align", trigger: "상태 맞춤", from: "대기", to: "TV시청 중" }]);
    expect(await step(4)).toEqual([{ t: s(4), kind: "timer_start", trigger: "자리 떠남" }]);
    expect(await step(6, outOfView)).toEqual([]);
    // 0:06~0:16은 멈춰 있었으니 0:16에 다시 세면 남은 8초 → 0:24에 끝난다
    expect(await step(16, outOfView)).toEqual([]);
    expect(r.camera({ t: s(24), trigger: "없음" })).toEqual([
      { t: s(24), kind: "action", trigger: "Timeout", action: "TV 끄기" },
      { t: s(24), kind: "move", trigger: "Timeout", from: "TV시청 중", to: "TV시청 끝" },
    ]);
  });
});
