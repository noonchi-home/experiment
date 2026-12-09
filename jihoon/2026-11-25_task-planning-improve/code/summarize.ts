// 실험 B 요약: runs/eval.json → runs/summary.md. 목표 해석 채점은 여기서 다시 한다(guide는 틀만 본다: topic은 자유 글).
// 실행: node --experimental-strip-types code/summarize.ts
import { readFileSync, writeFileSync } from "node:fs";
import { sameGoal, type GoalSpec } from "./goals.ts";
import type { ErrorType, PlanError } from "./simulate.ts";

const data = JSON.parse(readFileSync(new URL("../data/tasks.json", import.meta.url), "utf8")) as { tasks: { id: string; goal: GoalSpec; home: string }[] };
const ev = JSON.parse(readFileSync(new URL(`../runs/${process.env.RUN ?? "eval"}.json`, import.meta.url), "utf8")) as { models: string[]; results: any[] };
const MODELS = ev.models;
const results = ev.results;
for (const r of results) { const t = data.tasks.find((x) => x.id === r.id)!; if (r.goal) r.goal.ok = sameGoal(r.goal.out, t.goal); r.home ??= t.home; }
// 요약표
type R = any;
type V = "table" | "bare";
const VNAME: Record<V, string> = { table: "PDDL 규칙 줌", bare: "동작 이름만(지금 눈치)" };
const pct = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}% (${a}/${b})` : "-");
const ok = (results as R[]).filter((r) => !r.error);
const lines: string[] = ["# 실험 B 결과", "", `모델: ${MODELS.join(", ")} · 요청 ${data.tasks.length}개(집 2곳, 계획 대상 ${data.tasks.filter((t) => t.goal.template !== "guide").length}개) · ${new Date().toISOString().slice(0, 10)}`, ""];
lines.push("## ① 목표 해석", "", "| 모델 | 정확도 |", "| --- | --- |");
for (const m of MODELS) { const rs = ok.filter((r) => r.model === m); lines.push(`| ${m} | ${pct(rs.filter((r) => r.goal.ok).length, rs.length)} |`); }
lines.push("", "## ②③ 계획 (정답 목표를 주고)", "", "raw = 첫 계획 그대로, repair = PDDL 규칙으로 자동 고침, feedback = 검사 이유를 돌려주고 다시 받음(최대 3차례). 검사 통과 = 목표 달성 + 모르는 전제는 확인(check)하고 감.", "");
lines.push("| 모델 | 프롬프트 | 목표 달성 raw → repair → feedback | 검사 통과 raw → repair → feedback | 평균 차례 |", "| --- | --- | --- | --- | --- |");
for (const m of MODELS) for (const v of ["bare", "table"] as V[]) {
  const ps = ok.filter((r) => r.model === m && r.plan).map((r) => r.plan![v]);
  const c = (k: "raw" | "repair" | "feedback", f: "goalOk" | "checkOk") => ps.filter((p) => p[k][f]).length;
  const tri = (f: "goalOk" | "checkOk") => `${pct(c("raw", f), ps.length)} → ${pct(c("repair", f), ps.length)} → ${pct(c("feedback", f), ps.length)}`;
  lines.push(`| ${m} | ${VNAME[v]} | ${tri("goalOk")} | ${tri("checkOk")} | ${(ps.reduce((a, p) => a + p.rounds, 0) / (ps.length || 1)).toFixed(2)} |`);
}
lines.push("", "## 첫 계획(raw)의 오류 종류 (EAI 분류: 계획마다 첫 실행 오류 하나, 목표 미달, 쓸데없는 단계)", "");
const TYPES: ErrorType[] = ["parse", "hallucination", "arg_count", "affordance", "missing_step", "wrong_order", "unknown_precondition", "goal_unmet", "additional_step"];
lines.push(`| 모델 | 프롬프트 | ${TYPES.join(" | ")} |`, `| --- | --- |${TYPES.map(() => " --- |").join("")}`);
for (const m of MODELS) for (const v of ["bare", "table"] as V[]) {
  const ps = ok.filter((r) => r.model === m && r.plan).map((r) => r.plan![v]);
  const n = (t: ErrorType) => ps.reduce((a, p) => a + p.raw.errors.filter((e) => e.type === t).length, 0);
  lines.push(`| ${m} | ${VNAME[v]} | ${TYPES.map(n).join(" | ")} |`);
}
lines.push("", "## 요청별", "", "| 요청 | 집 | 모델 | ① | 이름만 raw | 이름만 repair | 이름만 feedback | 표 raw | 표 repair | 표 feedback |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
const mark = (s: { goalOk: boolean; checkOk: boolean; errors: PlanError[] }) => (s.checkOk ? "통과" : s.goalOk ? "달성(확인 없음)" : (s.errors.find((e) => e.type !== "additional_step")?.type ?? "실패"));
for (const r of results as R[]) {
  if (r.error) { lines.push(`| ${r.say} | | ${r.model} | 오류 ${r.error.slice(0, 60)} | | | | | | |`); continue; }
  const p = r.plan;
  const cells = p ? (["bare", "table"] as V[]).flatMap((v) => [mark(p[v].raw), mark(p[v].repair), `${mark(p[v].feedback)}(${p[v].rounds})`]) : Array(6).fill("-");
  lines.push(`| ${r.say}${r.in_scenario ? " (시나리오 안)" : ""} | ${r.home ?? ""} | ${r.model.split("/")[1]} | ${r.goal.ok ? "O" : `X ${JSON.stringify(r.goal.out)}`} | ${cells.join(" | ")} |`);
}
writeFileSync(new URL(`../runs/${process.env.RUN ? process.env.RUN + "-summary" : "summary"}.md`, import.meta.url), lines.join("\n") + "\n");
console.log(lines.slice(0, 26).join("\n"));
