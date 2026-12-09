// 실험 A: 눈치서버가 지금 내는 맥주 계획(tests/beer-execution.test.ts)을 VirtualHome 동작 이름으로 옮겨
// VirtualHome PDDL 규칙으로 검사·고치고, 끝 조건을 결과에서 만든다. LLM 없음.
// 눈치 동작 → VirtualHome: 가기 → walk_towards, 꺼내기 → grab, 놓기 → put_on
// 실행: node --experimental-strip-types code/run-beer.ts → runs/beer.json
import { readFileSync, writeFileSync } from "node:fs";
import { goalOf } from "./goals.ts";
import { loadWorld, type Scene } from "./home.ts";
import { repair, run, stepText, type Step } from "./simulate.ts";
import { untilOf } from "./until.ts";

const data = JSON.parse(readFileSync(new URL("../data/tasks.json", import.meta.url), "utf8")) as { scenes: Record<string, Scene> };
const w = loadWorld(data.scenes.mokryeon_180b!);
const FRIDGE = "fridge_bbc363a3", TABLE = "coffee_table_38536572";
const noonchi: Step[] = [
  { act: "walk_towards", args: [FRIDGE] }, { act: "grab", args: ["beer_1"] },
  { act: "walk_towards", args: [TABLE] }, { act: "put_on", args: ["beer_1", TABLE] },
];
const goal = goalOf({ template: "bring", object: "beer_1" }, w);
const before = run(noonchi, w, goal);
const fixed = repair(noonchi, w, goal);

const out = {
  rules: "data/vh/virtualhome.pddl (VirtualHome, EAI 원본) + data/noonchi.pddl (우리가 더한 동작 4개)",
  derived_facts: w.derived,
  goal: goal.map((g) => g.text),
  noonchi_plan: noonchi.map(stepText),
  check: before.errors,
  repairs: fixed.repairs.map((r) => ({ ...r, step: stepText(r.step) })),
  fixed_plan: fixed.plan.map((s, i) => ({ step: stepText(s), until: untilOf(s, fixed.result.states[i]!, w) })),
  fixed_ok: fixed.result.goalOk,
};
writeFileSync(new URL("../runs/beer.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");

console.log("좌표에서 만든 사실:"); for (const d of w.derived) console.log("  " + d);
console.log("\n목표:", out.goal.join(", "));
console.log("\n눈치 계획:", out.noonchi_plan.join(" → "));
console.log("검사:", before.errors.map((e) => `${e.step}번 [${e.type}] ${e.reason}`).join(" / "));
console.log("\n고친 곳:"); for (const r of out.repairs) console.log(`  ${r.at}번에 ${r.step} 넣음 ← ${r.why}`);
console.log("\n고친 계획과 끝 조건:"); for (const [i, s] of out.fixed_plan.entries()) console.log(`  ${i + 1}. ${s.step}  until ${JSON.stringify(s.until)}`);
console.log("\n목표 달성:", out.fixed_ok);
