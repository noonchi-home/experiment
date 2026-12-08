// 판정 AI 없이 앱 코드만으로 나오는 카메라 트리거를 시험지에서 뽑는다(돈 0원 (12-07)).
// 앱 TriggerPicker.pick이 판정 AI가 아무것도 고르지 않을 때 하는 일과 같다: 판단마다 「(새로)」 줄(직전 판단 뒤 처음 보인 start·end 줄)에서
// cameraChanges로 정의에 맞는 변화를 찾고 맨 앞 하나만 낸다. 내지 않은 변화의 줄은 다음 판단에서도 「(새로)」다.
//
//   npx tsx judge_triggers.ts <앱 main 코드 폴더> <시험지.jsonl> <결과.json> [--all]
// --all(12-08): 판단마다 찾은 변화를 전부 낸다 — 신호 정답(answers/signals.json)은 이것으로 만든다. 하나씩이면 영상 끝에
// 밀린 변화가 판단이 없어 빠진다(kw-water2 47초 사람 사라짐: 44·46·47초 변화가 46·48초 판단 둘에 하나씩 밀림).
//
// 앱 main 코드 폴더 = `git archive origin/main src package.json tsconfig.json`을 푼 곳(node_modules 연결).
import { readFileSync, writeFileSync } from "node:fs";

const [main, sheetPath, outPath, flag] = process.argv.slice(2);
const all = flag === "--all";
const { cameraChanges } = await import(`file:///${main}/src/brain/keyword/triggers.ts`);
const watched = (l: string) => /^\d{2}:\d{2}:\d{2} /.test(l);

interface Q { video: string; t: number; text: string }
const sheet: Q[] = readFileSync(sheetPath, "utf-8").trim().split("\n").map((l) => JSON.parse(l));
const out: { video: string; judged: number; at: number; trigger: string; line: string }[] = [];
let seen = new Set<string>();
let video = "";
for (const q of sheet) {
  if (q.video !== video) { video = q.video; seen = new Set(); }
  const lines = q.text.split("\n").filter(watched);
  const found = cameraChanges(lines.filter((l) => !seen.has(l)), q.text);
  for (const c of all ? found : found.slice(0, 1)) out.push({ video, judged: q.t, at: c.sec, trigger: c.def.name, line: c.lines.join(" / ") });
  const left = new Set((all ? [] : found.slice(1)).flatMap((c: { lines: string[] }) => c.lines));
  seen = new Set(lines.filter((l) => !left.has(l)));
}
writeFileSync(outPath, JSON.stringify(out, null, 1));
console.log(`${out.length}개 → ${outPath}`);
