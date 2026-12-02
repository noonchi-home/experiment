/**
 * 12달 기록을 만들어 파일로 쓴다.
 *   npx tsx scripts/graphdb-bench/generate.ts --seed 1 --days 365 --out runs/graphdb/<폴더>
 * 쓰는 파일: lines.jsonl(한 줄에 Line 하나, id 오름차순), truth.json(정답 기록), catalog.json(고정 목록), meta.json
 */
import { closeSync, mkdirSync, openSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { CATALOG } from "./catalog";
import { DEFAULT_START, simulateYear } from "./life/year";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const seed = Number(arg("seed") ?? 1);
const days = Number(arg("days") ?? 365);
const out = arg("out");
if (!out || !Number.isInteger(seed) || !Number.isInteger(days) || days < 1) {
  console.error("사용법: generate.ts --seed <정수> --days <날 수> --out <폴더>");
  process.exit(1);
}

const t0 = Date.now();
const year = simulateYear(seed, days, DEFAULT_START);
mkdirSync(out, { recursive: true });
const fd = openSync(join(out, "lines.jsonl"), "w");
const CHUNK = 10_000;
for (let i = 0; i < year.lines.length; i += CHUNK) {
  writeSync(fd, year.lines.slice(i, i + CHUNK).map((l) => JSON.stringify(l)).join("\n") + "\n");
}
closeSync(fd);
writeFileSync(join(out, "truth.json"), JSON.stringify(year.truth));
writeFileSync(join(out, "catalog.json"), JSON.stringify(CATALOG, null, 2));
const meta = { seed, days, start: DEFAULT_START, lineCount: year.lines.length };
writeFileSync(join(out, "meta.json"), JSON.stringify(meta, null, 2));
console.log(JSON.stringify(meta), `${((Date.now() - t0) / 1000).toFixed(1)}s`);
