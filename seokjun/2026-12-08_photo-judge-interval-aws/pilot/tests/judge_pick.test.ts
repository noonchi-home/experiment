// 시험용 앱 사본(앱 main + pilot/judge-app.patch)의 판정 검사 코드(TriggerPicker) 시험: 한 번에 여러 신호(12-08).
// 돌리기: APP_MAIN=<앱 사본 폴더> npx tsx --test tests/judge_pick.test.ts — APP_MAIN이 없으면 건너뛴다(앱 사본은 이 저장소 밖에 있다).
import assert from "node:assert/strict";
import { test } from "node:test";

const MAIN = process.env.APP_MAIN;
const skip = MAIN ? false : "APP_MAIN(시험용 앱 사본 폴더)이 없다";

const SOFA = { subject: "person", relation: "sitting_on", object: "sofa", change: "end" };
const TV = { subject: "person", relation: "looking_at", object: "tv", change: "end" };
// 98초에 소파에서 일어나며 TV를 그만 봄(kw-s3), 100초 판단
const TEXT = ["00:01:38 end {person}{sitting_on}{sofa}", "00:01:38 end {person}{looking_at}{tv}", "[ongoing] {person}{living_room} since 00:01:00 (40s)"].join("\n");

async function picker(answer: unknown) {
  const { TriggerPicker } = await import(`file:///${MAIN}/src/brain/userfsm/pick.ts`);
  const { PICK_LISTS } = await import(`file:///${MAIN}/src/brain/userfsm/node.ts`);
  const llm = { complete: async () => JSON.stringify(answer) };
  return new TriggerPicker(llm, PICK_LISTS, { lang: "en", offsetMinutes: 0 });
}
const signals = (p: { results?: { result: { t: number; trigger: string }; by: string }[] }) =>
  (p.results ?? []).map((x) => [x.result.t / 1000, x.result.trigger, x.by]);

test("목록의 변화가 모두 맞으면 모두 시각 차례로 낸다(판정 AI가 고름)", { skip }, async () => {
  const pk = await picker({ triggers: [{ trigger: "watching_tv stopped", evidence: TV }, { trigger: "left seat(sofa)", evidence: SOFA }], look: null });
  const p = await pk.pick(TEXT, 100_000, "idle");
  assert.deepEqual(signals(p), [[98, "left seat(sofa)", "llm"], [98, "watching_tv stopped", "llm"]]);
  assert.equal(p.result.trigger, "watching_tv stopped");
  assert.deepEqual(p.rejected, []);
  assert.ok(!pk.marked(TEXT).includes("(new)"), "다 낸 변화는 다음 판단에서 새 줄이 아니다");
});

test("근거가 틀린 것만 버리고, 못 고른 변화는 다음 판단에 새 줄로 남는다", { skip }, async () => {
  const pk = await picker({ triggers: [{ trigger: "left seat(sofa)", evidence: SOFA }, { trigger: "watching_tv stopped", evidence: null }], look: null });
  const p = await pk.pick(TEXT, 100_000, "idle");
  assert.deepEqual(signals(p), [[98, "left seat(sofa)", "llm"]]);
  assert.equal(p.rejected.length, 1);
  assert.match(p.rejected[0], /watching_tv stopped/);
  assert.match(pk.marked(TEXT), /^\(new\) 00:01:38 end \{person\}\{looking_at\}\{tv\}$/m);
  assert.doesNotMatch(pk.marked(TEXT), /^\(new\) 00:01:38 end \{person\}\{sitting_on\}\{sofa\}$/m);
});

test("빈 목록이면 앱 코드가 가장 이른 변화 하나를 낸다(안전망, 판정 AI가 고른 것 아님)", { skip }, async () => {
  const pk = await picker({ triggers: [], look: null });
  const p = await pk.pick(TEXT, 100_000, "idle");
  assert.deepEqual(signals(p), [[98, "left seat(sofa)", "code"]]);
  assert.match(pk.marked(TEXT), /^\(new\) 00:01:38 end \{person\}\{looking_at\}\{tv\}$/m);
});

test("옛 꼴 답(트리거 하나)도 받는다", { skip }, async () => {
  const pk = await picker({ trigger: "watching_tv stopped", evidence: TV, look: null });
  const p = await pk.pick(TEXT, 100_000, "idle");
  assert.deepEqual(signals(p), [[98, "watching_tv stopped", "llm"]]);
  assert.equal(p.result.trigger, "watching_tv stopped");
});

test("같은 변화를 두 번 적어도 한 번만 낸다", { skip }, async () => {
  const pk = await picker({ triggers: [{ trigger: "left seat(sofa)", evidence: SOFA }, { trigger: "left seat(sofa)", evidence: SOFA }], look: null });
  const p = await pk.pick(TEXT, 100_000, "idle");
  assert.deepEqual(signals(p), [[98, "left seat(sofa)", "llm"]]);
  assert.deepEqual(p.rejected, []);
});

// 근거 줄(12-08 준비 작업 9번): 근거로 «(new)» 줄을 베껴 적는다
const SOFA_LINE = "00:01:38 end {person}{sitting_on}{sofa}", TV_LINE = "00:01:38 end {person}{looking_at}{tv}";

test("근거 줄: 베낀 줄이 새 줄이고 정의에 맞으면 낸다(앞의 «(new)» 표시는 떼고 본다)", { skip }, async () => {
  const pk = await picker({ triggers: [{ trigger: "left seat(sofa)", line: `(new) ${SOFA_LINE}` }, { trigger: "watching_tv stopped", line: TV_LINE }], look: null });
  const p = await pk.pick(TEXT, 100_000, "idle");
  assert.deepEqual(signals(p), [[98, "left seat(sofa)", "llm"], [98, "watching_tv stopped", "llm"]]);
  assert.deepEqual(p.rejected, []);
});

test("근거 줄: 정의와 안 맞는 줄·새 줄이 아닌 줄·빈 줄은 버린다", { skip }, async () => {
  const pk = await picker({ triggers: [{ trigger: "left seat(sofa)", line: TV_LINE }, { trigger: "watching_tv stopped", line: "00:01:20 end {person}{looking_at}{tv}" },
    { trigger: "picked up cup", line: null }], look: null });
  const p = await pk.pick(TEXT, 100_000, "idle");
  assert.deepEqual(signals(p), [[98, "left seat(sofa)", "code"]], "판정 AI가 하나도 못 맞히면 안전망");
  assert.equal(p.rejected.length, 3);
  assert.match(p.rejected[0], /정의와 안 맞음/);
  assert.match(p.rejected[1], /새 줄이 아닌 줄/);
  assert.match(p.rejected[2], /근거 줄 꼴이 아니다/);
});

test("근거 줄: 이미 판단한 줄을 다시 베끼면 버린다", { skip }, async () => {
  const pk = await picker({ triggers: [{ trigger: "left seat(sofa)", line: SOFA_LINE }, { trigger: "watching_tv stopped", line: TV_LINE }], look: null });
  await pk.pick(TEXT, 100_000, "idle");
  const p = await pk.pick(TEXT, 102_000, "idle");
  assert.deepEqual(signals(p), []);
  assert.equal(p.rejected.length, 2);
  assert.ok(p.rejected.every((x: string) => /새 줄이 아닌 줄/.test(x)));
});

test("근거 줄: 말 트리거는 새로 들어온 «사람이 말함» 줄이 있어야 낸다", { skip }, async () => {
  const SAID = "00:01:39 사람이 말함: 「물 좀 줘」";
  const pk = await picker({ triggers: [{ trigger: "asked for water", line: SAID }, { trigger: "other request", line: SOFA_LINE }], look: null });
  const p = await pk.pick(`${TEXT}\n${SAID}`, 100_000, "idle");
  assert.deepEqual(signals(p).map((x) => x.slice(1)), [["asked for water", "llm"]]);
  assert.equal(p.rejected.length, 1);
  assert.match(p.rejected[0], /말한 줄이 아닌 줄/);
});

test("FSM에 넣을 카메라 결과: 낸 신호 전부를 시각 차례로(앱 node.ts·replay.ts가 차례로 넣는다)", { skip }, async () => {
  const { cameraResults } = await import(`file:///${MAIN}/src/brain/userfsm/pick.ts`);
  const pk = await picker({ triggers: [{ trigger: "watching_tv stopped", line: TV_LINE }, { trigger: "left seat(sofa)", line: SOFA_LINE }], look: null });
  const p = await pk.pick(TEXT, 100_000, "idle");
  assert.deepEqual(cameraResults(p).map((r: { t: number; trigger: string }) => [r.t / 1000, r.trigger]), [[98, "left seat(sofa)"], [98, "watching_tv stopped"]]);
  assert.equal(cameraResults(p).at(-1), p.result, "마지막은 상태 칸이 붙은 result 그대로");
  const none = await (await picker({ triggers: [], look: null })).pick("[ongoing] {person}{living_room} since 00:01:00 (40s)", 100_000, "idle");
  assert.deepEqual(cameraResults(none), [none.result], "신호가 없으면 none 결과 하나(시각만 지남)");
});

test("없음이면 신호가 없다", { skip }, async () => {
  const pk = await picker({ triggers: [], look: null });
  const p = await pk.pick("[ongoing] {person}{living_room} since 00:01:00 (40s)", 100_000, "idle");
  assert.deepEqual(signals(p), []);
  assert.equal(p.result.trigger, "none");
});
