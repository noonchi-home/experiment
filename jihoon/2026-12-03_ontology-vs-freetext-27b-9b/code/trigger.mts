// ② 트리거 뽑기(PR #6 trigger2 그대로, 사진별 답만): 판단 LLM(27B, 온도 0)이 사진에서 나온 답과 FSM만 본다(사진은 안 봄).
//   한 줄 = 최근 10초 안 사진마다 「HH:MM:SS <그 사진의 답>」. F는 줄글 문장 그대로, O·S는 장면그래프 낱말(code/facts.mts graphLine).
//   지시문은 여섯 방식이 같다(pick.ts 한국어판에서 [관찰] 설명만 형식에 따라 바꿈). 이름 맞춰 주기는 하지 않는다(규칙: 형식 깨짐으로 셈).
//   (방식, 회차) 하나는 사진 순서대로 차례로(FSM 상태가 이어짐), 여러 (방식, 회차)는 동시에 --conc개.
//   쓰는 법: LLM_API_KEY=… npx tsx code/trigger.mts --arms F27,F9,O27,O9,S27,S9 --reps 1 [--conc 16] [--only-first 3(시험)]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ARMS, MODELS, NOONCHI, OUT, ROOT, TIMEOUT_MS, arg, chat, frames, list, meta, pool, type Arm } from "./common.mts";
import { fromOnto, fromSlim, graphLine } from "./facts.mts";

const { TriggerPicker } = await import(join(NOONCHI, "src/brain/userfsm/pick.ts"));
const { UserFsmRunner } = await import(join(NOONCHI, "src/brain/userfsm/run.ts"));
const lists = await import(join(NOONCHI, "src/brain/keyword/lists.ts"));
const FSM = JSON.parse(readFileSync(join(ROOT, "data", "fsm3.json"), "utf8"));
const files = frames().map((f) => f.file);

const arms = list("--arms", "F27,F9,O27,O9,S27,S9") as Arm[];
const reps = list("--reps", "1").map(Number);
const conc = Number(arg("--conc") ?? 16);
const tag = arg("--tag") ? `-${arg("--tag")}` : "";
const firstN = arg("--only-first") ? Number(arg("--only-first")) : undefined;

const BASE = Date.UTC(2026, 11, 2, 3, 0, 0); // 한국 12:00:00(offsetMinutes 540)
const ms = (t: number) => BASE + Math.round(t * 1000);
const clock = (t: number) => new Date(ms(t) + 540 * 60_000).toISOString().slice(11, 19);
const WINDOW_S = 10;
/** 판단 글: 최근 10초 사진마다 한 줄. */
const texts = (rows: { t: number; text: string }[]) => rows.map((r) => rows.filter((x) => x.t <= r.t && x.t >= r.t - WINDOW_S).map((x) => `${clock(x.t)} ${x.text.replace(/\s+/g, " ").trim()}`).join("\n"));

/** 지시문 바꾸기(PR #6 trigger2 patchSystem 그대로): 바꿀 곳마다 정확히 한 번 맞아야 한다. */
function patchSystem(s: string, free: boolean): string {
  const lines = s.split("\n");
  const find = (starts: string) => { const i = lines.findIndex((l) => l.startsWith(starts)); if (i < 0) throw new Error(`지시문에서 못 찾음: ${starts}`); return i; };
  const a = find("- [관찰]:");
  const b = lines.findIndex((l, k) => k > a && l.startsWith("# 할 일 1"));
  lines.splice(a, b - 1 - a, "- [관찰]: 최근 약 10초 동안 사진 AI가 사진마다 쓴 답. 한 줄이 한 시점의 답이다(그 시점까지의 최근 사진 몇 장을 보고 가장 새 사진 중심으로 씀). 사진 한 장의 답이라 틀리거나 빠진 것이 있을 수 있다.",
    ...(free ? ["  · «HH:MM:SS <설명>»: 그 시각 사진을 영어 문장으로 설명한 것."]
      : ["  · «HH:MM:SS <장면그래프>»: 그 시각 사진의 장면그래프. 칸 3개 {주어}{관계}{대상} 또는 칸 2개 {물건}{상태}. 사람은 {person}, 물건은 종류_번호(cup_1, bottle_1, 번호는 그 줄 안에서만 맞음).",
        "    사람: {person}{visible}·{person}{not_visible}. 자세: sitting_on, lying_on, standing_at. 물건과: holding, drinking_from, mouth_on(마시는 것 말고 입에 댐), pouring_into, rinsing, wiping, stirring, cutting, touching, pressing, reaching_into, looking_at.",
        "    물건 상태: has_contents, empty, open, closed, screen_on, screen_off, in_use, not_in_use, water_running, 놓인 곳(on_table, in_sink, in_fridge, on_counter …)."]),
    "  · «(새로)»가 앞에 붙은 줄: 직전 판단 뒤에 새로 들어온 줄. 로봇 코드가 붙인다.");
  const env = find("- 한 사람이 사는 집이다.");
  lines[env] = free ? "- 한 사람이 사는 집이다. 로봇 카메라가 본 것을 사진 AI가 사진마다 자유로운 영어 문장으로 설명해 준다. 너는 사진을 보지 않고 이 글만 본다."
    : "- 한 사람이 사는 집이다. 로봇 카메라가 본 것을 사진 AI가 사진마다 정해진 낱말의 장면그래프로 적어 준다. 너는 사진을 보지 않고 이 글만 본다. 낱말은 영어 그대로다.";
  const read = find("- 관찰 전체를 본다");
  lines[read] = "- 관찰 전체를 본다(«(새로)»와 상관없이). 시점마다의 답과 그 변화를 보고 지금 무슨 활동을 하는지 판단한다. 한 줄에만 나온 것은 믿지 말고 이어지는 흐름으로 판단한다.";
  const t2 = find("- 트리거 목록에서 하나, 또는");
  lines[t2] = lines[t2]!.replace(/ 괄호는 .*$/, " 관찰의 시점별 답이 어떻게 바뀌는지 보고 그 일이 일어났는지 판단한다.");
  return lines.join("\n");
}

const inOf = (arm: Arm, rep: number) => join(OUT, `describe${tag}-${arm}-r${rep}.jsonl`);
/** --only-first N(시험): 본 실행 사진 설명을 읽고 앞 N장만, 결과는 trigger-test-… 로 따로 쓴다. */
const outOf = (arm: Arm, rep: number) => join(OUT, `trigger${firstN ? "-test" : tag}-${arm}-r${rep}.jsonl`);
const runs = arms.flatMap((arm) => reps.map((rep) => ({ arm, rep })));
for (const { arm, rep } of runs) {
  if (!existsSync(inOf(arm, rep))) throw new Error(`${inOf(arm, rep)} 없음`);
  if (existsSync(outOf(arm, rep))) throw new Error(`${outOf(arm, rep)}가 이미 있다`);
}
const triggers = [...Object.entries(lists.CAMERA_TRIGGERS), ...Object.entries(lists.SPEECH_TRIGGERS)].map(([name]) => ({ name, rule: "" }));

const t0 = Date.now();
await pool(runs, conc, async ({ arm, rep }) => {
  const free = ARMS[arm].mode === "free";
  const desc = readFileSync(inOf(arm, rep), "utf8").trim().split("\n").map((l) => JSON.parse(l)).sort((x, y) => x.i - y.i);
  const lines = desc.map((r) => ({
    t: r.t as number,
    text: r.error ? "(답 없음)" : free ? String(r.text ?? "") : graphLine(ARMS[arm].mode === "onto" ? fromOnto(String(r.text), files[r.i]!) : fromSlim(String(r.text))),
  }));
  const all = texts(lines);
  const calls: { usage: unknown; ms: number; finish: string | null }[] = [];
  const llm = {
    async complete(messages: { role: string; content: string | { type: string; text: string }[] }[]): Promise<string> {
      const sys = String(messages[0]!.content);
      const user = (messages[1]!.content as { text: string }[]).map((p) => p.text).join("\n");
      const r = await chat({ model: MODELS.big, system: patchSystem(sys, free), content: user, temperature: 0 });
      calls.push({ usage: r.usage, ms: r.ms, finish: r.finish });
      return r.text;
    },
  };
  const picker = new TriggerPicker(llm, { states: [...lists.STATES], triggers }, { lang: "ko", timeoutMs: TIMEOUT_MS });
  const runner = new UserFsmRunner(FSM);
  const out: string[] = [];
  const n = firstN ?? all.length;
  for (let i = 0; i < n; i++) {
    const t = desc[i]!.t as number;
    const k = calls.length;
    const p = await picker.pick(all[i]!, ms(t), runner.state, FSM);
    const happened = runner.camera(p.result);
    const call = calls[k];
    out.push(JSON.stringify({ arm, rep, i, t, state: runner.state, said: p.result.state ?? null, trigger: p.result.trigger, rejected: p.rejected, raw: p.raw, happened, usage: call?.usage, ms: call?.ms, finish: call?.finish, text: all[i] }));
  }
  writeFileSync(outOf(arm, rep), out.join("\n") + "\n");
  console.log(`[트리거 ${arm} r${rep}] ${n}번 · ${Math.round((Date.now() - t0) / 1000)}s · ${outOf(arm, rep)}`);
});
meta({ step: `trigger${firstN ? "-test" : tag}`, arms, reps, n: runs.length * (firstN ?? files.length), conc, wallMs: Date.now() - t0 });
