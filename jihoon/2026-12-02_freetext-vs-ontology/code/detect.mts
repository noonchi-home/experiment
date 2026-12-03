// 사진 33장에 서버와 같은 YOLO26 감지기(noonchi src/observe/detector.ts OnnxDetector, models/yolo26s-seg.onnx)를 돌려
// VLM에 줄 감지 목록(서버 pipeline과 같은 모양: id d1…, class, 픽셀 박스 [x, y, w, h] 반올림)을 data/detections.json에 쓴다. 로컬 계산, 돈이 들지 않는다.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { NOONCHI, ROOT, frames } from "./common.mts";

const det = await import(join(NOONCHI, "src/observe/detector.ts"));
const d = await det.OnnxDetector.create({ modelPath: join(NOONCHI, "models", det.DETECTOR_MODEL.file) });
const out: Record<string, { id: string; class: string; box: number[] }[]> = {};
for (const f of frames()) {
  const r = await d.detect(f.jpeg);
  const list = (r.detections ?? r ?? []) as { label: string; box: number[]; score: number }[];
  out[f.file] = list.map((x, i) => ({ id: `d${i + 1}`, class: x.label, box: x.box.map(Math.round) }));
  console.log(`${f.file} t=${f.t}s: ${out[f.file]!.map((x) => x.class).join(", ") || "(없음)"}`);
}
writeFileSync(join(ROOT, "data", "detections.json"), JSON.stringify(out, null, 1));
await d.close?.();
