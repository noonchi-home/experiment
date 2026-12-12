// 판정 AI 시험 실행기 (judge-plan.md). 앱 main의 판정 코드(TriggerPicker, 영어 지시문 그대로)와 LLM 연결(FsmLlm)을 그대로 쓰고,
// 연결할 곳만 OpenRouter의 Qwen3.5-35B-A3B(DeepInfra FP8, 다른 회사로 안 넘어감, 생각하기 끔)로 바꾼다.
//
//   OPENROUTER_API_KEY=… npx tsx judge_run.ts <앱 main 코드 폴더> <시험지.jsonl> <답.jsonl> [--only kw-water2] [--limit 24]
//     [--answer full|bare|basis|look|signal|signals|lines] [--max-tokens 300] [--replay <간격 실험 judges.jsonl>] [--resume <앞 회차 답.jsonl>]
//     [--vllm http://127.0.0.1:8001 --key-file <열쇠 파일>]   (12-09 사진 읽기 비교: OpenRouter 대신 같은 GPU 서버의 vLLM q35에 묻는다)
// 시험지 시각은 영상 처음 = 00:00:00이고 offsetMinutes 0으로 주므로, 신호 시각(at)은 앱처럼 그 변화가 적힌 줄의 초다(10.2절).
//
// 앱 main 코드 폴더 = `git archive origin/main src package.json tsconfig.json`을 푼 곳(node_modules 연결)에 pilot/judge-app.patch를 댄 것.
// --answer(12-07): full = 앱 그대로(장면 한 문장·이유 한 문장 먼저), bare = 답만, basis = 활동마다 근거 줄만 낱말 그대로.
// 지시문의 «# Answer» 절만 바꾼다. signal(12-08 정오 설계) = 상태 고르기·[Current state] 입력을 빼고 트리거·증거·볼 것만(judge_prompt.ts).
// signals(12-08 준비 작업 8번) = signal + 새 변화마다 신호 하나씩 목록으로. 답 줄의 signals = 그 판단이 낸 신호 전부와 고른 쪽(llm·code, 앱 사본 pick.ts results).
// lines(12-08 준비 작업 9번) = signals + 근거를 JSON 대신 «(new)» 줄 베끼기(signalOnly line, 앱 사본 pick.ts가 그 줄로 검사).
// 열쇠는 환경변수에서만 읽고 Authorization 머리글로만 보낸다(앱 FsmLlm). 영상마다 새 TriggerPicker(새 날)를 쓴다.
// [Current state]는 시험지 값(정답 상태), [User FSM]은 judge-model-size-2026-12-03/answer-fsm.json의 그날 FSM, 더해 ../../data/answers/fsm.json(fsm3-gaze, 12-08).
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { positionals, values } = parseArgs({ allowPositionals: true, options: { only: { type: "string" }, limit: { type: "string" }, answer: { type: "string", default: "full" }, "max-tokens": { type: "string", default: "2048" }, replay: { type: "string" }, resume: { type: "string" }, vllm: { type: "string" }, "key-file": { type: "string" } } });
const [main, sheetPath, outPath] = positionals;
const here = dirname(fileURLToPath(import.meta.url));
const { TriggerPicker } = await import(`file:///${main}/src/brain/userfsm/pick.ts`);
const { PICK_LISTS } = await import(`file:///${main}/src/brain/userfsm/node.ts`);
const { FsmLlm } = await import(`file:///${main}/src/brain/llm/llm.ts`);
const { signalOnly } = await import("./judge_prompt.ts");

const MODEL = values.vllm ? "q35" : "qwen/qwen3.5-35b-a3b";
const PROVIDER = { only: ["deepinfra"], quantizations: ["fp8"], allow_fallbacks: false };
const key = values.vllm ? readFileSync(values["key-file"] ?? "", "utf-8").trim() : process.env.OPENROUTER_API_KEY;   // vLLM 열쇠는 파일에서만
if (!key && !values.replay) throw new Error(values.vllm ? "--key-file 열쇠가 없다" : "OPENROUTER_API_KEY가 없다");

let last: { provider?: string; usage?: unknown } = {};
let waits = 0;   // «요청 너무 많음»(429)으로 기다렸다 다시 보낸 횟수 — 끝에 찍는다(12-08: 거절된 판단이 점수를 흔듦)
const fetchImpl: typeof fetch = async (url, init) => {
  let res = await fetch(url, init);
  for (let i = 0; i < 6 && res.status === 429; i++) {
    waits++;
    await new Promise((r) => setTimeout(r, 2000 * 2 ** i));
    res = await fetch(url, init);
  }
  const body = await res.clone().json().catch(() => null) as { provider?: string; usage?: unknown } | null;
  last = { provider: body?.provider, usage: body?.usage };
  return res;
};
const ANSWER: Record<string, string | null> = {
  full: null,
  signal: null,   // signalOnly가 지시문·보내는 글을 통째로 고친다
  signals: null,  // 같음 + 여러 신호 목록(signalOnly many)
  lines: null,    // 같음 + 근거 줄 베끼기(signalOnly line)
  bare: ["# Answer", "- Answer with one JSON object only (no explanation, no markdown):",
    '{"state": ["<one state per activity>", "..."], "trigger": "<trigger or none>", "evidence": <evidence or null>}'].join("\n"),
  basis: ["# Answer",
    "- basis: for each activity you answer, the observation lines you picked its state from, copied word for word (only the {…} part, at most 3 lines per activity).",
    "- Answer with one JSON object only (no explanation, no markdown):",
    '{"basis": {"<activity>": ["<line>", "..."]}, "state": ["<one state per activity>", "..."], "trigger": "<trigger or none>", "evidence": <evidence or null>}'].join("\n"),
  // 12-07 judge-plan.md 10.1절: basis + «볼 것»(사진은 안 본다, 적는지만 본다)
  look: ["# Looking at the photo",
    "- The photo AI that writes the observation sometimes makes mistakes, and some things cannot be written in its words.",
    "  If a line looks wrong (a relation that ends and starts again within a few seconds, an object that vanishes and comes back,",
    "  an object whose kind changes, lines that contradict each other), or you need something the lines cannot show to pick",
    '  the trigger, write "look": one short question about the latest photo. Otherwise "look": null.',
    "- Looking at the photo is slow. Ask only when the answer could change the trigger you pick.",
    "",
    "# Answer",
    "- basis: for each activity you answer, the observation lines you picked its state from, copied word for word (only the {…} part, at most 3 lines per activity).",
    "- Answer with one JSON object only (no explanation, no markdown):",
    '{"basis": {"<activity>": ["<line>", "..."]}, "state": ["<one state per activity>", "..."], "trigger": "<trigger or none>", "evidence": <evidence or null>, "look": "<question or null>"}'].join("\n"),
};
if (!(values.answer! in ANSWER)) throw new Error(`--answer는 ${Object.keys(ANSWER).join("|")}`);
const answerPart = ANSWER[values.answer!];
const maxTokens = Number(values["max-tokens"]);

class Picker extends TriggerPicker {
  messages(...a: Parameters<InstanceType<typeof TriggerPicker>["messages"]>) {
    const m = super.messages(...a);
    if (values.answer === "signal" || values.answer === "signals" || values.answer === "lines") {
      const u = m[1].content as { type: string; text: string }[];
      const { system, user } = signalOnly(m[0].content as string, u[0].text, { many: values.answer !== "signal", line: values.answer === "lines" });
      return [{ ...m[0], content: system }, { ...m[1], content: [{ ...u[0], text: user }] }];
    }
    if (answerPart === null) return m;
    const sys = m[0].content as string;
    const at = sys.indexOf("# Answer");
    if (at < 0) throw new Error("지시문에 # Answer 절이 없다");
    return [{ ...m[0], content: sys.slice(0, at) + answerPart }, ...m.slice(1)];
  }
}

// --replay <judges.jsonl>(12-09): OpenRouter에 묻지 않고 간격 실험에서 GPU 판정 AI가 그 시각(start)에 실제로 낸 답(raw)을 앱 코드에 그대로 넣는다.
const gpu = values.replay ? new Map(readFileSync(values.replay, "utf-8").trim().split("\n").map((l) => JSON.parse(l))
  .map((j) => [`${j.video}|${j.start.toFixed(4)}`, j.error ? null : j.raw] as [string, string | null])) : null;
let gpuRaw: string | null = null;
// --resume <답.jsonl>(12-09): 앞 회차에서 «연결 실패»가 난 영상은 첫 실패 앞까지, 실패 없는 영상은 끝까지 그때 받은 답을 그대로 넣고
// (답이 없던 부름은 같은 오류로) 나머지만 OpenRouter에 묻는다. 앱 판단 코드는 같은 답을 받으면 같은 상태가 되므로 실패한 부름만 고쳐 이은 회차가 된다.
type Prev = { video: string; t: number; raw: string | null; rejected?: string[] };
const prev: Prev[] = values.resume ? readFileSync(values.resume, "utf-8").trim().split("\n").map((l) => JSON.parse(l)) : [];
const LINK = "LLM 연결 실패";
const firstFail = new Map<string, number>();
for (const a of prev) if ((a.rejected ?? []).some((r) => r.includes(LINK)) && !firstFail.has(a.video)) firstFail.set(a.video, a.t);
const kept = new Map(prev.filter((a) => a.t < (firstFail.get(a.video) ?? Infinity)).map((a) => [`${a.video}|${a.t.toFixed(4)}`,
  a.raw ?? new Error((a.rejected ?? []).find((r) => r.startsWith("LLM 실패: "))?.slice("LLM 실패: ".length) ?? "앞 회차 답 없음")] as [string, string | Error]));
let keptRaw: string | Error | undefined;
let relinks = 0;   // «연결 실패»(120초 안에 답 없음)로 같은 질문을 다시 물은 횟수 — 끝에 찍는다(12-09)
const openrouter = gpu ? null : new FsmLlm({
  baseUrl: values.vllm ? `${values.vllm}/v1` : "https://openrouter.ai/api/v1", apiKey: key, model: MODEL, thinking: "chat_template",
  extraBody: values.vllm ? {} : { reasoning: { enabled: false }, provider: PROVIDER, usage: { include: true } },
  timeoutMs: 120_000, maxTokens: { predictor: maxTokens, reflector: 16384 }, maxModelLen: 32_768,
}, { fetchImpl });
const llm = gpu ? { complete: async () => { if (gpuRaw == null) throw new Error("GPU 답 없음"); return gpuRaw; } } : {
  complete: async (...a: unknown[]) => {
    if (keptRaw instanceof Error) throw keptRaw;
    if (keptRaw !== undefined) return keptRaw;
    for (let i = 0; ; i++) {
      try { return await openrouter!.complete(...a); }
      catch (e) { if (i >= 2 || !(e as Error).message.startsWith(LINK)) throw e; relinks++; }
    }
  },
};

const fsms = { ...JSON.parse(readFileSync(join(here, "../../judge-model-size-2026-12-03/answer-fsm.json"), "utf-8")),
  ...JSON.parse(readFileSync(join(here, "../../data/answers/fsm.json"), "utf-8")) };
interface Q { video: string; t: number; fsm: string; current: string; text: string }
let sheet: Q[] = readFileSync(sheetPath, "utf-8").trim().split("\n").map((l) => JSON.parse(l));
if (values.only) sheet = sheet.filter((q) => q.video === values.only);
if (values.limit) sheet = sheet.slice(0, Number(values.limit));

writeFileSync(outPath, "");
let picker: Picker | null = null;
let video = "";
for (const q of sheet) {
  if (q.video !== video) { video = q.video; picker = new Picker(llm, PICK_LISTS, { lang: "en", timeoutMs: 120_000, offsetMinutes: 0 }); }
  last = {};
  if (gpu) gpuRaw = gpu.get(`${q.video}|${q.t.toFixed(4)}`) ?? null;
  keptRaw = kept.get(`${q.video}|${q.t.toFixed(4)}`);
  const t0 = Date.now();
  const p = await picker!.pick(q.text, q.t * 1000, q.current, fsms[q.fsm]);
  const r = p.result as { t: number; trigger: string; state?: string; states?: string[] };
  const many = (p.results as { result: { t: number; trigger: string }; by: string }[] | undefined)?.map((x) => ({ at: x.result.t / 1000, trigger: x.result.trigger, by: x.by }));
  appendFileSync(outPath, JSON.stringify({ video: q.video, t: q.t, at: r.t / 1000, answer: values.answer, maxTokens, current: q.current, state: r.state, states: r.states, trigger: r.trigger,
    ...(many ? { signals: many } : {}), rejected: p.rejected, raw: p.raw, provider: last.provider, usage: last.usage, ms: Date.now() - t0 }) + "\n");
  console.log(q.video, q.t, r.states ?? r.state ?? "-", many ? many.map((x) => `${x.trigger}(${x.by})`).join(", ") || "none" : r.trigger,
    p.rejected.length ? `거절 ${p.rejected.join(" | ")}` : "");
}
console.log(`429 기다림 ${waits}번, 연결 실패 다시 물음 ${relinks}번, 앞 회차 답 그대로 ${kept.size}개`);
