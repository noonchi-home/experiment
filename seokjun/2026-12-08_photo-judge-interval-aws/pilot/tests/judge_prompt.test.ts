// 판정 AI 신호만 모드 시험(12-08 결정: 정오 설계, 지금 상태 안 보여 줌). 돌리기: npx tsx --test tests/judge_prompt.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { signalOnly } from "../judge_prompt.ts";

const SYSTEM = [
  "You are the situation-understanding part of a household robot that helps a person at home. Every 2 seconds you pick the person's current state for each activity and the one change (trigger) that just happened.",
  "You do not decide what the robot does. The robot's memory (the user FSM) decides that from the state and trigger you pick. So do not ask whether to help; only report accurately what is going on now.",
  "",
  "# Inputs",
  '- [Current state]: the person\'s states as the robot knows them now. It starts as "idle".',
  "- [User FSM]: the robot's memory.",
  "",
  "# Task 1: pick the current state",
  "- States only from this list: drinking ongoing, drinking done",
  "- \"<activity> done\": what the activity left behind has been cleared away.",
  "",
  "# Task 2: pick the trigger",
  "- One trigger from this list, or \"none\". The text in brackets is how to recognise it in the observation.",
  "  · left seat(sofa) ({person}{sitting_on}{sofa} ends)",
  "- Otherwise pick a trigger only from a change in a line marked \"(new)\".",
  "- If several \"(new)\" lines match triggers, pick one. Prefer changes that move the state. If nothing matches, \"none\".",
  "",
  "# Task 3: write the evidence",
  "- For a camera trigger, write the change you picked it from, with the words exactly as in that line:",
  "- For none or a trigger from spoken words, the evidence is null.",
  "",
  "# Answer",
  '{"observation": "<one sentence>", "state": ["..."], "trigger": "<trigger or none>", "evidence": null}',
].join("\n");
const USER = ["[Current state] drinking ongoing", "[User FSM] (none yet)", "[Observation]", "00:00:01 start {person}{kitchen}"].join("\n");

test("상태를 고르라는 말과 지금 상태 입력 설명이 없다", () => {
  const { system } = signalOnly(SYSTEM, USER);
  assert.ok(!system.includes("current state"), system);
  assert.ok(!system.includes("[Current state]"));
  assert.ok(!system.includes("States only from this list"));
  assert.ok(system.includes("Every 2 seconds you pick the one change (trigger) that just happened."));
  assert.ok(system.includes("decides that from the trigger you pick."));
});

test("할 일 번호가 1·2로 당겨지고 트리거·근거 절은 그대로다", () => {
  const { system } = signalOnly(SYSTEM, USER);
  assert.ok(system.includes("# Task 1: pick the trigger\n- One trigger from this list"));
  assert.ok(system.includes("# Task 2: write the evidence\n- For a camera trigger"));
  assert.ok(!system.includes("# Task 3"));
});

test("답 모양에 상태·근거 줄 칸이 없고 트리거·증거·볼 것만 있다", () => {
  const { system } = signalOnly(SYSTEM, USER);
  const answer = system.slice(system.indexOf("# Answer"));
  assert.ok(answer.includes('"trigger"') && answer.includes('"evidence"') && answer.includes('"look"'));
  assert.ok(!answer.includes('"state"') && !answer.includes('"basis"') && !answer.includes('"observation"'));
  assert.ok(system.includes("# Looking at the photo"));
});

test("판정 AI에 보내는 글에 지금 상태 줄이 없다", () => {
  const { user } = signalOnly(SYSTEM, USER);
  assert.equal(user, ["[User FSM] (none yet)", "[Observation]", "00:00:01 start {person}{kitchen}"].join("\n"));
});

test("여러 신호 모드: 새 변화마다 신호 하나씩 시각 차례로, 답은 목록이다", () => {
  const { system } = signalOnly(SYSTEM, USER, { many: true });
  assert.ok(system.includes("Every 2 seconds you pick the changes (triggers) that just happened."), system);
  assert.ok(system.includes("decides that from the triggers you pick."));
  assert.ok(system.includes("# Task 1: pick the triggers\n- Triggers only from this list. The text in brackets is how to recognise each in the observation."));
  assert.ok(system.includes("  · left seat(sofa) ({person}{sitting_on}{sofa} ends)"));
  assert.ok(system.includes("- Pick every \"(new)\" change that matches a trigger"));
  assert.ok(!system.includes("pick one") && !system.includes("Prefer changes"));
  assert.ok(system.includes("- For each camera trigger, write the change you picked it from"));
  assert.ok(system.includes("- For a trigger from spoken words, the evidence is null."));
  const answer = system.slice(system.indexOf("# Answer"));
  assert.ok(answer.includes('{"triggers": [{"trigger": "<trigger>", "evidence": <evidence or null>}'), answer);
  assert.ok(answer.includes('"look"') && !answer.includes('"state"'));
});

test("여러 신호 모드가 아니면 지시문은 하나 고르기 그대로다", () => {
  const { system } = signalOnly(SYSTEM, USER);
  assert.ok(system.includes("- If several \"(new)\" lines match triggers, pick one."));
  assert.ok(system.includes('{"trigger": "<trigger or none>", "evidence": <evidence or null>, "look": "<question or null>"}'));
});

test("근거 줄 모드: 근거 절이 «(new)» 줄 베끼기로 바뀌고 답 칸은 line이다", () => {
  const { system } = signalOnly(SYSTEM, USER, { many: true, line: true });
  assert.ok(system.includes("# Task 2: write the evidence\n- For each trigger, copy the \"(new)\" line you picked it from into \"line\", exactly as it is written."), system);
  assert.ok(system.includes("- For a trigger from spoken words, copy the \"(new)\" line with the words the person said. With no such line, do not pick a trigger from spoken words."));
  assert.ok(!system.includes("with the words exactly as in that line") && !system.includes("the evidence is null"));
  assert.ok(system.includes("- Pick every \"(new)\" change that matches a trigger"));
  assert.ok(system.includes("\n\n# Looking at the photo"), "근거 절 뒤 절은 그대로 이어진다");
  const answer = system.slice(system.indexOf("# Answer"));
  assert.ok(answer.includes('{"triggers": [{"trigger": "<trigger>", "line": "<the (new) line, copied>"}], "look": "<question or null>"}'), answer);
  assert.ok(!answer.includes('"evidence"'));
});

test("근거 줄 모드는 여러 신호 모드와 함께만 쓴다", () => {
  assert.throws(() => signalOnly(SYSTEM, USER, { line: true }));
});

test("지시문 모양이 예상과 다르면 멈춘다", () => {
  assert.throws(() => signalOnly(SYSTEM.replace("# Task 1: pick the current state", "# Task 1: something"), USER));
  assert.throws(() => signalOnly(SYSTEM, USER.replace("[Current state] drinking ongoing\n", "")));
  assert.throws(() => signalOnly(SYSTEM.replace("If several", "When several"), USER, { many: true }));
});
