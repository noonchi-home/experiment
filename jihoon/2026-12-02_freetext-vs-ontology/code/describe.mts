// ① 사진 설명: 사진마다(1.5초 간격) 최근 6장 창을 보내고 줄글(free) 또는 온톨로지(onto) 답을 받는다.
// 온톨로지: 서버 키워드 모드 지시문·스키마 그대로(noonchi src/observe/scene.ts KEYWORD_SCENE_PROMPT·KEYWORD_SCENE_JSON_SCHEMA, VlmClient.json과 같은 메시지 모양).
// 감지 목록: 서버와 같은 YOLO26 감지(code/detect.mts → data/detections.json)를 가장 새 사진 기준으로 두 형식 모두에 똑같이 준다(형식만 다르게).
// 줄글: 같은 앞 문장(사진 순서·시각, 감지 목록 설명) + 자유롭게 설명하라는 한 문장. 형식·길이 제한 없음.
//   쓰는 법: node --env-file=<.env> --import tsx code/describe.mts --arms A,B,C,D --rep 1 [--only 0,1,2]
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ARMS, NOONCHI, ROOT, STEP_S, WINDOW, chat, frames, pool, type Arm, type Part } from "./common.mts";

const scene = await import(join(NOONCHI, "src/observe/scene.ts"));
const RELAX: [string, string][] = [
  ["Report a contact or gaze only when the latest photo clearly shows it; leave it out when unsure.", "Report every contact or gaze you can see in the latest photo, even a brief one."],
  ["Leave it out when unsure. Use not_visible when the object is hidden.", "Always report the posture relation when a person is visible and one of the listed words fits. Use not_visible when the object is hidden."],
];
const relax = (p: string) => RELAX.reduce((s, [a, b]) => { if (s.split(a).length !== 2) throw new Error(`지시문에서 못 찾음: ${a.slice(0, 40)}`); return s.replace(a, b); }, p);
export const ONTO_PROMPT_BASE: string = scene.KEYWORD_SCENE_PROMPT;
export const ONTO_PROMPT: string = process.argv.includes("v2") ? relax(ONTO_PROMPT_BASE) : ONTO_PROMPT_BASE;
export const ONTO_SCHEMA: Record<string, unknown> = scene.KEYWORD_SCENE_JSON_SCHEMA;
export const FREE_PROMPT = [
  "You see one or more photos from a handheld phone camera in a home, oldest first, a few seconds apart. The line before each photo gives its capture time relative to the latest photo (t-0s).",
  "Detections lists the objects found in the latest photo, with ids and pixel boxes [x, y, w, h].",
  "Describe freely in plain sentences what you see and what is happening, focusing on the latest photo.",
].join(" ");

const arg = (k: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : undefined; };
const arms = (arg("--arms") ?? "A,B,C,D").split(",") as Arm[];
/** 이름표(예: v2): 파일 이름에 붙여 앞 결과를 덮어쓰지 않는다. v2 = 온톨로지 지시문에서 「확실하지 않으면 빼라」를 「보이는 건 다 적어라」로 완화(2026-12-02). */
const tag = arg("--tag") ? `-${arg("--tag")}` : "";
const rep = Number(arg("--rep") ?? 1);
const only = arg("--only")?.split(",").map(Number);
const out = arg("--out") ?? join(ROOT, "runs");
mkdirSync(out, { recursive: true });

const all = frames();
const pick = only ? all.filter((f) => only.includes(f.i)) : all;
const caption = (k: number, n: number) => `Photo ${k + 1} of ${n}, t-${Math.round((n - 1 - k) * STEP_S * 10) / 10}s${k === n - 1 ? " (latest)" : ""}`;

const DETS = JSON.parse(readFileSync(join(ROOT, "data", "detections.json"), "utf8")) as Record<string, unknown[]>;
function content(prompt: string, i: number): Part[] {
  const win = all.slice(Math.max(0, i - WINDOW + 1), i + 1);
  const parts: Part[] = [{ type: "text", text: prompt }, { type: "text", text: `Detections: ${JSON.stringify(DETS[all[i]!.file] ?? [])}` }];
  win.forEach((f, k) => {
    parts.push({ type: "text", text: caption(k, win.length) });
    parts.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${f.jpeg.toString("base64")}`, detail: "high" } });
  });
  return parts;
}

for (const arm of arms) {
  const cfg = ARMS[arm];
  const file = join(out, `describe-${arm}${tag}-r${rep}.jsonl`);
  if (existsSync(file) && !only) throw new Error(`${file}가 이미 있다. 실행마다 따로 쓴다`);
  let cost = 0;
  const rows = await pool(pick, 4, async (f) => {
    const onto = cfg.mode === "onto";
    try {
      const r = await chat({ model: cfg.model, content: content(onto ? ONTO_PROMPT : FREE_PROMPT, f.i), ...(onto ? { schema: { name: "scene_observation", schema: ONTO_SCHEMA } } : {}) });
      cost += r.usage.cost ?? 0;
      return { arm, rep, i: f.i, t: f.t, model: r.model, ms: r.ms, usage: r.usage, text: r.text };
    } catch (e) {
      return { arm, rep, i: f.i, t: f.t, model: cfg.model, error: (e as Error).message };
    }
  });
  for (const row of rows.sort((a, b) => a.i - b.i)) appendFileSync(file, JSON.stringify(row) + "\n");
  const ok = rows.filter((x) => !("error" in x));
  console.log(`[${arm}] ${cfg.model} ${cfg.mode} r${rep}: ${ok.length}/${rows.length} 성공 · $${cost.toFixed(4)} · ${file}`);
}
