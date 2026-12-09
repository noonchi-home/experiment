// ① 채점: 사진마다 답을 같은 칸(person, posture, cup_place, holding_bottle, pouring, drinking)으로 옮기고 정답(data/answer_key.json)과 견준다.
//   온톨로지 답: 코드가 옮긴다(id → 종류는 감지 목록 d… 과 답의 objects v…). 자세 낱말(sitting_on.* 등)은 id와 상관없이 사람 것으로 본다(관대한 읽기).
//     서버 parseScene은 감지 목록·objects에 없는 id의 관찰을 버린다 → 그렇게 버려질 관찰 수를 「서버가 버릴 관찰」로 따로 센다.
//   줄글 답: 고정 채점 모델(qwen3.7-flash, 온도 0)이 같은 칸으로 옮긴다. 공정성 확인으로 온톨로지 답도 같은 채점 모델에 한 번 더 넣어 코드 결과와 맞춰 본다.
//   예·아니오 칸은 답에 그렇다고 쓰여 있을 때만 yes, 아니면 no(두 형식 같음). posture·cup_place는 답에 없으면 unknown(틀림으로 셈).
//   쓰는 법: node --env-file=<.env> --import tsx code/grade.mts   → runs/graded.json
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ARMS, MODELS, ROOT, chat, frames, pool, type Arm } from "./common.mts";

type Slots = { person: string; posture: string; cup_place: string; holding_bottle: string; pouring: string; drinking: string };
export const SLOTS = ["person", "posture", "cup_place", "holding_bottle", "pouring", "drinking"] as const;
const KEY = JSON.parse(readFileSync(join(ROOT, "data", "answer_key.json"), "utf8")) as { frames: (Slots & { t: number })[] };
const DETS = JSON.parse(readFileSync(join(ROOT, "data", "detections.json"), "utf8")) as Record<string, { id: string; class: string }[]>;
const files = frames().map((f) => f.file);

const GRADER = [
  "You read one description written by a photo AI about photos from a phone camera in a home. Fill the fields below using only what the description states about the LATEST photo (the current moment). Do not guess.",
  'Answer with one JSON object: {"person": "present|absent|unknown", "posture": "sitting|standing|lying|unknown", "cup_place": "in_hand|on_table|in_sink|on_counter|not_visible|unknown", "holding_bottle": "yes|no", "pouring": "yes|no", "drinking": "yes|no"}',
  "person: whether a person is visible now. posture: the person's posture now. cup_place: where the cup or mug is now (in_hand = held in a hand; on_table = on the table; in_sink = in the sink).",
  "holding_bottle: yes only if the description says the person holds a bottle now. pouring: yes only if the person is pouring into the cup now. drinking: yes only if the person is drinking from the cup or has it at the mouth now. Otherwise no.",
].join("\n");

/** 온톨로지 답 → 칸(코드). */
function ontoSlots(text: string, file: string): { slots: Slots | null; dropped: number; invalid: boolean } {
  let j: any;
  try { j = JSON.parse(text); } catch { return { slots: null, dropped: 0, invalid: true }; }
  const kind = new Map<string, string>([...(DETS[file] ?? []).map((d) => [d.id, d.class] as const), ...((j.objects ?? []) as any[]).map((o) => [o.id, o.cls] as const)]);
  const obs = (j.observations ?? []) as { object_id: string; state: string }[];
  const posture = obs.find((o) => /^(sitting_on|standing_at|lying_on)\./.test(o.state))?.state;
  const dropped = obs.filter((o) => !kind.has(o.object_id)).length;
  const on = (cls: string) => obs.filter((o) => kind.get(o.object_id) === cls).map((o) => o.state);
  const cup = on("cup");
  const place = cup.includes("in_hand") ? "in_hand" : cup.includes("in_sink") ? "in_sink" : cup.includes("on_table") ? "on_table" : cup.includes("on_counter") ? "on_counter" : cup.includes("not_visible") ? "not_visible" : "unknown";
  return {
    invalid: false, dropped,
    slots: {
      person: (j.household?.people ?? []).length > 0 || !!posture ? "present" : "absent",
      posture: ({ sitting_on: "sitting", standing_at: "standing", lying_on: "lying" } as Record<string, string>)[posture?.split(".")[0] ?? ""] ?? "unknown",
      cup_place: place,
      holding_bottle: on("bottle").includes("in_hand") ? "yes" : "no",
      pouring: obs.some((o) => o.state === "pouring_into") ? "yes" : "no",
      drinking: cup.includes("drinking_from") || cup.includes("mouth_on") ? "yes" : "no",
    },
  };
}

async function graderSlots(text: string): Promise<{ slots: Slots | null; cost: number }> {
  const r = await chat({ model: MODELS.grader, system: GRADER, content: text, json: true, temperature: 0 });
  try {
    const j = JSON.parse(r.text.match(/\{[\s\S]*\}/)?.[0] ?? "");
    return { slots: Object.fromEntries(SLOTS.map((k) => [k, String(j[k] ?? "unknown")])) as Slots, cost: r.usage.cost ?? 0 };
  } catch { return { slots: null, cost: r.usage.cost ?? 0 }; }
}

const tagIdx = process.argv.indexOf("--tag");
const tag = tagIdx >= 0 ? `-${process.argv[tagIdx + 1]}` : "";
const rows: any[] = [];
let cost = 0;
for (const arm of Object.keys(ARMS) as Arm[]) {
  for (const rep of [1, 2]) {
    const file = join(ROOT, "runs", `describe-${arm}${tag}-r${rep}.jsonl`);
    if (!existsSync(file)) continue;
    const lines = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const done = await pool(lines, 6, async (r) => {
      if (r.error) return { arm, rep, i: r.i, t: r.t, error: r.error };
      const g = await graderSlots(r.text);
      cost += g.cost;
      const o = ARMS[arm].mode === "onto" ? ontoSlots(r.text, files[r.i]!) : null;
      return { arm, rep, i: r.i, t: r.t, usage: r.usage, ms: r.ms, slots: o ? o.slots : g.slots, graderSlots: g.slots, dropped: o?.dropped ?? 0, invalid: o?.invalid ?? false };
    });
    rows.push(...done);
    console.log(`채점 ${arm} r${rep}: ${done.length}장`);
  }
}
writeFileSync(join(ROOT, "runs", `graded${tag}.json`), JSON.stringify({ key: KEY.frames, rows, graderCost: cost }, null, 1));
console.log(`채점 모델 비용 $${cost.toFixed(4)} → runs/graded.json`);
