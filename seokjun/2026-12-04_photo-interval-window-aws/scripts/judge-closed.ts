// 판단 AI 크기 비교 실험(정답을 주지 않는 판): 실제 서버처럼 [Current state]에 그 모델이 앞에서 내린 판단(FSM 실행기 상태)을 넣고 하루치를 차례로 푼다.
//   npx tsx scripts/judge-size/judge-closed.ts --exam <exam.json> --out <results.jsonl> --model <모델> --base <주소> --key-env <열쇠 환경변수 이름> [--extra '<JSON>'] [--timeout-s 30] [--every-ms 2000 --stop-file <파일>]
//   --every-ms: 판단을 이 간격(시계 기준)마다 부른다(실제 로봇처럼). 없으면 연달아 푼다. 늦으면 «밀린 시간»(lagMs)을 적고 다음은 원래 시계에 맞춘다(따라잡기).
//   --stop-file: 이 파일이 생길 때까지 시험지를 처음부터 계속 반복해 푼다(사진 AI가 도는 동안 계속 같이 돌리려고). 문제 하나 앞마다 확인하고, 있으면 곧바로 끝낸다.
// 판단은 실시간 서버와 같은 TriggerPicker.pick, 상태 넘김은 UserFsmRunner.camera(src/brain/userfsm/replay.ts replayDay와 같은 순서). 시험지의 current·정답은 채점에만 쓴다.
// 열쇠는 환경변수 이름만 받고 찍지 않는다.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CAMERA_TRIGGERS, SPEECH_TRIGGERS, STATES } from "../../src/brain/keyword/lists.js";
import { PamLlm } from "../../src/brain/pam/llm.js";
import type { UserFsm } from "../../src/brain/userfsm/fsm.js";
import { TriggerPicker, type PickLists } from "../../src/brain/userfsm/pick.js";
import { UserFsmRunner } from "../../src/brain/userfsm/run.js";

const argv = process.argv.slice(2);
const get = (k: string, d?: string) => { const i = argv.indexOf(k); const v = i >= 0 ? argv[i + 1] : d; if (v === undefined) throw new Error(`${k} 값이 필요하다`); return v; };
const examPath = get("--exam"), out = get("--out"), model = get("--model"), base = get("--base"), keyEnv = get("--key-env");
const extra = JSON.parse(get("--extra", "{}")) as Record<string, unknown>;
const timeoutMs = Number(get("--timeout-s", "30")) * 1000;
const everyMs = Number(get("--every-ms", "0"));
const stopFile = get("--stop-file", "");
const apiKey = process.env[keyEnv] ?? "";
if (!apiKey) throw new Error(`환경변수 ${keyEnv}가 비었다`);

interface Row { day: number; clip: string; fsm: string | null; i: number; at: number; sec: number; text: string; primary: string; accepted: string[] }
const rows = JSON.parse(readFileSync(examPath, "utf8")) as Row[];
const fsms = JSON.parse(readFileSync(resolve(import.meta.dirname, "../../docs/experiments/judge-model-size-2026-12-03/answer-fsm.json"), "utf8")) as Record<string, UserFsm>;
const LISTS: PickLists = { states: [...STATES], triggers: Object.entries({ ...CAMERA_TRIGGERS, ...SPEECH_TRIGGERS }).map(([name, rule]) => ({ name, rule })) };
const llm = new PamLlm({ baseUrl: base, model, apiKey, extraBody: extra, thinking: "chat_template", timeoutMs, maxTokens: { predictor: 2048, reflector: 16384 }, maxModelLen: 32768 });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const t00 = performance.now();
let tick = 0, pass = 0;
do {
for (const day of [...new Set(rows.map((r) => r.day))]) {
  const list = rows.filter((r) => r.day === day).sort((a, b) => a.i - b.i);
  const fsm: UserFsm = (list[0]!.fsm ? fsms[list[0]!.fsm] : undefined) ?? { states: [] };
  const runner = new UserFsmRunner(fsm);
  const picker = new TriggerPicker(llm, LISTS, { lang: "en", offsetMinutes: 540, timeoutMs });
  for (const r of list) {
    if (stopFile && existsSync(stopFile)) process.exit(0);
    let lagMs = 0;
    if (everyMs > 0) {
      const due = t00 + tick++ * everyMs;
      const wait = due - performance.now();
      if (wait > 0) await sleep(wait);
      lagMs = Math.round(Math.max(0, performance.now() - due));
    }
    const before = runner.state;
    const t0 = performance.now();
    const p = await picker.pick(r.text, r.at, before, fsm);
    const ms = Math.round(performance.now() - t0);
    const happened = runner.camera(p.result);
    const after = runner.state;
    const said = p.result.state ?? "unknown";
    const system = after === "idle" ? "unknown" : after;
    appendFileSync(out, JSON.stringify({ day: r.day, clip: r.clip, i: r.i, sec: r.sec, model, pass, wall: Date.now(), lagMs, ms, before, said, trigger: p.result.trigger, after,
      primary: r.primary, accepted: r.accepted, correct: r.accepted.includes(said), systemCorrect: r.accepted.includes(system),
      rejected: p.rejected, happened, raw: p.raw }) + "\n");
  }
  console.log(`[judge-closed] ${model} · ${day}일째 ${list.length}문제 끝`);
}
pass++;
} while (stopFile && !existsSync(stopFile));
