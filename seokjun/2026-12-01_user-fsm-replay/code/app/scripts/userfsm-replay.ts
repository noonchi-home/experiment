// 사용자 FSM 영상 다시 돌리기(실제 LLM을 부른다 — 돈이 든다. 돌리기 전에 모델·단가·잔액을 확인한다).
// 쓰는 법: npx tsx scripts/userfsm-replay.ts --lists lists.json --out 결과폴더 [--lang ko|en] 1일차.jsonl [2일차.jsonl ...]
//  - --lang: 낮·밤 지시문 말(기본 ko). 2026-12-02 사용자 결정으로 두 판을 같은 기록으로 견준다.
//  - lists.json: { states, cameraTriggers: [{name, rule}], applianceTriggers, actions } (keyword 쪽 src/brain/keyword/lists.ts 값)
//  - N일차.jsonl: 한 줄에 {"t":"2026-12-01T21:04:06+09:00","text":"키워드 글"} 또는 {"t":"…","appliance":"tv on"}
//  - LLM 주소·모델·키는 PAM과 같은 설정(PAM_* 환경변수, src/brain/pam/settings.ts)을 쓴다.
// 날마다 결과폴더/dayN.json(판단·로봇 기록·밤에 만든 FSM)을 쓰고, 다음 날은 전날 FSM으로 돈다.
import "dotenv/config";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PamLlm } from "../src/brain/pam/llm.js";
import { pamSettings } from "../src/brain/pam/settings.js";
import type { UserFsm } from "../src/brain/userfsm/fsm.js";
import { replayDay, type DayInput, type ReplayLists } from "../src/brain/userfsm/replay.js";

const args = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(name); if (i < 0 || !args[i + 1]) throw new Error(`${name} 값이 필요하다`); const v = args[i + 1]!; args.splice(i, 2); return v; };
const listsPath = flag("--lists");
const out = flag("--out");
const li = args.indexOf("--lang");
const lang = li >= 0 ? args.splice(li, 2)[1] : "ko";
if (lang !== "ko" && lang !== "en") throw new Error(`--lang는 ko나 en: ${lang}`);
if (!args.length) throw new Error("하루치 입력 파일(.jsonl)이 하나 이상 필요하다");

const lists = JSON.parse(readFileSync(listsPath, "utf8")) as ReplayLists;
const readDay = (path: string): DayInput[] => readFileSync(path, "utf8").split(/\r?\n/).filter((l) => l.trim()).map((l, i) => {
  const x = JSON.parse(l) as { t: string; text?: string; appliance?: string };
  const t = Date.parse(x.t);
  if (!Number.isFinite(t)) throw new Error(`${path} ${i + 1}줄: 시각을 읽을 수 없다`);
  if (typeof x.appliance === "string") return { t, appliance: x.appliance };
  if (typeof x.text === "string") return { t, text: x.text };
  throw new Error(`${path} ${i + 1}줄: text나 appliance가 있어야 한다`);
});

const llm = new PamLlm(pamSettings(process.env));
mkdirSync(out, { recursive: true });
let fsm: UserFsm = { states: [] };
for (const [i, path] of args.entries()) {
  const r = await replayDay(llm, lists, fsm, readDay(path), { lang });
  writeFileSync(join(out, `day${i + 1}.json`), JSON.stringify({ input: path, lang, ...r }, null, 2));
  console.log(`${i + 1}일차: 판단 ${r.picked.length}번, 로봇 기록 ${r.happened.length}줄, 밤 FSM 상태 ${r.night.fsm.states.length}개${r.night.kept ? " (규칙을 어겨 전날 FSM 유지)" : ""}`);
  fsm = r.night.fsm;
}
