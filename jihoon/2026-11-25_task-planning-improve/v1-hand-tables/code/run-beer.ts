// 실험 A: 눈치서버가 지금 내는 맥주 계획(tests/beer-execution.test.ts)을 검사·고치고, 끝 조건을 결과에서 만든다. LLM 없음.
// 실행: node --experimental-strip-types code/run-beer.ts → runs/beer.json
import { readFileSync, writeFileSync } from "node:fs";
import { ACTION } from "./actions.ts";
import { goalLiterals } from "./goals.ts";
import { loadWorld, type Scene } from "./home.ts";
import { show } from "./facts.ts";
import { repair, run, type Step } from "./simulate.ts";
import { untilOf } from "./until.ts";

const data = JSON.parse(readFileSync(new URL("../data/tasks.json", import.meta.url), "utf8")) as { scenes: Record<string, Scene> };
const w = loadWorld(data.scenes.mokryeon_180b!);
const FRIDGE = "fridge_bbc363a3", TABLE = "coffee_table_38536572";
const noonchi: Step[] = [
  { act: "go", args: [FRIDGE] }, { act: "take_out", args: ["beer_1", FRIDGE] },
  { act: "go", args: [TABLE] }, { act: "place", args: ["beer_1", TABLE] },
];
const goal = goalLiterals({ template: "bring", object: "beer_1" }, w);
const before = run(noonchi, w, goal);
const fixed = repair(noonchi, w, goal);
const line = (s: Step) => `${ACTION.get(s.act)?.ko ?? s.act}(${s.args.join(", ")})`;

const out = {
  derived_facts: w.derived,
  goal: goal.map(show),
  noonchi_plan: noonchi.map(line),
  check: before.errors,
  repairs: fixed.repairs.map((r) => ({ ...r, step: line(r.step) })),
  fixed_plan: fixed.plan.map((s, i) => ({ step: line(s), until: untilOf(s, fixed.result.states[i]!, w) })),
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
