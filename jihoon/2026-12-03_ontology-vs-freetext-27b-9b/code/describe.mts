// ① 사진 설명: 사진마다(1.5초 간격) 최근 6장 창(앞 5장 + 지금)과 지금 사진의 감지 목록을 보내고 F/O/S 답을 받는다.
//   O: 서버 키워드 모드 지시문·스키마 그대로(noonchi src/observe/scene.ts KEYWORD_SCENE_PROMPT·KEYWORD_SCENE_JSON_SCHEMA).
//   S: code/slim.mts. F: PR #6 줄글 지시문 그대로(형식·길이 제한 없음).
//   온도는 주지 않는다(서버와 같음, 모델 기본 설정). 생각 끔.
//   한 단계의 (방식 × 회차 × 사진)을 한 줄에 세워 동시 --conc개로 보낸다. 방식·회차마다 파일 하나(있으면 멈춤: 덮어쓰기 금지).
//   쓰는 법: LLM_API_KEY=… npx tsx code/describe.mts --arms F27,O27,S27 --reps 1 [--conc 16] [--only 0,1,2] [--tag test]
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ARMS, DETS, NOONCHI, OUT, STEP_S, WINDOW, arg, chat, frames, list, meta, pool, type Arm, type Part } from "./common.mts";
import { SLIM_PROMPT, SLIM_SCHEMA } from "./slim.mts";

const scene = await import(join(NOONCHI, "src/observe/scene.ts"));
export const ONTO_PROMPT: string = scene.KEYWORD_SCENE_PROMPT;
export const ONTO_SCHEMA: Record<string, unknown> = scene.KEYWORD_SCENE_JSON_SCHEMA;
export const FREE_PROMPT = [
  "You see one or more photos from a handheld phone camera in a home, oldest first, a few seconds apart. The line before each photo gives its capture time relative to the latest photo (t-0s).",
  "Detections lists the objects found in the latest photo, with ids and pixel boxes [x, y, w, h].",
  "Describe freely in plain sentences what you see and what is happening, focusing on the latest photo.",
].join(" ");

const arms = list("--arms", "F27,F9,O27,O9,S27,S9") as Arm[];
for (const a of arms) if (!(a in ARMS)) throw new Error(`모르는 방식: ${a}`);
const reps = list("--reps", "1").map(Number);
const conc = Number(arg("--conc") ?? 16);
const tag = arg("--tag") ? `-${arg("--tag")}` : "";
const only = arg("--only")?.split(",").map(Number);
mkdirSync(OUT, { recursive: true });

const all = frames();
const pick = only ? all.filter((f) => only.includes(f.i)) : all;
const caption = (k: number, n: number) => `Photo ${k + 1} of ${n}, t-${Math.round((n - 1 - k) * STEP_S * 10) / 10}s${k === n - 1 ? " (latest)" : ""}`;
function content(prompt: string, i: number): Part[] {
  const win = all.slice(Math.max(0, i - WINDOW + 1), i + 1);
  const parts: Part[] = [{ type: "text", text: prompt }, { type: "text", text: `Detections: ${JSON.stringify(DETS[all[i]!.file] ?? [])}` }];
  win.forEach((f, k) => {
    parts.push({ type: "text", text: caption(k, win.length) });
    parts.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${f.jpeg.toString("base64")}`, detail: "high" } });
  });
  return parts;
}
const fileOf = (arm: Arm, rep: number) => join(OUT, `describe${tag}-${arm}-r${rep}.jsonl`);
for (const a of arms) for (const r of reps) if (existsSync(fileOf(a, r))) throw new Error(`${fileOf(a, r)}가 이미 있다. 덮어쓰지 않는다`);

const jobs = arms.flatMap((arm) => reps.flatMap((rep) => pick.map((f) => ({ arm, rep, f }))));
const t0 = Date.now();
let done = 0;
const rows = await pool(jobs, conc, async ({ arm, rep, f }) => {
  const cfg = ARMS[arm];
  const prompt = cfg.mode === "free" ? FREE_PROMPT : cfg.mode === "onto" ? ONTO_PROMPT : SLIM_PROMPT;
  const schema = cfg.mode === "onto" ? { name: "scene_observation", schema: ONTO_SCHEMA } : cfg.mode === "slim" ? { name: "slim_observation", schema: SLIM_SCHEMA } : undefined;
  const started = Date.now() - t0;
  let row: Record<string, unknown>;
  try {
    const r = await chat({ model: cfg.model, content: content(prompt, f.i), ...(schema ? { schema } : {}) });
    row = { arm, rep, i: f.i, t: f.t, model: r.model, started, ms: r.ms, usage: r.usage, finish: r.finish, text: r.text };
  } catch (e) {
    row = { arm, rep, i: f.i, t: f.t, model: cfg.model, started, error: (e as Error).message };
  }
  if (++done % 20 === 0 || done === jobs.length) console.log(`  ${done}/${jobs.length} (${Math.round((Date.now() - t0) / 1000)}s)`);
  return row;
});
const wallMs = Date.now() - t0;
for (const arm of arms) for (const rep of reps) {
  const mine = rows.filter((r) => r.arm === arm && r.rep === rep).sort((a, b) => (a.i as number) - (b.i as number));
  writeFileSync(fileOf(arm, rep), mine.map((r) => JSON.stringify(r)).join("\n") + "\n");
  const ok = mine.filter((r) => !("error" in r));
  console.log(`[${arm} r${rep}] ${ok.length}/${mine.length} 성공 · ${fileOf(arm, rep)}`);
}
meta({ step: `describe${tag}`, arms, reps, n: jobs.length, conc, wallMs, errors: rows.filter((r) => "error" in r).length });
console.log(`끝: ${jobs.length}번, ${Math.round(wallMs / 1000)}초, 동시 ${conc}`);
