// 속도 시험(12-08)용: 판정 AI에 보내는 글(신호만, 정오 설계)을 영상마다 0.1초마다 미리 만들어 둔다. 모델은 부르지 않는다(돈 0원).
// 지시문은 최종 판정 AI와 같은 «신호 여러 개 + 근거 줄 베끼기»(judge_run --answer lines, 12-08 준비 작업 9번) — 답 길이가 시간에 들어간다.
// 서버의 live_speed.py가 이 글을 vLLM에 보낸다. «(new)» 표시는 직전 판단에 따라 달라서 여기서는 붙이지 않고 서버가 붙인다.
//
//   npx tsx judge_dump.ts <앱 main 코드 폴더> <시험지.jsonl(--every 0.1)> <결과.json>
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [main, sheetPath, outPath] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url));
const { TriggerPicker } = await import(`file:///${main}/src/brain/userfsm/pick.ts`);
const { PICK_LISTS } = await import(`file:///${main}/src/brain/userfsm/node.ts`);
const { signalOnly } = await import("./judge_prompt.ts");

const fsms = { ...JSON.parse(readFileSync(join(here, "../../judge-model-size-2026-12-03/answer-fsm.json"), "utf-8")),
  ...JSON.parse(readFileSync(join(here, "../../data/answers/fsm.json"), "utf-8")) };
const OBS = '[Observation] ("(new)" marks lines that arrived after your previous judgment)';

class Plain extends TriggerPicker {
  marked(text: string) { return text.trim(); }   // «(new)»는 서버가 붙인다
}

interface Q { video: string; t: number; fsm: string; text: string }
const sheet: Q[] = readFileSync(sheetPath, "utf-8").trim().split("\n").map((l) => JSON.parse(l));
const out: Record<string, { system: string; head: string; obs: [number, string][] }> = {};
const picker = new Plain(null, PICK_LISTS, { lang: "en", timeoutMs: 1, offsetMinutes: 0 });
for (const q of sheet) {
  const m = picker.messages(q.text, "", fsms[q.fsm]);
  const { system, user } = signalOnly(m[0].content as string, (m[1].content as { text: string }[])[0].text, { many: true, line: true });
  const at = user.indexOf(OBS);
  if (at < 0) throw new Error("보내는 글에 [Observation] 줄이 없다");
  const head = user.slice(0, at + OBS.length);
  const v = (out[q.video] ??= { system, head, obs: [] });
  if (v.system !== system || v.head !== head) throw new Error(`${q.video}: 지시문이 판단마다 다르다`);
  v.obs.push([q.t, user.slice(at + OBS.length + 1)]);
}
writeFileSync(outPath, JSON.stringify(out));
for (const [k, v] of Object.entries(out)) console.log(k, v.obs.length, "개, 지시문", v.system.length, "자, 머리", v.head.length, "자");
