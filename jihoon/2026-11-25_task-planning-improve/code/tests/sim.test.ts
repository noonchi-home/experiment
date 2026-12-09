import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DOMAIN, loadWorld, type Scene } from "../home.ts";
import { goalOf, type GoalSpec } from "../goals.ts";
import { repair, run, type Step } from "../simulate.ts";
import { untilOf } from "../until.ts";
import { vhOf } from "../vh-names.ts";

const data = JSON.parse(readFileSync(new URL("../../data/tasks.json", import.meta.url), "utf8")) as { scenes: Record<string, Scene> };
const mok = () => loadWorld(data.scenes.mokryeon_180b!);
const one = () => loadWorld(data.scenes.oneroom!);
const FRIDGE = "fridge_bbc363a3", TABLE = "coffee_table_38536572";
const acts = (p: Step[]) => p.map((s) => s.act);

/** 눈치서버 지금 맥주 계획(tests/beer-execution.test.ts)을 VirtualHome 동작으로: 가기 → 꺼내기 → 가기 → 놓기. */
const NOONCHI_BEER: Step[] = [
  { act: "walk_towards", args: [FRIDGE] }, { act: "grab", args: ["beer_1"] },
  { act: "walk_towards", args: [TABLE] }, { act: "put_on", args: ["beer_1", TABLE] },
];

test("규칙은 VirtualHome 파일에서 온다: 동작 33개 + 우리 것 4개, 속성은 properties_data.json", () => {
  assert.equal([...DOMAIN.actions.values()].filter((a) => a.from === "virtualhome.pddl").length, 33);
  assert.deepEqual([...DOMAIN.actions.values()].filter((a) => a.from === "noonchi.pddl").map((a) => a.name), ["hand_over", "remote_switch_on", "remote_switch_off", "check"]);
  assert.deepEqual(vhOf("fridge").props, ["can_open", "has_switch", "containers", "has_plug"]);
  assert.deepEqual(vhOf("beer_can").props.slice(0, 2), ["grabbable", "drinkable"]);
});

test("좌표에서 사실이 나온다: 리모컨은 TV장 위, 사용자 손이 닿는 면은 소파 앞 탁자", () => {
  const w = mok();
  assert.ok(w.state.facts.has("obj_ontop remote_1 tv_stand_2fdbdf48"));
  assert.ok(w.state.facts.has(`user_reach ${TABLE}`));
  assert.ok(!w.state.facts.has("user_reach bookcase_6b627971"), "벽 너머 책장은 손이 닿지 않는다");
  assert.ok(w.state.facts.has(`obj_next_to beer_1 ${FRIDGE}`) && w.state.facts.has(`obj_next_to ${FRIDGE} beer_1`));
});

test("눈치 맥주 계획은 grab에서 멈춘다: 냉장고가 닫혀 있다(VirtualHome grab의 전제, 빠진 단계)", () => {
  const w = mok();
  const r = run(NOONCHI_BEER, w, goalOf({ template: "bring", object: "beer_1" }, w));
  assert.equal(r.executable, false);
  assert.equal(r.errors[0]!.type, "missing_step");
  assert.equal(r.errors[0]!.step, 2);
  assert.match(r.errors[0]!.reason, /not closed fridge/);
});

test("고치기: 도메인에서 찾은 open을 grab 앞에, close를 grab 바로 뒤에 넣는다", () => {
  const w = mok();
  const g = goalOf({ template: "bring", object: "beer_1" }, w);
  const { plan, result } = repair(NOONCHI_BEER, w, g);
  assert.deepEqual(acts(plan), ["walk_towards", "open", "grab", "close", "walk_towards", "put_on"]);
  assert.equal(result.goalOk, true);
  assert.equal(result.errors.length, 0);
});

test("같은 코드, 다른 일: 우유 냉장고에 넣기도 open·close가 붙는다", () => {
  const w = mok();
  const g = goalOf({ template: "put", object: "milk_1", dest: FRIDGE }, w);
  const p: Step[] = [{ act: "grab", args: ["milk_1"] }, { act: "walk_towards", args: [FRIDGE] }, { act: "put_inside", args: ["milk_1", FRIDGE] }];
  const { plan, result } = repair(p, w, g);
  assert.deepEqual(acts(plan), ["grab", "walk_towards", "open", "put_inside", "close"]);
  assert.equal(result.goalOk, true);
});

test("다른 집: 원룸에는 사용자 앞 탁자가 없어 놓기로는 목표가 안 된다, 건네기로 된다", () => {
  const w = one();
  const g = goalOf({ template: "bring", object: "beer_1" }, w);
  const toDesk: Step[] = [{ act: "walk_towards", args: ["fridge_1"] }, { act: "open", args: ["fridge_1"] }, { act: "grab", args: ["beer_1"] }, { act: "close", args: ["fridge_1"] }, { act: "walk_towards", args: ["desk_1"] }, { act: "put_on", args: ["beer_1", "desk_1"] }];
  assert.equal(run(toDesk, w, g).goalOk, false);
  const hand: Step[] = [...toDesk.slice(0, 4), { act: "walk_towards", args: ["bed_1"] }, { act: "hand_over", args: ["beer_1", "user"] }];
  assert.equal(run(hand, w, g).goalOk, true);
});

test("모름: 아이스크림이 냉동실에 있는지 모르면 grab 전에 check를 넣는다", () => {
  const w = mok();
  const FZ = "freezer_0c022ae2";
  const g = goalOf({ template: "bring", object: "icecream_1" }, w);
  const p: Step[] = [{ act: "walk_towards", args: [FZ] }, { act: "open", args: [FZ] }, { act: "grab", args: ["icecream_1"] }, { act: "close", args: [FZ] }, { act: "walk_towards", args: [TABLE] }, { act: "put_on", args: ["icecream_1", TABLE] }];
  assert.equal(run(p, w, g).errors[0]!.type, "unknown_precondition");
  assert.equal(run(p, w, g, "truth").goalOk, true, "실제로는 냉동실에 있다");
  const { plan, result } = repair(p, w, g);
  assert.deepEqual(acts(plan), ["walk_towards", "open", "check", "grab", "close", "walk_towards", "put_on"]);
  assert.equal(result.goalOk, true);
});

test("문법·속성 오류: 없는 물건·없는 동작·인자 수, 할 수 없는 동작(VirtualHome 속성)", () => {
  const w = mok();
  const g = goalOf({ template: "bring", object: "beer_1" } as GoalSpec, w);
  assert.equal(run([{ act: "walk_towards", args: ["kitchen_north"] }], w, g).errors[0]!.type, "hallucination");
  assert.equal(run([{ act: "fly", args: [] }], w, g).errors[0]!.type, "hallucination");
  assert.equal(run([{ act: "put_on", args: ["beer_1"] }], w, g).errors[0]!.type, "arg_count");
  const r = run([{ act: "walk_towards", args: [TABLE] }, { act: "open", args: [TABLE] }], w, g);
  assert.equal(r.errors[0]!.type, "affordance");
  assert.match(r.errors[0]!.reason, /can_open/);
});

test("쓸데없는 단계를 찾는다: 가전 연결로 켜면 TV 앞에 갈 필요가 없다", () => {
  const w = mok();
  const g = goalOf({ template: "device", device: "tv_62442cb3", to: "on" }, w);
  const r = run([{ act: "walk_towards", args: ["tv_62442cb3"] }, { act: "remote_switch_on", args: ["tv_62442cb3"] }], w, g);
  assert.equal(r.goalOk, true);
  assert.deepEqual(r.errors.map((e) => [e.type, e.step]), [["additional_step", 1]]);
  assert.equal(run([{ act: "walk_towards", args: ["tv_62442cb3"] }, { act: "switch_on", args: ["tv_62442cb3"] }], w, g).goalOk, true, "VirtualHome switch_on(가서 켜기)도 된다");
});

test("끝 조건은 PDDL 결과에서 나온다", () => {
  const w = mok();
  const { plan, result } = repair(NOONCHI_BEER, w, goalOf({ template: "bring", object: "beer_1" }, w));
  const u = plan.map((s, i) => untilOf(s, result.states[i]!, w));
  assert.deepEqual(u[0], { phone_near: FRIDGE });
  assert.deepEqual(u[1], { device: FRIDGE, state: "door_open" });
  assert.deepEqual(u[2], { object: "beer_1", facts: { place: "in_hand" } });
  // 눈치서버가 손으로 쓴 맥주 놓기 끝 조건(tests/beer-execution.test.ts)과 같은 모양이 결과에서 나온다
  assert.deepEqual(u[5], { all: [{ object: "beer_1", surface: TABLE }, { not: { object: "beer_1", facts: { place: "in_hand" } } }] });
});

test("따르기: VirtualHome pour의 결과(obj_inside 물 컵)가 목표가 된다", () => {
  const w = mok();
  const g = goalOf({ template: "fill", object: "cup_1", source: "water_1" }, w);
  const p: Step[] = [{ act: "walk_towards", args: [FRIDGE] }, { act: "open", args: [FRIDGE] }, { act: "grab", args: ["water_1"] }, { act: "close", args: [FRIDGE] },
    { act: "walk_towards", args: ["dining_table_978b20c7"] }, { act: "pour", args: ["water_1", "cup_1"] }, { act: "put_on", args: ["water_1", "dining_table_978b20c7"] }];
  assert.equal(run(p, w, g, "truth").goalOk, true);
});
