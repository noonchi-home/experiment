import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadWorld, type Scene } from "../home.ts";
import { goalLiterals, type GoalSpec } from "../goals.ts";
import { repair, run, type Step } from "../simulate.ts";
import { untilOf } from "../until.ts";

const data = JSON.parse(readFileSync(new URL("../../data/tasks.json", import.meta.url), "utf8")) as { scenes: Record<string, Scene> };
const mok = () => loadWorld(data.scenes.mokryeon_180b!);
const one = () => loadWorld(data.scenes.oneroom!);
const FRIDGE = "fridge_bbc363a3", TABLE = "coffee_table_38536572";

/** 눈치서버 지금 맥주 계획(tests/beer-execution.test.ts): 냉장고로 → 꺼내기 → 탁자로 → 놓기. */
const NOONCHI_BEER: Step[] = [
  { act: "go", args: [FRIDGE] }, { act: "take_out", args: ["beer_1", FRIDGE] },
  { act: "go", args: [TABLE] }, { act: "place", args: ["beer_1", TABLE] },
];

test("좌표에서 사실이 나온다: 리모컨은 TV 선반 위, 사용자 손이 닿는 면은 소파 앞 탁자", () => {
  const w = mok();
  assert.ok(w.state.facts.has("on remote_1 tv_stand_2fdbdf48"));
  assert.ok(w.state.facts.has(`user_reach ${TABLE}`));
  assert.ok(!w.state.facts.has("user_reach bookcase_6b627971"), "벽 너머 책장은 손이 닿지 않는다");
});

test("눈치 맥주 계획은 꺼내기에서 멈춘다: 냉장고가 닫혀 있다(빠진 단계)", () => {
  const w = mok();
  const r = run(NOONCHI_BEER, w, goalLiterals({ template: "bring", object: "beer_1" }, w));
  assert.equal(r.executable, false);
  assert.equal(r.errors[0]!.type, "missing_step");
  assert.equal(r.errors[0]!.step, 2);
  assert.match(r.errors[0]!.reason, /not closed fridge/);
});

test("고치기: 냉장고 열기를 꺼내기 앞에, 닫기를 꺼낸 바로 뒤에 넣는다", () => {
  const w = mok();
  const g = goalLiterals({ template: "bring", object: "beer_1" }, w);
  const { plan, result } = repair(NOONCHI_BEER, w, g);
  assert.deepEqual(plan.map((s) => s.act), ["go", "open", "take_out", "close", "go", "place"]);
  assert.equal(result.goalOk, true);
  assert.equal(result.errors.length, 0);
});

test("같은 코드, 다른 일: 우유 냉장고에 넣기도 열기·닫기가 붙는다", () => {
  const w = mok();
  const g = goalLiterals({ template: "put", object: "milk_1", dest: FRIDGE }, w);
  const p: Step[] = [{ act: "pick", args: ["milk_1", "dining_table_978b20c7"] }, { act: "go", args: [FRIDGE] }, { act: "put_in", args: ["milk_1", FRIDGE] }];
  const { plan, result } = repair(p, w, g);
  assert.deepEqual(plan.map((s) => s.act), ["pick", "go", "open", "put_in", "close"]);
  assert.equal(result.goalOk, true);
});

test("다른 집: 원룸에는 사용자 앞 탁자가 없어 놓기로는 목표가 안 된다, 건네기로 된다", () => {
  const w = one();
  const g = goalLiterals({ template: "bring", object: "beer_1" }, w);
  const toDesk: Step[] = [{ act: "go", args: ["fridge_1"] }, { act: "open", args: ["fridge_1"] }, { act: "take_out", args: ["beer_1", "fridge_1"] }, { act: "close", args: ["fridge_1"] }, { act: "go", args: ["desk_1"] }, { act: "place", args: ["beer_1", "desk_1"] }];
  assert.equal(run(toDesk, w, g).goalOk, false);
  const hand: Step[] = [...toDesk.slice(0, 4), { act: "go", args: ["bed_1"] }, { act: "hand_over", args: ["beer_1"] }];
  assert.equal(run(hand, w, g).goalOk, true);
});

test("모름: 아이스크림이 냉동실에 있는지 모르면 꺼내기 전에 보기를 넣는다", () => {
  const w = mok();
  const FZ = "freezer_0c022ae2";
  const g = goalLiterals({ template: "bring", object: "icecream_1" }, w);
  const p: Step[] = [{ act: "go", args: [FZ] }, { act: "open", args: [FZ] }, { act: "take_out", args: ["icecream_1", FZ] }, { act: "close", args: [FZ] }, { act: "go", args: [TABLE] }, { act: "place", args: ["icecream_1", TABLE] }];
  assert.equal(run(p, w, g).errors[0]!.type, "unknown_precondition");
  const { plan, result } = repair(p, w, g);
  assert.deepEqual(plan.map((s) => s.act), ["go", "open", "look", "take_out", "close", "go", "place"]);
  assert.equal(result.goalOk, true);
});

test("문법 오류: 없는 물건, 할 수 없는 동작", () => {
  const w = mok();
  const g = goalLiterals({ template: "bring", object: "beer_1" } as GoalSpec, w);
  assert.equal(run([{ act: "go", args: ["kitchen"] }], w, g).errors[0]!.type, "hallucination");
  assert.equal(run([{ act: "go", args: [FRIDGE] }, { act: "open", args: [TABLE] }], w, g).errors[0]!.type, "affordance");
});

test("쓸데없는 단계를 찾는다", () => {
  const w = mok();
  const g = goalLiterals({ template: "device", device: "tv_62442cb3", to: "on" }, w);
  const r = run([{ act: "go", args: ["tv_62442cb3"] }, { act: "switch_on", args: ["tv_62442cb3"] }], w, g);
  assert.equal(r.goalOk, true);
  assert.deepEqual(r.errors.map((e) => [e.type, e.step]), [["additional_step", 1]]);
});

test("끝 조건은 동작 결과에서 나온다", () => {
  const w = mok();
  const { plan, result } = repair(NOONCHI_BEER, w, goalLiterals({ template: "bring", object: "beer_1" }, w));
  const u = plan.map((s, i) => untilOf(s, result.states[i]!, w));
  assert.deepEqual(u[1], { device: FRIDGE, state: "door_open" });
  assert.deepEqual(u[2], { object: "beer_1", facts: { place: "in_hand" } });
  // 눈치서버가 손으로 쓴 맥주 놓기 끝 조건(tests/beer-execution.test.ts)과 같은 모양이 결과에서 나온다
  assert.deepEqual(u[5], { all: [{ object: "beer_1", surface: TABLE }, { not: { object: "beer_1", facts: { place: "in_hand" } } }] });
});
