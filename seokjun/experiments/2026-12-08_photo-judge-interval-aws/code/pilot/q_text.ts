// 사진 읽기 비교(12-09): Qwen 실행(main scripts/keyword-video.ts)이 남긴 World State 기록으로 main 글 만들기(KeywordGraph)를 다시 돌려
// 시계 시각만 «영상 처음 = 00:00:00»으로 바꾼다. 같은 기록을 실행 때 기준(540분)으로도 다시 만들어 실행 때 글과 한 글자도 같은지 본다.
//   npx tsx q_text.ts <앱 폴더> <…keywords.world.jsonl> <…keywords.jsonl(실행 때 글)> <결과.jsonl>
// 결과 한 줄 = {"sec": 글을 만든 때의 영상 초, "text": 판단 글}. 영상이 끝난 뒤 같은 초로 남은 줄은 첫 줄만 둔다.
import { readFileSync, writeFileSync } from "node:fs";

const [app, worldPath, livePath, outPath] = process.argv.slice(2);
const { KeywordGraph } = await import(`file:///${app}/src/brain/keyword/text.ts`);
const lines = (p: string) => readFileSync(p, "utf-8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
const rows: { sec: number; at: number; world: unknown; heard: unknown[] }[] = lines(worldPath);
const live: string[] = lines(livePath).map((r: { text: string }) => r.text);
if (live.length !== rows.length) throw new Error(`실행 때 글 ${live.length}줄과 기록 ${rows.length}줄이 다르다`);
const end = Math.max(...rows.map((r) => r.sec));
const offs = rows.filter((r) => r.sec >= 0 && r.sec < end).map((r) => r.at - r.sec * 1000).sort((a, b) => a - b);
const v0 = offs[Math.floor(offs.length / 2)]!;   // 영상 0초의 벽시계(ms): 글마다 (만든 시각 − 영상 초)의 가운데 값
const same = new KeywordGraph({ offsetMinutes: 540 });
const zero = new KeywordGraph({ offsetMinutes: -v0 / 60_000 });
let diff = 0;
let last = Number.NaN;
const out: string[] = [];
rows.forEach((r, i) => {
  if (same.text(r.world, r.heard, r.at) !== live[i]) diff++;
  const text = zero.text(r.world, r.heard, r.at).replace(/\b(1[2-9]|2\d):\d\d:\d\d\b/g, "00:00:00");   // 영상 시작 전 시각 → 00:00:00
  if (r.sec !== last) out.push(JSON.stringify({ sec: Math.round(r.sec * 1000) / 1000, text }));
  last = r.sec;
});
writeFileSync(outPath, out.join("\n") + "\n");
console.log(`글 ${rows.length}개 → ${out.length}개, 실행 때 글과 다른 글 ${diff}개, 영상 0초 = ${new Date(v0).toISOString()} (글마다 차이 ${offs[0]! - v0}~${offs.at(-1)! - v0}ms)`);
if (diff) process.exit(1);
