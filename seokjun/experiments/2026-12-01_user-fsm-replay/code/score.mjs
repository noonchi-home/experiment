// Scores every run in this folder against the answer FSMs, following scoring.md (fixed 2026-12-03 before scoring).
// Usage: node score.mjs   → writes scores.json and scores.md in ../runs. No AI calls.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const RUN_DIR = join(HERE, "..", "runs");

// ---- answer FSMs (scoring.md section 2) ----
const A = (from, trig, to, action = null) => ({ from, trig, to, action });
const FSM1 = [
  A("drinking ongoing", "left seat", "drinking ongoing", "Start_Timer"),
  A("drinking ongoing", "sat down", "drinking ongoing", "Stop_Timer"),
  A("drinking ongoing", "put cup in sink", "drinking done"),
  A("drinking ongoing", "Timeout", "drinking done", "clear cup"),
  A("drinking done", "drinking started", "drinking ongoing"),
];
const FSM2 = [...FSM1, A("drinking ongoing", "person appeared", "drinking ongoing", "Stop_Timer")];
const FSM3 = [
  ...FSM2,
  A("drinking done", "tv on", "watching_tv ongoing"),
  A("watching_tv ongoing", "left seat", "watching_tv ongoing", "Start_Timer"),
  A("watching_tv ongoing", "sat down", "watching_tv ongoing", "Stop_Timer"),
  A("watching_tv ongoing", "tv off", "watching_tv done"),
  A("watching_tv ongoing", "Timeout", "watching_tv done", "turn off tv"),
  A("watching_tv done", "tv on", "watching_tv ongoing"),
];
const ANSWER = { FSM1, FSM2, FSM3 };
const FIVE_DAYS = ["FSM1", "FSM2", "FSM3", "FSM3", "FSM3"];
const WATER_TWO_DAYS = ["FSM1", "FSM1"];

// ---- name mapping (scoring.md section 3) ----
const STATE = { "음수 중": "drinking ongoing", "음수 끝": "drinking done", "TV시청 중": "watching_tv ongoing", "TV시청 끝": "watching_tv done" };
const TRIG = {
  "앉음": "sat down", "의자에 앉음": "sat down", "소파에 앉음": "sat down",
  "사람 나타남": "person appeared", "컵을 싱크대에 넣음": "put cup in sink", "마시기 시작": "drinking started",
  "시간 다 됨": "Timeout", "TV 켜짐": "tv on", "TV 꺼짐": "tv off",
};
const ACT = { "컵 치우기": "clear cup", "TV 끄기": "turn off tv", "타이머 켜기": "Start_Timer", "타이머 끄기": "Stop_Timer" };
const TIMER_ACTIONS = new Set(["Start_Timer", "Stop_Timer"]);
const unmapped = new Set();
const KNOWN = new Set([...Object.values(STATE), ...Object.values(TRIG), ...Object.values(ACT), "left seat", "Timeout"]);
const keep = (x) => { if (!KNOWN.has(x)) unmapped.add(x); return x; };
const nState = (s) => STATE[s] ?? keep(s);
const nTrig = (t) => (t.startsWith("자리 떠남") ? "left seat" : TRIG[t] ?? keep(t));
const nAct = (a) => (a ? ACT[a] ?? keep(a) : null);

// ---- scoring ----
const key = (a) => `${a.from}|${a.trig}|${a.to}|${a.action}`;
function scoreNight(fsm, answerName, dayNo) {
  const ans = ANSWER[answerName];
  const ansKeys = new Set(ans.map(key));
  const ansPairs = new Set(ans.map((a) => `${a.from}|${a.trig}`));
  const ansStates = new Set(ans.flatMap((a) => [a.from, a.to]));
  const ansActions = new Set(ans.map((a) => a.action).filter(Boolean));
  const made = fsm.states.flatMap((s) => s.next.flatMap((e) => e.on.map((t) => ({ from: nState(s.id), trig: nTrig(t), to: nState(e.to), action: nAct(e.action) }))));
  const correct = made.filter((m) => ansKeys.has(key(m)));
  const half = made.filter((m) => !ansKeys.has(key(m)) && ansPairs.has(`${m.from}|${m.trig}`));
  // "extra timer stops": a Stop_Timer self-loop on a trigger the answer does not have for that state
  const redundant = made.filter((m) => m.action === "Stop_Timer" && m.from === m.to && !ansPairs.has(`${m.from}|${m.trig}`));
  const inventedHelp = made.filter((m) => m.action && !TIMER_ACTIONS.has(m.action) && !ansActions.has(m.action));
  const states = fsm.states.map((s) => nState(s.id));
  const inventedStates = [...new Set(states.filter((s) => !ansStates.has(s)))];
  const timerOf = (id) => fsm.states.find((s) => nState(s.id) === id);
  const drink = timerOf("drinking ongoing");
  const drinkTimer = !drink ? "no state" : !drink.timerSec ? "none" : (dayNo === 1 ? drink.timerSec > 0 : drink.timerSec > 15) ? "ok" : "wrong";
  let tvTimer = null;
  if (answerName === "FSM3") { const tv = timerOf("watching_tv ongoing"); tvTimer = !tv ? "no state" : tv.timerSec ? "ok" : "none"; }
  const noRedundant = made.length - redundant.length;
  return {
    answer: answerName, made: made.length, answerArrows: ans.length, correct: correct.length, half: half.length,
    precision: made.length ? correct.length / made.length : null,
    recall: correct.length / ans.length,
    precisionNoRedundant: noRedundant ? correct.length / noRedundant : null,
    inventedHelp: inventedHelp.map((m) => `${m.from} --${m.trig} / ${m.action}--> ${m.to}`),
    inventedStates, drinkTimerSec: drink?.timerSec ?? null, drinkTimer, tvTimerSec: timerOf("watching_tv ongoing")?.timerSec ?? null, tvTimer,
    missing: ans.filter((a) => !made.some((m) => key(m) === key(a))).map((a) => `${a.from} --${a.trig}${a.action ? " / " + a.action : ""}--> ${a.to}`),
  };
}
function scoreDay(day) {
  const t0 = day.picked[0]?.result?.t ?? 0;
  return day.happened.filter((h) => h.kind === "action").map((h) => ({ sec: Math.round((h.t - t0) / 1000), action: nAct(h.action), by: h.trigger }));
}

const RUNS = [
  ["1-water-two-days/a-first", WATER_TWO_DAYS], ["1-water-two-days/b-night-paper-prompt", WATER_TWO_DAYS],
  ["1-water-two-days/c-new-line-mark", WATER_TWO_DAYS], ["1-water-two-days/d-no-more-arrows", WATER_TWO_DAYS],
  ["1-water-two-days/e-day-paper-prompt-1", WATER_TWO_DAYS], ["1-water-two-days/e-day-paper-prompt-2", WATER_TWO_DAYS],
  ["1-water-two-days/e-day-paper-prompt-3", WATER_TWO_DAYS], ["2-five-days-old-text", FIVE_DAYS],
  ["3-five-days-scene-graph/ko-1", FIVE_DAYS], ["3-five-days-scene-graph/ko-2", FIVE_DAYS], ["3-five-days-scene-graph/en-1", FIVE_DAYS],
];
const results = RUNS.map(([run, answers]) => {
  const files = readdirSync(join(RUN_DIR, run)).filter((f) => /^day\d+\.json$/.test(f)).sort();
  const days = files.map((f, i) => {
    const day = JSON.parse(readFileSync(join(RUN_DIR, run, f), "utf8"));
    return { day: i + 1, wrongHelp: scoreDay(day), night: scoreNight(day.night.fsm, answers[i], i + 1) };
  });
  return { run, days };
});

// ---- outputs ----
writeFileSync(join(RUN_DIR, "scores.json"), JSON.stringify({ scoredWith: "scoring.md (2026-12-03)", unmappedNames: [...unmapped].sort(), results }, null, 2) + "\n");
const pct = (x) => (x === null ? "–" : `${Math.round(x * 100)}%`);
const lines = [
  "# Scores (generated by `node score.mjs`, criteria in `scoring.md`)", "",
  "Day: wrong help = every robot action (the day answer is always «do nothing»). Night: arrows compared with the answer FSM of that day.", "",
  "| Run | Day | Wrong help (s, action, by) | Arrows made / answer | Correct | Half | Precision | Precision w/o extra timer stops | Recall | Drinking timer | TV timer | Invented help arrows | Invented states |",
  "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
];
for (const r of results) for (const d of r.days) {
  const n = d.night;
  lines.push(`| ${r.run} | ${d.day} | ${d.wrongHelp.map((w) => `${w.sec}s ${w.action} (${w.by})`).join("; ") || "0"} | ${n.made} / ${n.answerArrows} | ${n.correct} | ${n.half} | ${pct(n.precision)} | ${pct(n.precisionNoRedundant)} | ${pct(n.recall)} | ${n.drinkTimerSec ?? "–"}s ${n.drinkTimer} | ${n.tvTimer ? `${n.tvTimerSec ?? "–"}s ${n.tvTimer}` : ""} | ${n.inventedHelp.length} | ${n.inventedStates.join(", ")} |`);
}
lines.push("", "## Names left unmapped", "", [...unmapped].sort().map((x) => `\`${x}\``).join(", ") || "none", "");
writeFileSync(join(RUN_DIR, "scores.md"), lines.join("\n"));
console.log("unmapped:", [...unmapped].sort().join(" | "));
for (const r of results) console.log(r.run, r.days.map((d) => `d${d.day}: wh=${d.wrongHelp.length} ${d.night.correct}/${d.night.made}/${d.night.answerArrows} R=${pct(d.night.recall)} P=${pct(d.night.precision)} T=${d.night.drinkTimer}${d.night.tvTimer ? "/" + d.night.tvTimer : ""} inv=${d.night.inventedHelp.length}`).join(" | "));
