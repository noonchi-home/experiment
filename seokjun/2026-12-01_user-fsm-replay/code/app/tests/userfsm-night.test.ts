import { describe, expect, it } from "vitest";
import type { PamMessage } from "../src/brain/pam/prompt.js";
import type { Lists, UserFsm } from "../src/brain/userfsm/fsm.js";
import { buildFsm, dayLines, happenedLines, nightMessages, parseFsm } from "../src/brain/userfsm/night.js";
import { UserFsmRunner } from "../src/brain/userfsm/run.js";

const lists: Lists = {
  states: ["음수 중", "음수 끝", "TV시청 중", "TV시청 끝"],
  signals: ["자리 떠남–소파", "컵으로 마심", "TV 켜짐", "소파에 앉음"],
  actions: ["컵 치우기", "TV 켜기", "TV 끄기"],
};
const good: UserFsm = { states: [
  { id: "음수 중", timerSec: 10, next: [
    { on: ["자리 떠남–소파"], action: "Start_Timer", to: "음수 중" },
    { on: ["컵으로 마심"], action: "Stop_Timer", to: "음수 중" },
    { on: ["Timeout"], action: "컵 치우기", to: "음수 끝" },
  ] },
  { id: "음수 끝", next: [{ on: ["컵으로 마심"], to: "음수 중" }] },
] };
const s = (sec: number) => Date.parse("2026-12-01T21:00:00+09:00") + sec * 1000;

const fakeLlm = (answers: (string | Error)[]) => {
  const seen: PamMessage[][] = [];
  return {
    seen,
    complete: async (messages: PamMessage[]) => {
      seen.push(messages.map((m) => ({ ...m })) as PamMessage[]);
      const a = answers.shift();
      if (a === undefined) throw new Error("답이 더 없다");
      if (a instanceof Error) throw a;
      return a;
    },
  };
};
const texts = (m: PamMessage[]) => m.map((x) => (typeof x.content === "string" ? x.content : x.content.map((c) => c.text).join("\n"))).join("\n");

// 첫날: 빈 FSM이라 관찰만 하고, 그 기록으로 밤에 만든다
const firstDay = () => {
  const r = new UserFsmRunner({ states: [] });
  const day = [
    { t: s(0), trigger: "컵으로 마심", state: "음수 중" },
    { t: s(2), trigger: "없음", state: "음수 중" },
    { t: s(4), trigger: "없음", state: "음수 중" },
    { t: s(6), trigger: "자리 떠남–소파" },
    { t: s(8), trigger: "없음" },
  ];
  const happened = day.flatMap((d) => r.camera(d));
  return { day, happened, previous: { states: [] }, lists };
};

describe("밤에 FSM 만들기", () => {
  it("낮 기록은 바뀐 줄만 남기고, 로봇 기록은 넘어감을 뺀다", () => {
    const { day, happened } = firstDay();
    expect(dayLines(day)).toEqual([
      "21:00:00 | 상태 음수 중 | 트리거 컵으로 마심",
      "21:00:06 | 상태 모름 | 트리거 자리 떠남–소파",
    ]);
    expect(happenedLines(happened)).toContain("21:00:02 | 음수 중: FSM에 없는 상태라 옮기지 않음");
    expect(happenedLines(happened)).toContain("21:00:06 | 대기에서 자리 떠남–소파: 탈 화살표가 없어 무시");
  });

  it("지시문에 규칙 9개·목록·만드는 법·첫날 표시·오늘 기록을 넣는다. 행동 설명은 넣지 않는다", () => {
    const m = texts(nightMessages(firstDay()));
    expect(m).toContain("1. 상태는 이 목록에서만 고르고");
    expect(m).toContain("9. 화살표가 가는 상태는 이 FSM 안에 있는 상태여야 한다.");
    expect(m).toContain("컵 치우기, TV 켜기, TV 끄기");
    expect(m).toContain("(없음, 오늘이 첫날)");
    expect(m).toContain("21:00:00 | 상태 음수 중 | 트리거 컵으로 마심");
    expect(m).not.toContain("싱크대");
    expect(m).not.toContain("자리를 비운 뒤");
  });

  it("첫날은 만드는 법, 둘째 날부터는 고치는 법을 준다. 둘 다 사람이 하지 않은 도움을 지어내지 말라고 한다(논문 반성 지시문을 옮김)", () => {
    const build = texts(nightMessages(firstDay()));
    expect(build).toContain("# 만드는 법");
    expect(build).not.toContain("# 고치는 법");
    expect(build).toContain("사용자 FSM을 처음부터 만든다");
    const update = texts(nightMessages({ ...firstDay(), previous: good }));
    expect(update).toContain("# 고치는 법");
    expect(update).not.toContain("# 만드는 법");
    expect(update).toContain("상태나 화살표는 분명히 틀렸을 때만 지운다");
    // 논문의 «적게보다 많이 쪽» 줄은 뺐다(2026-12-01 사용자 결정: 고치는 밤마다 사람이 하지 않은 도움을 지어냄)
    expect(update).toContain("더하는 화살표의 행동도 오늘 사람이 직접 한 일이어야 한다. 애매하면 더하지 않는다.");
    expect(update).not.toContain("망설여지면 더하는 쪽");
    for (const m of [build, update]) {
      expect(m).toContain("사람이 직접 한 일을 하나씩 다시 적는다");
      expect(m).toContain("그럴듯해 보여도 사람이 하지 않은 도움은 넣지 않는다");
      expect(m).toContain("같은 물건 트리거는 금지다");
      expect(m).toContain("도움 화살표의 트리거는 로봇이 돕든 말든 사람이 여전히 할 행동이어야 한다");
      expect(m).toContain("처음 시작 상태(「대기」)는 FSM에 넣지 않는다");
      expect(m.indexOf("# 입력")).toBeLessThan(m.indexOf("# 기억의 모양"));
      expect(m.indexOf("# 기억의 모양")).toBeLessThan(m.indexOf("\n[규칙]\n"));
    }
  });

  it("규칙을 지킨 답은 한 번에 받는다", async () => {
    const llm = fakeLlm([JSON.stringify(good)]);
    expect(await buildFsm(llm, firstDay())).toEqual({ fsm: good, errors: [], tries: 1, kept: false });
  });

  it("어기면 어긴 곳을 알려 주고 한 번 더 묻는다", async () => {
    const bad = { states: [{ id: "음수 중", next: [] }] };
    const llm = fakeLlm(["```json\n" + JSON.stringify(bad) + "\n```", JSON.stringify(good)]);
    const built = await buildFsm(llm, firstDay());
    expect(built).toEqual({ fsm: good, errors: [], tries: 2, kept: false });
    expect(texts(llm.seen[1]!)).toContain("상태 음수 중: 짝인 음수 끝이 없다");
  });

  it("두 번 다 어기거나 LLM이 실패하면 전날 FSM을 그대로 쓴다", async () => {
    const input = { ...firstDay(), previous: good };
    const built = await buildFsm(fakeLlm(["모르겠다", new Error("시간 초과")]), input);
    expect(built).toEqual({ fsm: good, errors: ["LLM 실패: 시간 초과"], tries: 2, kept: true });
  });

  it("모양이 틀린 답은 어디가 틀렸는지 알려 준다", () => {
    expect(parseFsm('{"states": [{"id": "음수 중", "timerSec": "10", "next": [{"on": "컵으로 마심", "to": "음수 끝"}]}]}')).toEqual([
      "상태 음수 중: timerSec는 숫자여야 한다",
      "화살표 음수 중[0]: on(글 목록), to(글), action(글, 없으면 뺌) 모양이어야 한다",
    ]);
  });

  it("밤에 만든 FSM으로 다음 날 돕는다: 떠나고 10초 뒤 컵 치우기", async () => {
    const built = await buildFsm(fakeLlm([JSON.stringify(good)]), firstDay());
    const r = new UserFsmRunner(built.fsm);
    r.camera({ t: s(100), trigger: "컵으로 마심", state: "음수 중" });
    r.camera({ t: s(102), trigger: "없음", state: "음수 중" });
    r.camera({ t: s(104), trigger: "자리 떠남–소파" });
    expect(r.camera({ t: s(114), trigger: "없음" })).toEqual([
      { t: s(114), kind: "action", trigger: "Timeout", action: "컵 치우기" },
      { t: s(114), kind: "move", trigger: "Timeout", from: "음수 중", to: "음수 끝" },
    ]);
  });
});
