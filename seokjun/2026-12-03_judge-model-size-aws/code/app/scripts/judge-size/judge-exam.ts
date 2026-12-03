// 판단 AI 크기 비교 실험: 고정한 시험지(exam.json)를 판단 AI 모델 하나에게 풀게 한다. 실제 LLM을 부른다(돈이 든다).
//   npx tsx scripts/judge-size/judge-exam.ts --exam <exam.json> --out <results.jsonl> --model <모델> --base <주소> --key-env <열쇠 환경변수 이름>
//     [--extra '<요청에 더할 JSON>'] [--timeout-s 10] [--concurrency 1]
// 문제마다 실시간 서버와 같은 지시문(영어판)·목록·꼴로 묻는다(src/brain/userfsm/pick.ts TriggerPicker.messages, 생각하기 끔, 온도 0).
// 시험지가 고정이라 문제끼리 서로 기대지 않는다: [Current state]는 정답 상태, 「(new)」는 앞 문제 글에 없던 줄이다(계획서 3.2).
// 열쇠는 환경변수 이름만 받고 찍지 않는다. 이미 쓴 문제(day·i)는 건너뛴다(끊긴 뒤 이어 돌리기).
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CAMERA_TRIGGERS, SPEECH_TRIGGERS, STATES } from "../../src/brain/keyword/lists.js";
import { cameraChanges, evidenceProblem, sameChange, TRIGGER_DEFS } from "../../src/brain/keyword/triggers.js";
import { PamLlm } from "../../src/brain/pam/llm.js";
import type { PamUsage } from "../../src/contract/events.js";
import type { UserFsm } from "../../src/brain/userfsm/fsm.js";
import { TriggerPicker, type PickLists } from "../../src/brain/userfsm/pick.js";

const argv = process.argv.slice(2);
const get = (k: string, d?: string) => { const i = argv.indexOf(k); const v = i >= 0 ? argv[i + 1] : d; if (v === undefined) throw new Error(`${k} 값이 필요하다`); return v; };
const examPath = get("--exam"), out = get("--out"), model = get("--model"), base = get("--base"), keyEnv = get("--key-env");
const extra = JSON.parse(get("--extra", "{}")) as Record<string, unknown>;
const timeoutMs = Number(get("--timeout-s", "10")) * 1000;
const concurrency = Number(get("--concurrency", "1"));
const apiKey = process.env[keyEnv] ?? "";
if (!apiKey) throw new Error(`환경변수 ${keyEnv}가 비었다`);

interface Row { day: number; clip: string; fsm: string | null; i: number; at: number; sec: number; text: string; prevText: string; current: string; primary: string; accepted: string[] }
const rows = JSON.parse(readFileSync(examPath, "utf8")) as Row[];
const fsms = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../docs/experiments/judge-model-size-2026-12-03/answer-fsm.json"), "utf8")) as Record<string, UserFsm>;
const LISTS: PickLists = { states: [...STATES], triggers: Object.entries({ ...CAMERA_TRIGGERS, ...SPEECH_TRIGGERS }).map(([name, rule]) => ({ name, rule })) };
const NAMES = new Set(["none", ...LISTS.triggers.map((x) => x.name)]);
const DEFS = new Map(TRIGGER_DEFS.map((d) => [d.name, d]));
const watched = (text: string) => text.trim().split(/\r?\n/).filter((l) => /^\d{2}:\d{2}:\d{2} /.test(l));

const llm = new PamLlm({ baseUrl: base, model, apiKey, extraBody: extra, thinking: "chat_template", timeoutMs, maxTokens: { predictor: 2048, reflector: 16384 }, maxModelLen: 32768 });
const done = new Set(existsSync(out) ? readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => { const r = JSON.parse(l) as { day: number; i: number; error?: string }; return r.error ? "" : `${r.day}:${r.i}`; }) : []);
const todo = rows.filter((r) => !done.has(`${r.day}:${r.i}`));
console.log(`[judge-exam] ${model} · 문제 ${rows.length}개 중 ${todo.length}개 남음`);

async function one(r: Row): Promise<void> {
  const picker = new TriggerPicker(llm, LISTS, { lang: "en", offsetMinutes: 540, timeoutMs });
  const seen = new Set(watched(r.prevText));
  (picker as unknown as { seen: Set<string> }).seen = seen;
  const fsm = r.fsm ? fsms[r.fsm] : undefined;
  const messages = picker.messages(r.text, r.current, fsm);
  const listed = new Set(LISTS.triggers.map((x) => x.name));
  const found = cameraChanges(watched(r.text).filter((l) => !seen.has(l)), r.text).filter((c) => listed.has(c.def.name));
  let raw: string | null = null, error: string | undefined, usage: PamUsage | undefined;
  const t0 = performance.now();
  try {
    raw = await llm.complete(messages, { temperature: 0, enable_thinking: false }, "predictor", timeoutMs, { onUsage: (u) => (usage = u) });
  } catch (e) {
    error = (e as Error).message;
  }
  const ms = Math.round(performance.now() - t0);
  let ans: { state?: unknown; trigger?: unknown; evidence?: unknown } | null = null;
  const body = raw?.match(/\{[\s\S]*\}/)?.[0];
  try { ans = body ? JSON.parse(body) : null; } catch { ans = null; }
  const state = !raw ? "FAIL" : !ans ? "NOT_JSON" : ans.state === "unknown" || (typeof ans.state === "string" && STATES.includes(ans.state)) ? ans.state as string : "INVALID";
  const trigger = typeof ans?.trigger === "string" ? ans.trigger : null;
  const def = trigger ? DEFS.get(trigger) : undefined;
  const triggerStatus = !ans ? "no_answer"
    : trigger === null || !NAMES.has(trigger) ? "not_in_list"
    : def ? (evidenceProblem(def, ans.evidence, r.text) ? "evidence_problem" : found.some((c) => c.def === def && sameChange(c.evidence, ans!.evidence)) ? "matches_code" : "not_in_new_lines")
    : trigger === "none" ? (found.length ? "none_but_code_found" : "none_ok") : "speech_or_appliance";
  appendFileSync(out, JSON.stringify({ day: r.day, clip: r.clip, i: r.i, model, ms, error, usage, state, trigger, triggerStatus,
    codeFound: found.map((c) => c.def.name), primary: r.primary, accepted: r.accepted, correct: r.accepted.includes(state), raw }) + "\n");
}

const queue = [...todo];
let n = 0;
await Promise.all(Array.from({ length: concurrency }, async () => {
  for (let r = queue.shift(); r; r = queue.shift()) {
    await one(r);
    if (++n % 20 === 0) console.log(`[judge-exam] ${n}/${todo.length}`);
  }
}));
console.log(`[judge-exam] 끝 ${n}개 → ${out}`);
