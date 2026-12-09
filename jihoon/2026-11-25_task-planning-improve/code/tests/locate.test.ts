// 자리 모르는 물건: 자리 알면 그대로 / 말로 들으면 믿음 / 모르면 두 번 묻기 → 확인 → 없으면 다음 후보. LLM 대신 정해 둔 답(scriptedAsk).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describeWorld, loadWorld, type Scene } from "../home.ts";
import { goalOf } from "../goals.ts";
import { scriptedAsk } from "../locate.ts";
import { handle } from "../pipeline.ts";
import { run, stepText, type Step } from "../simulate.ts";

const data = JSON.parse(readFileSync(new URL("../../data/tasks.json", import.meta.url), "utf8")) as { scenes: Record<string, Scene> };
const FRIDGE = "fridge_bbc363a3", KIMCHI = "kimchi_fridge_bce0bf96", TABLE = "coffee_table_38536572";
const BEER = { template: "bring", object: "beer_1" } as const;

/** 목련 집에서 맥주만 '본 적 없음'으로 바꾼다. 실제 자리(정답)는 where. */
function lostBeer(where: string) {
  const sc = structuredClone(data.scenes.mokryeon_180b!);
  sc.items = sc.items.map((it) => (it.id === "beer_1" ? { id: "beer_1", type: "beer_can", label: "맥주 캔", inside: where, hidden: true } : it));
  return loadWorld(sc);
}
const acts = (p: Step[]) => p.map(stepText);

test("자리를 알면 묻지 않고 EAI대로 계획한다", async () => {
  const ask = scriptedAsk([], []);
  const r = await handle(BEER, loadWorld(data.scenes.mokryeon_180b!), { ask });
  assert.equal(r.mode, "known");
  assert.equal(ask.asked.length, 0);
  assert.equal(r.ok, true, r.reason);
  assert.ok(!r.plan.some((s) => s.act === "check"), "본 자리라 확인 단계가 없다");
});

test("말에 자리가 있으면(냉장고에서 맥주) 묻지 않고 그 자리를 믿는다", async () => {
  const ask = scriptedAsk([], []);
  const r = await handle({ ...BEER, from: FRIDGE }, lostBeer(FRIDGE), { ask });
  assert.equal(r.mode, "stated");
  assert.equal(ask.asked.length, 0);
  assert.equal(r.ok, true, r.reason);
});

test("모르면 두 번 묻는다(방 → 그 방 가구). 보기는 트윈에서 온다", async () => {
  const ask = scriptedAsk(["kitchen"], [FRIDGE]);
  const r = await handle(BEER, lostBeer(FRIDGE), { ask });
  assert.equal(r.mode, "guessed");
  assert.deepEqual(ask.asked.map((q) => q.kind), ["room", "receptacle"]);
  assert.ok(ask.asked[0]!.options.some((o) => o.id === "balcony_north"));
  assert.ok(ask.asked[1]!.options.some((o) => o.id === FRIDGE) && ask.asked[1]!.options.every((o) => o.id !== KIMCHI), "두 번째 보기는 고른 방의 가구만");
  assert.equal(r.attempts.length, 1);
  assert.equal(r.attempts[0]!.found, true);
  assert.ok(r.plan.findIndex((s) => s.act === "check") < r.plan.findIndex((s) => s.act === "grab"), "짐작한 자리는 확인하고 집는다");
  assert.equal(r.ok, true, r.reason);
});

test("첫 후보에 없으면 그 가구를 빼고 다시 묻고, 지금 선 자리에서 다시 계획한다", async () => {
  const ask = scriptedAsk(["kitchen", "balcony_north"], [FRIDGE, KIMCHI]);
  const r = await handle(BEER, lostBeer(KIMCHI), { ask });
  assert.deepEqual(r.attempts.map((a) => [a.candidate.place, a.found]), [[FRIDGE, false], [KIMCHI, true]]);
  assert.deepEqual(ask.asked[2]!.tried, [FRIDGE], "두 번째 차례에는 냉장고를 이미 봤다고 알려 준다");
  const done = acts(r.done);
  assert.ok(done.indexOf(`check(${FRIDGE})`) < done.indexOf(`check(${KIMCHI})`));
  assert.ok(done.includes(`close(${FRIDGE})`), "열어 본 냉장고는 닫는다(집 규칙)");
  assert.equal(r.ok, true, r.reason);
});

test("보기에 없는 답은 버린다", async () => {
  const r = await handle(BEER, lostBeer(FRIDGE), { ask: scriptedAsk(["garage"], []) });
  assert.equal(r.ok, false);
  assert.match(r.reason!, /후보 없음/);
});

test("검사 구멍: 자리 모르는 물건 쪽으로 걷기만 하고 집으면 통과하지 않는다", () => {
  const w = lostBeer(FRIDGE);
  const g = goalOf(BEER, w);
  const p: Step[] = [{ act: "walk_towards", args: ["beer_1"] }, { act: "grab", args: ["beer_1"] }, { act: "walk_towards", args: [TABLE] }, { act: "put_on", args: ["beer_1", TABLE] }];
  const r = run(p, w, g, "check");
  assert.equal(r.goalOk, false);
  assert.equal(r.errors[0]!.type, "unknown_precondition");
});

test("본 적 없는 물건의 실제 자리는 계획 설명에 나오지 않는다", () => {
  const text = describeWorld(lostBeer(KIMCHI));
  assert.ok(!text.includes(`beer_1 ${KIMCHI}`));
  assert.match(text, /- beer_1: beer; [^\n]*맥주 캔/);
  assert.ok(!/- beer_1: [^\n]*방 /.test(text), "방도 모른다");
});
