// 영상 시험이 남긴 World State 기록(<clip>.keywords.world.jsonl, scripts/keyword-video.ts)으로 판단 글을 다시 만든다. 사진 AI를 다시 부르지 않는다(돈 안 듦).
//   npx tsx scripts/keyword-text-rebuild.ts --in runtime/videos/kw-water.graph.keywords.world.jsonl --out runtime/videos/kw-water.graph2.keywords.md
// 결과는 keyword-video.ts와 같은 모양의 md·jsonl이다.
// 선택: --window-ms <ms>  판단 글이 지난 변화(start·end 줄)를 남기는 시간(기본 10000).
//       --tv <켜짐초>,<꺼짐초>  가전 신호: 원래 영상 초에 TV가 켜지고 꺼진다고 보고, 사진 AI가 본 TV 줄 대신 {tv_living}{screen_on|screen_off}{living} 줄을 넣는다(2026-12-04 사용자 결정 「TV 신호는 자동으로 넣자」).
//       --slow <배수>  영상을 느리게 돌렸으면 그 배수(기본 1, 원래 속도).
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { KeywordGraph } from "../src/brain/keyword/text.js";
import type { WorldFixture, WorldView } from "../src/contract/world.js";
import { writeRecords, type Row } from "./keyword-video.js";

/** 가전 신호: 원래 영상 초 [켜짐, 꺼짐)에 TV가 켜져 있다. 그 줄의 시작은 신호가 바뀐 때(촬영 시각)다. 사진 AI가 본 TV 설비는 빼고 신호 설비 하나로 바꾼다. */
export function withTvSignal(r: Required<Row>, [on, off]: [number, number], slow: number): WorldView {
  const orig = r.sec / slow;
  const wall = (origSec: number) => r.at - (r.sec - origSec * slow) * 1000; // 느리게 틀어도 영상 초는 실제 초로 흐른다
  const lit = orig >= on && orig < off;
  const since = orig < on ? wall(0) : lit ? wall(on) : wall(off);
  const fixture = {
    id: "tv_living", cls: "tv", room: "living", room_label: "거실", device: null, first_seen_ms: wall(0), last_seen_ms: r.at, answered_ms: null,
    facts: { screen: { value: lit ? "screen_on" : "screen_off", at_ms: r.at, since_ms: since, certainty: "confirmed" } },
  } as unknown as WorldFixture;
  return { ...r.world, fixtures: [...r.world.fixtures.filter((f) => f.cls !== "tv"), fixture] };
}

function main(argv: string[]): number {
  const get = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const input = get("--in"), out = get("--out");
  if (!input || !out) throw new Error("쓰는 법: npx tsx scripts/keyword-text-rebuild.ts --in <…world.jsonl> --out <…md> [--window-ms <ms>] [--tv <켜짐초>,<꺼짐초>] [--slow <배수>]");
  const windowMs = get("--window-ms") ? Number(get("--window-ms")) : undefined;
  const tv = get("--tv")?.split(",").map(Number);
  if (tv && (tv.length !== 2 || tv.some((x) => !Number.isFinite(x)) || tv[0]! >= tv[1]!)) throw new Error("--tv는 「켜짐초,꺼짐초」(켜짐 < 꺼짐)여야 해요");
  const slow = Number(get("--slow") ?? 1);
  const graph = new KeywordGraph({ offsetMinutes: 540, ...(windowMs !== undefined ? { windowMs } : {}) });
  const rows: Row[] = readFileSync(input, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as Required<Row>)
    .map((r) => ({ sec: r.sec, at: r.at, text: graph.text(tv ? withTvSignal(r, tv as [number, number], slow) : r.world, r.heard, r.at) }));
  const jsonl = writeRecords(out, `${input} 판단 글 다시 만듦`, rows);
  console.log(`[keyword-text-rebuild] 저장 ${out} · ${jsonl} · ${rows.length}줄`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exit(main(process.argv.slice(2)));
