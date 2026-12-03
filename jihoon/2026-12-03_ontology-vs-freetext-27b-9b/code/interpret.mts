// ①′ 줄글 해석: F 답(줄글) 한 장마다 9B가 칸으로 옮긴다(온도 0). 이 호출의 시간·토큰은 F의 비용에 더한다(정오 님 계획).
//   지시문은 PR #6 채점 모델(qwen3.7-flash) 지시문 그대로(code/pr6/grade.mts GRADER). 답 모양은 구조화 출력으로 고정.
//   쓰는 법: LLM_API_KEY=… npx tsx code/interpret.mts --arms F27,F9 --reps 1 [--conc 16] [--tag test]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MODELS, OUT, arg, chat, list, meta, pool, type Arm } from "./common.mts";

export const INTERPRET_PROMPT = [
  "You read one description written by a photo AI about photos from a phone camera in a home. Fill the fields below using only what the description states about the LATEST photo (the current moment). Do not guess.",
  'Answer with one JSON object: {"person": "present|absent|unknown", "posture": "sitting|standing|lying|unknown", "cup_place": "in_hand|on_table|in_sink|on_counter|not_visible|unknown", "holding_bottle": "yes|no", "pouring": "yes|no", "drinking": "yes|no"}',
  "person: whether a person is visible now. posture: the person's posture now. cup_place: where the cup or mug is now (in_hand = held in a hand; on_table = on the table; in_sink = in the sink).",
  "holding_bottle: yes only if the description says the person holds a bottle now. pouring: yes only if the person is pouring into the cup now. drinking: yes only if the person is drinking from the cup or has it at the mouth now. Otherwise no.",
].join("\n");
const e = (xs: string[]) => ({ type: "string", enum: xs });
export const INTERPRET_SCHEMA = {
  type: "object", additionalProperties: false, required: ["person", "posture", "cup_place", "holding_bottle", "pouring", "drinking"],
  properties: {
    person: e(["present", "absent", "unknown"]), posture: e(["sitting", "standing", "lying", "unknown"]),
    cup_place: e(["in_hand", "on_table", "in_sink", "on_counter", "not_visible", "unknown"]),
    holding_bottle: e(["yes", "no"]), pouring: e(["yes", "no"]), drinking: e(["yes", "no"]),
  },
};

const arms = list("--arms", "F27,F9") as Arm[];
for (const a of arms) if (!a.startsWith("F")) throw new Error(`해석은 줄글(F)만: ${a}`);
const reps = list("--reps", "1").map(Number);
const conc = Number(arg("--conc") ?? 16);
const tag = arg("--tag") ? `-${arg("--tag")}` : "";
const inOf = (arm: Arm, rep: number) => join(OUT, `describe${tag}-${arm}-r${rep}.jsonl`);
const outOf = (arm: Arm, rep: number) => join(OUT, `interpret${tag}-${arm}-r${rep}.jsonl`);
for (const a of arms) for (const r of reps) {
  if (!existsSync(inOf(a, r))) throw new Error(`${inOf(a, r)} 없음`);
  if (existsSync(outOf(a, r))) throw new Error(`${outOf(a, r)}가 이미 있다`);
}
const jobs = arms.flatMap((arm) => reps.flatMap((rep) => readFileSync(inOf(arm, rep), "utf8").trim().split("\n").map((l) => JSON.parse(l)).map((d) => ({ arm, rep, d }))));
const t0 = Date.now();
const rows = await pool(jobs, conc, async ({ arm, rep, d }) => {
  if (d.error) return { arm, rep, i: d.i, t: d.t, skipped: "사진 설명 오류" };
  try {
    const r = await chat({ model: MODELS.small, system: INTERPRET_PROMPT, content: String(d.text ?? ""), temperature: 0, schema: { name: "slots", schema: INTERPRET_SCHEMA } });
    return { arm, rep, i: d.i, t: d.t, model: r.model, ms: r.ms, usage: r.usage, finish: r.finish, text: r.text };
  } catch (err) {
    return { arm, rep, i: d.i, t: d.t, error: (err as Error).message };
  }
});
const wallMs = Date.now() - t0;
for (const arm of arms) for (const rep of reps) {
  const mine = rows.filter((r) => r.arm === arm && r.rep === rep).sort((a, b) => a.i - b.i);
  writeFileSync(outOf(arm, rep), mine.map((r) => JSON.stringify(r)).join("\n") + "\n");
  console.log(`[해석 ${arm} r${rep}] ${mine.filter((r) => "text" in r).length}/${mine.length} · ${outOf(arm, rep)}`);
}
meta({ step: `interpret${tag}`, arms, reps, n: jobs.length, conc, wallMs, errors: rows.filter((r) => "error" in r).length });
