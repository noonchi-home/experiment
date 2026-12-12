// 간격 × 모으는 양 실험(2026-12-04): 사진 AI 기록(<clip>.keywords.world.jsonl) 하나에서 모으는 시간을 바꿔 판단 글을 여러 개 한꺼번에 다시 만든다(사진 AI를 부르지 않는다).
//   npx tsx scripts/keyword-cells.ts --plan <plan.json>
// plan.json: [{ "in": "<…world.jsonl>", "outDir": "<폴더>", "clip": "kw-water", "windowMs": 10000, "tv": [15, 34] | null, "slow": 1 }, …]
// 결과: <outDir>/<clip>.keywords.md·jsonl(판단 글)과 <clip>.keywords.world.jsonl(기록 복사본, 시험지 만들기가 쓴다). tv가 null이면 TV 신호를 넣지 않고, [켜짐,꺼짐]이면 keyword-text-rebuild.ts와 같이 넣는다.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { KeywordGraph } from "../src/brain/keyword/text.js";
import { writeRecords, type Row } from "./keyword-video.js";
import { withTvSignal } from "./keyword-text-rebuild.js";

interface Job { in: string; outDir: string; clip: string; windowMs: number; tv: [number, number] | null; slow: number }

const i = process.argv.indexOf("--plan");
if (i < 0 || !process.argv[i + 1]) throw new Error("쓰는 법: npx tsx scripts/keyword-cells.ts --plan <plan.json>");
const jobs = JSON.parse(readFileSync(process.argv[i + 1]!, "utf8")) as Job[];
const cache = new Map<string, Required<Row>[]>();
const load = (p: string) => {
  if (!cache.has(p)) cache.set(p, readFileSync(p, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Required<Row>));
  return cache.get(p)!;
};
let n = 0;
for (const j of jobs) {
  const graph = new KeywordGraph({ offsetMinutes: 540, windowMs: j.windowMs });
  const rows: Row[] = load(j.in).map((r) => ({ sec: r.sec, at: r.at, text: graph.text(j.tv ? withTvSignal(r, j.tv, j.slow) : r.world, r.heard, r.at) }));
  mkdirSync(j.outDir, { recursive: true });
  writeRecords(join(j.outDir, `${j.clip}.keywords.md`), `${j.in} 판단 글 다시 만듦(모으는 시간 ${j.windowMs}ms)`, rows);
  copyFileSync(j.in, join(j.outDir, `${j.clip}.keywords.world.jsonl`));
  n++;
}
console.log(`[keyword-cells] ${n}개 만듦`);
