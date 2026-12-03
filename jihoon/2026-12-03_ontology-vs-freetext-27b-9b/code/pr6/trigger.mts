// ② 트리거 뽑기: ①의 사진 설명(1회차)을 판단 글로 이어 붙여, 같은 낮 LLM(qwen3.5-27b, 온도 0, 생각 끔)과 같은 지시문(noonchi PR #7 src/brain/userfsm/pick.ts
// TriggerPicker, 한국어판)에 넣고 정답 FSM 3(data/fsm3.json)으로 상태를 옮긴다(UserFsmRunner). World State·서버는 쓰지 않는다(단순판).
//   온톨로지 판단 글: 사진마다 답을 서버 판단 글 줄 모양({person}{방}, {물건}{상태}{방}, {person}{관계}{대상})으로 옮기고, KeywordGraph처럼
//     앞 사진과 견줘 「HH:MM:SS start|end <줄>」(최근 10초)과 「[ongoing] <줄> since HH:MM:SS (Ns)」를 쓴다. 방은 모두 unknown(트윈 없음), 확정(2장) 없음.
//     물건 이름은 그 답의 종류 순서대로 cup_1, bottle_1…(World State의 id 잇기가 없다).
//   줄글 판단 글: 최근 10초 사진의 설명을 「HH:MM:SS <설명 한 줄>」로.
//   지시문 차이(줄글 쪽만): 환경 문장·[관찰] 줄 모양 설명·할 일 1의 관찰 읽는 법·할 일 2의 괄호 설명을 줄글용 문장으로 바꾸고, 트리거 기준 글(괄호)을 뺀다.
//   쓰는 법: node --env-file=<.env> --import tsx code/trigger.mts [--arms A,B,C,D]
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ARMS, MODELS, NOONCHI, ROOT, STEP_S, chat, frames, pool, type Arm } from "./common.mts";

const { TriggerPicker } = await import(join(NOONCHI, "src/brain/userfsm/pick.ts"));
const { UserFsmRunner } = await import(join(NOONCHI, "src/brain/userfsm/run.ts"));
const lists = await import(join(NOONCHI, "src/brain/keyword/lists.ts"));
const FSM = JSON.parse(readFileSync(join(ROOT, "data", "fsm3.json"), "utf8"));
const DETS = JSON.parse(readFileSync(join(ROOT, "data", "detections.json"), "utf8")) as Record<string, { id: string; class: string }[]>;
const files = frames().map((f) => f.file);

const arg = (k: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : undefined; };
const arms = (arg("--arms") ?? "A,C,D,B").split(",") as Arm[];
const BASE = Date.UTC(2026, 11, 2, 3, 0, 0); // 한국 12:00:00(offsetMinutes 540)
const ms = (t: number) => BASE + Math.round(t * 1000);
const clock = (t: number) => { const d = new Date(ms(t) + 540 * 60_000); return d.toISOString().slice(11, 19); };
const WINDOW_S = 10;

/** 온톨로지 답 한 장 → 판단 글 줄 집합. */
function ontoLines(text: string, file: string): Set<string> {
  const out = new Set<string>();
  let j: any;
  try { j = JSON.parse(text); } catch { return out; }
  const kind = new Map<string, string>([...(DETS[file] ?? []).map((d) => [d.id, d.class] as const), ...((j.objects ?? []) as any[]).map((o) => [o.id, o.cls] as const)]);
  const obs = (j.observations ?? []) as { object_id: string; state: string }[];
  const posture = obs.find((o) => /^(sitting_on|standing_at|lying_on)\./.test(o.state))?.state;
  const person = (j.household?.people ?? []).length > 0 || !!posture;
  out.add(person ? "{person}{unknown}" : "{person}{not_visible}{unknown}");
  if (posture) { const [r, t] = posture.split("."); out.add(`{person}{${r}}{${t}}`); }
  // 물건 이름: 종류마다 나온 순서대로
  const names = new Map<string, string>();
  const count = new Map<string, number>();
  const nameOf = (id: string) => {
    if (!names.has(id)) { const c = kind.get(id)!; const n = (count.get(c) ?? 0) + 1; count.set(c, n); names.set(id, `${c}_${n}`); }
    return names.get(id)!;
  };
  const byId = new Map<string, string[]>();
  for (const o of obs) if (kind.has(o.object_id) && kind.get(o.object_id) !== "person") byId.set(o.object_id, [...(byId.get(o.object_id) ?? []), o.state]);
  const VESSEL = new Set(["cup", "bottle", "beer_can", "bowl", "pot"]);
  const STATE = ["has_contents", "empty", "contents_unknown", "open", "closed", "screen_on", "screen_off", "in_use", "not_in_use", "water_running"];
  const REL = ["drinking_from", "mouth_on", "pouring_into", "rinsing", "wiping", "stirring", "cutting", "touching", "pressing", "reaching_into", "looking_at"];
  for (const [id, states] of byId) {
    const n = nameOf(id);
    const st = states.filter((s) => STATE.includes(s));
    const shown = st.length ? st : VESSEL.has(kind.get(id)!) ? ["contents_unknown"] : ["visible"];
    for (const s of shown) out.add(`{${n}}{${s}}{unknown}`);
    if (states.includes("in_hand")) out.add(`{person}{holding}{${n}}`);
    for (const r of states.filter((s) => REL.includes(s))) out.add(`{person}{${r}}{${n}}`);
  }
  return out;
}

/** 온톨로지 판단 글(KeywordGraph와 같은 모양). */
function ontoTexts(rows: { t: number; text: string }[]): string[] {
  const sets = rows.map((r, i) => ontoLines(r.text, files[i]!));
  const since = new Map<string, number>();
  const events: { t: number; text: string }[] = [];
  return sets.map((now, i) => {
    const t = rows[i]!.t;
    const prev = i > 0 ? sets[i - 1]! : new Set<string>();
    for (const l of now) if (!prev.has(l)) { events.push({ t, text: `start ${l}` }); since.set(l, t); }
    for (const l of prev) if (!now.has(l)) events.push({ t, text: `end ${l}` });
    const recent = events.filter((e) => e.t >= t - WINDOW_S).map((e) => `${clock(e.t)} ${e.text}`);
    const ongoing = [...now].sort((a, b) => since.get(a)! - since.get(b)!).map((l) => `[ongoing] ${l} since ${clock(since.get(l)!)} (${Math.round(t - since.get(l)!)}s)`);
    return [...recent, ...ongoing].join("\n");
  });
}

/** 줄글 판단 글: 최근 10초 설명. */
const freeTexts = (rows: { t: number; text: string }[]) => rows.map((r) => rows.filter((x) => x.t <= r.t && x.t >= r.t - WINDOW_S).map((x) => `${clock(x.t)} ${x.text.replace(/\s+/g, " ").trim()}`).join("\n"));

/** 줄글 쪽 지시문 바꾸기: 바꿀 곳마다 정확히 한 번 맞아야 한다. */
function freeSystem(s: string): string {
  const lines = s.split("\n");
  const swap = (starts: string, to: string[]) => {
    const i = lines.findIndex((l) => l.startsWith(starts));
    if (i < 0) throw new Error(`지시문에서 못 찾음: ${starts}`);
    return i;
  };
  // [관찰] 블록: 「- [관찰]:」부터 「# 할 일 1」 앞의 빈 줄까지
  const a = swap("- [관찰]:", []);
  const b = lines.findIndex((l, k) => k > a && l.startsWith("# 할 일 1"));
  lines.splice(a, b - 1 - a, "- [관찰]: 최근 약 10초 동안 사진 AI가 쓴 설명 글. 한 줄이 한 시점의 설명이다(그 시점까지의 최근 사진 몇 장을 보고 가장 새 사진 중심으로 영어 문장으로 씀).",
    "  · «HH:MM:SS <설명>»: 그 시각 사진에 대한 설명.",
    "  · «(새로)»가 앞에 붙은 줄: 직전 판단 뒤에 새로 들어온 줄. 로봇 코드가 붙인다.");
  const env = swap("- 한 사람이 사는 집이다.", []);
  lines[env] = "- 한 사람이 사는 집이다. 로봇 카메라가 본 것을 사진 AI가 사진마다 자유로운 영어 문장으로 설명해 준다. 너는 사진을 보지 않고 이 글만 본다.";
  const read = swap("- 관찰 전체를 본다", []);
  lines[read] = "- 관찰 전체를 본다(«(새로)»와 상관없이). 설명 글과 그 변화를 보고 지금 무슨 활동을 하는지 판단한다.";
  const t2 = swap("- 트리거 목록에서 하나, 또는", []);
  lines[t2] = lines[t2]!.replace(/ 괄호는 .*$/, " 설명 글의 변화를 보고 그 일이 일어났는지 판단한다.");
  return lines.join("\n");
}

for (const arm of arms) {
  const free = ARMS[arm].mode === "free";
  const out = join(ROOT, "runs", `trigger-${arm}.jsonl`);
  if (existsSync(out)) throw new Error(`${out}가 이미 있다`);
  const desc = readFileSync(join(ROOT, "runs", `describe-${arm}-r1.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l)).sort((x, y) => x.i - y.i)
    .map((r) => ({ t: r.t as number, text: (r.text ?? "") as string }));
  const texts = free ? freeTexts(desc) : ontoTexts(desc);
  const calls: { usage: unknown; ms: number }[] = [];
  const llm = {
    async complete(messages: { role: string; content: string | { type: string; text: string }[] }[]): Promise<string> {
      const sys = String(messages[0]!.content);
      const user = (messages[1]!.content as { text: string }[]).map((p) => p.text).join("\n");
      const r = await chat({ model: MODELS.big, system: free ? freeSystem(sys) : sys, content: user, temperature: 0 });
      calls.push({ usage: r.usage, ms: r.ms });
      return r.text;
    },
  };
  const triggers = [...Object.entries(lists.CAMERA_TRIGGERS), ...Object.entries(lists.SPEECH_TRIGGERS)].map(([name, rule]) => ({ name, rule: free ? "" : rule }));
  const picker = new TriggerPicker(llm, { states: [...lists.STATES], triggers }, { lang: "ko", timeoutMs: 120_000 });
  const runner = new UserFsmRunner(FSM);
  let cost = 0;
  for (const [i, text] of texts.entries()) {
    const t = desc[i]!.t;
    const n = calls.length;
    const p = await picker.pick(text, ms(t), runner.state, FSM);
    const happened = runner.camera(p.result);
    const call = calls[n];
    cost += (call?.usage as any)?.cost ?? 0;
    appendFileSync(out, JSON.stringify({ arm, t, state: runner.state, said: p.result.state ?? null, trigger: p.result.trigger, rejected: p.rejected, raw: p.raw, happened, usage: call?.usage, ms: call?.ms, text }) + "\n");
  }
  console.log(`[${arm}] 트리거 ${texts.length}번 · $${cost.toFixed(4)} · ${out}`);
}
void pool; void STEP_S;
