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

test("없음이면 신호가 없다", { skip }, async () => {
  const pk = await picker({ triggers: [], look: null });
  const p = await pk.pick("[ongoing] {person}{living_room} since 00:01:00 (40s)", 100_000, "idle");
  assert.deepEqual(signals(p), []);
  assert.equal(p.result.trigger, "none");
});
