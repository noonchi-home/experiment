// ②′ 트리거 뽑기(사진별 답만): 판단 LLM이 사진에서 나온 답과 FSM만 본다. World State를 전제한 start·end 줄(생김·사라짐)을 만들지 않는다.
//   두 형식 모두 최근 10초 사진마다 한 줄: 「HH:MM:SS <그 사진의 답>」. 줄글은 설명 문장, 온톨로지는 그 사진의 장면그래프 3칸 낱말을 이어 쓴 것.
//   지시문은 네 방법이 같다(pick.ts 한국어판에서 [관찰] 설명만 바꿈, 트리거 기준 글은 둘 다 뺌). 차이는 「한 줄에 무엇이 적혀 있나」 설명 한 군데.
//   쓰는 법: node --env-file=<.env> --import tsx code/trigger2.mts [--arms A,B,C,D]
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
/** 이름표(v2): 읽는 ①파일·쓰는 ②파일 이름에 붙이고, 에이전트가 쓴 트리거 이름이 목록과 조금 다르면(예: pouring into cup → poured into cup) 목록 이름으로 맞춘다. */
const tag = arg("--tag") ? `-${arg("--tag")}` : "";
const lev = (a: string, b: string) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0]![j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length]![b.length]!; };
function fixName(raw: string, valid: string[], note: { from: string; to: string }[]): string {
  const m = raw.match(/\{[\s\S]*\}/)?.[0];
  if (!m) return raw;
  let j: any; try { j = JSON.parse(m); } catch { return raw; }
  const t = typeof j.trigger === "string" ? j.trigger : null;
  if (!t || valid.includes(t)) return raw;
  const best = valid.map((v) => [v, lev(t.toLowerCase(), v.toLowerCase())] as const).sort((x, y) => x[1] - y[1]);
  if (best[0]![1] <= 3 && (best[1] === undefined || best[1][1] > best[0]![1])) { note.push({ from: t, to: best[0]![0] }); j.trigger = best[0]![0]; return JSON.stringify(j); }
  return raw;
}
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

/** 사진 한 장의 장면그래프(그 사진 답 그대로: 기본값 contents_unknown·방 없음). */
function photoGraph(text: string, file: string): string {
  let j: any;
  try { j = JSON.parse(text); } catch { return "(답 형식 오류)"; }
  const kind = new Map<string, string>([...(DETS[file] ?? []).map((d) => [d.id, d.class] as const), ...((j.objects ?? []) as any[]).map((o) => [o.id, o.cls] as const)]);
  const obs = (j.observations ?? []) as { object_id: string; state: string }[];
  const posture = obs.find((o) => /^(sitting_on|standing_at|lying_on)\./.test(o.state))?.state;
  const out: string[] = [(j.household?.people ?? []).length > 0 || posture ? "{person}{visible}" : "{person}{not_visible}"];
  if (posture) { const [r, t] = posture.split("."); out.push(`{person}{${r}}{${t}}`); }
  const names = new Map<string, string>(); const count = new Map<string, number>();
  const nameOf = (id: string) => { if (!names.has(id)) { const c = kind.get(id)!; const n = (count.get(c) ?? 0) + 1; count.set(c, n); names.set(id, `${c}_${n}`); } return names.get(id)!; };
  const REL = ["drinking_from", "mouth_on", "pouring_into", "rinsing", "wiping", "stirring", "cutting", "touching", "pressing", "reaching_into", "looking_at"];
  const STATE = ["has_contents", "empty", "open", "closed", "screen_on", "screen_off", "in_use", "not_in_use", "water_running"];
  for (const o of obs) {
    const c = kind.get(o.object_id);
    if (!c || c === "person") continue;
    const n = nameOf(o.object_id);
    if (o.state === "in_hand") out.push(`{person}{holding}{${n}}`);
    else if (REL.includes(o.state)) out.push(`{person}{${o.state}}{${n}}`);
    else if (STATE.includes(o.state)) out.push(`{${n}}{${o.state}}`);
    else if (o.state.startsWith("on_") || o.state.startsWith("in_")) out.push(`{${n}}{${o.state}}`);
  }
  return [...new Set(out)].join(" ");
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

/** 지시문 바꾸기(네 방법 같음, 한 줄 설명만 형식에 따라): 바꿀 곳마다 정확히 한 번 맞아야 한다. */
function freeSystem(s: string): string { return patchSystem(s, true); }
function patchSystem(s: string, free: boolean): string {
  const lines = s.split("\n");
  const swap = (starts: string, to: string[]) => {
    const i = lines.findIndex((l) => l.startsWith(starts));
    if (i < 0) throw new Error(`지시문에서 못 찾음: ${starts}`);
    return i;
  };
  // [관찰] 블록: 「- [관찰]:」부터 「# 할 일 1」 앞의 빈 줄까지
  const a = swap("- [관찰]:", []);
  const b = lines.findIndex((l, k) => k > a && l.startsWith("# 할 일 1"));
  lines.splice(a, b - 1 - a, "- [관찰]: 최근 약 10초 동안 사진 AI가 사진마다 쓴 답. 한 줄이 한 시점의 답이다(그 시점까지의 최근 사진 몇 장을 보고 가장 새 사진 중심으로 씀). 사진 한 장의 답이라 틀리거나 빠진 것이 있을 수 있다.",
    ...(free ? ["  · «HH:MM:SS <설명>»: 그 시각 사진을 영어 문장으로 설명한 것."]
      : ["  · «HH:MM:SS <장면그래프>»: 그 시각 사진의 장면그래프. 칸 3개 {주어}{관계}{대상} 또는 칸 2개 {물건}{상태}. 사람은 {person}, 물건은 종류_번호(cup_1, bottle_1, 번호는 그 줄 안에서만 맞음).",
        "    사람: {person}{visible}·{person}{not_visible}. 자세: sitting_on, lying_on, standing_at. 물건과: holding, drinking_from, mouth_on(마시는 것 말고 입에 댐), pouring_into, rinsing, wiping, stirring, cutting, touching, pressing, reaching_into, looking_at.",
        "    물건 상태: has_contents, empty, open, closed, screen_on, screen_off, in_use, not_in_use, water_running, 놓인 곳(on_table, in_sink, in_fridge, on_counter …)."]),
    "  · «(새로)»가 앞에 붙은 줄: 직전 판단 뒤에 새로 들어온 줄. 로봇 코드가 붙인다.");
  const env = swap("- 한 사람이 사는 집이다.", []);
  lines[env] = free ? "- 한 사람이 사는 집이다. 로봇 카메라가 본 것을 사진 AI가 사진마다 자유로운 영어 문장으로 설명해 준다. 너는 사진을 보지 않고 이 글만 본다."
    : "- 한 사람이 사는 집이다. 로봇 카메라가 본 것을 사진 AI가 사진마다 정해진 낱말의 장면그래프로 적어 준다. 너는 사진을 보지 않고 이 글만 본다. 낱말은 영어 그대로다.";
  const read = swap("- 관찰 전체를 본다", []);
  lines[read] = "- 관찰 전체를 본다(«(새로)»와 상관없이). 시점마다의 답과 그 변화를 보고 지금 무슨 활동을 하는지 판단한다. 한 줄에만 나온 것은 믿지 말고 이어지는 흐름으로 판단한다.";
  const t2 = swap("- 트리거 목록에서 하나, 또는", []);
  lines[t2] = lines[t2]!.replace(/ 괄호는 .*$/, " 관찰의 시점별 답이 어떻게 바뀌는지 보고 그 일이 일어났는지 판단한다.");
  return lines.join("\n");
}

for (const arm of arms) {
  const free = ARMS[arm].mode === "free";
  const out = join(ROOT, "runs", `trigger2${tag}-${arm}.jsonl`);
  if (existsSync(out)) throw new Error(`${out}가 이미 있다`);
  const desc = readFileSync(join(ROOT, "runs", `describe-${arm}${tag}-r1.jsonl`), "utf8").trim().split("\n").map((l) => JSON.parse(l)).sort((x, y) => x.i - y.i)
    .map((r) => ({ t: r.t as number, text: (r.text ?? "") as string }));
  const lines = free ? desc : desc.map((r, i) => ({ t: r.t, text: photoGraph(r.text, files[i]!) }));
  const texts = freeTexts(lines);
  const calls: { usage: unknown; ms: number }[] = [];
  const llm = {
    async complete(messages: { role: string; content: string | { type: string; text: string }[] }[]): Promise<string> {
      const sys = String(messages[0]!.content);
      const user = (messages[1]!.content as { text: string }[]).map((p) => p.text).join("\n");
      const r = await chat({ model: MODELS.big, system: patchSystem(sys, free), content: user, temperature: 0 });
      calls.push({ usage: r.usage, ms: r.ms });
      return tag ? fixName(r.text, [NOTHING_NAME, SEAT_NAME, ...triggers.map((x) => x.name)], fixes) : r.text;
    },
  };
  const fixes: { from: string; to: string }[] = [];
  const NOTHING_NAME = "none", SEAT_NAME = "seat out of view";
  const triggers = [...Object.entries(lists.CAMERA_TRIGGERS), ...Object.entries(lists.SPEECH_TRIGGERS)].map(([name]) => ({ name, rule: "" }));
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
    appendFileSync(out, JSON.stringify({ arm, t, fixed: fixes.splice(0), state: runner.state, said: p.result.state ?? null, trigger: p.result.trigger, rejected: p.rejected, raw: p.raw, happened, usage: call?.usage, ms: call?.ms, text }) + "\n");
  }
  console.log(`[${arm}] 트리거 ${texts.length}번 · $${cost.toFixed(4)} · ${out}`);
}
void pool; void STEP_S;
