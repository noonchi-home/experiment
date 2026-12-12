/**
 * YOLO 부하 프로그램: 로봇 서버가 폰 프레임을 받는 동안 CPU로 돌리는 물체 감지(와 관절)를 같은 코드로 흉내 낸다.
 * 컨테이너 gb-load에서 돈다(`npx tsx scripts/graphdb-bench/load/yolo-load.ts`). 모델 파일은 환경변수
 * BRAIN_YOLO_PATH(감지)·BRAIN_POSE_PATH(관절)로 받는다. 표준 출력에 JSON 줄을 낸다:
 *   {"ready":true,"startMs":시작 달력 시각}          첫 장이 끝났을 때 한 번(startMs: 이 루프가 일을 시작한 시각, 밀리초)
 *   {"t":초,"frames":장,"poses":관절 돈 장,"medianMs":장당 시간 가운데 값,"cpuPct":CPU 사용률}   1초마다
 * cpuPct는 이 프로그램이 쓴 CPU 시간 ÷ 흐른 시간 × 100이다(코어 8개를 다 쓰면 800).
 * 사진은 저장소의 트윈 화면 고정 자료로 만든 JPEG이다(실제 집 사진은 쓰지 않는다).
 */
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { OnnxDetector } from "../../../src/observe/detector";
import { fixtureJpeg } from "../../../tests/helpers/jpeg";

/** partial: 루프가 끝나 1초를 못 채운 마지막 줄 */
export interface LoadLine { t: number; frames: number; poses: number; medianMs: number; cpuPct?: number; partial?: true }
export type LoadReport = LoadLine | { ready: true; startMs: number };
export interface LoopOptions {
  frameMs: number;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
  report: (line: LoadReport) => void;
  stop: () => boolean;
  /** 지금까지 이 프로그램이 쓴 CPU 시간(마이크로초). 없으면 cpuPct를 적지 않는다 */
  cpuMicros?: () => number;
}

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2) : 0;
};

/**
 * 로봇 엔진처럼 돈다: 한 장을 분석하고 frameMs에서 걸린 시간을 뺀 만큼 쉰다.
 * 느린 장 뒤에는 쉬지 않고 바로 다음 장을 분석한다(밀린 장을 몰아서 처리하지 않는다).
 */
export async function loadLoop(
  det: { detect(b: Buffer): Promise<{ poses?: unknown[] }> }, jpegs: Buffer[], o: LoopOptions,
): Promise<void> {
  const start = o.now();
  let windowEnd = start + 1000, i = 0, ready = false;
  let ms: number[] = [], poses = 0;
  let markT = start, markCpu = o.cpuMicros?.() ?? 0;
  /** 지난 표시 이후의 CPU 사용률(%)을 내고 표시를 옮긴다 */
  const cpuSince = (at: number): { cpuPct?: number } => {
    if (!o.cpuMicros) return {};
    const cpu = o.cpuMicros(), wall = at - markT;
    const pct = wall > 0 ? ((cpu - markCpu) / 1000 / wall) * 100 : 0;
    markT = at; markCpu = cpu;
    return { cpuPct: Math.round(pct) };
  };
  while (!o.stop()) {
    const t0 = o.now();
    const r = await det.detect(jpegs[i++ % jpegs.length]!);
    const took = o.now() - t0;
    const now = o.now();
    if (!ready) { ready = true; o.report({ ready: true, startMs: start }); }
    // 이 장이 끝난 시각이 이번 초를 넘었으면 먼저 지난 초 줄을 내고, 이 장은 새 초에 센다
    if (now >= windowEnd) {
      if (ms.length) o.report({ t: Math.floor((windowEnd - start) / 1000), frames: ms.length, poses, medianMs: median(ms), ...cpuSince(now) });
      ms = []; poses = 0;
      // 한 장이 몇 초를 넘겼으면 그 초들은 건너뛴다
      while (windowEnd <= now) windowEnd += 1000;
    }
    ms.push(took);
    if (r.poses !== undefined) poses++;
    const rest = o.frameMs - took;
    if (rest > 0) await o.sleep(rest);
  }
  if (ms.length) o.report({ t: Math.floor((windowEnd - start) / 1000), frames: ms.length, poses, medianMs: median(ms), ...cpuSince(o.now()), partial: true });
}

async function main(): Promise<void> {
  const { BRAIN_YOLO_PATH: modelPath, BRAIN_POSE_PATH: posePath } = process.env;
  if (!modelPath || !posePath) throw new Error("BRAIN_YOLO_PATH와 BRAIN_POSE_PATH가 필요하다");
  const det = await OnnxDetector.create({ modelPath, posePath, provider: "cpu", threads: 8, poseEvery: 3 });
  // 감지기가 사람을 찾는 사진만 쓴다(사람이 있어야 관절 모델이 돈다)
  const FIX = ["bake-mid", "hub-1440", "hub-1920"].map((n) => fileURLToPath(new URL(`../../../tests/fixtures/twin-pixels/${n}.png`, import.meta.url)));
  const all = FIX.map((f) => ({ name: f.replace(/^.*[\/]/, ""), jpeg: fixtureJpeg(360, 640, 80, f) }));
  const withPerson: typeof all = [];
  for (const x of all) {
    const r = await det.detect(x.jpeg);
    // poseMinPerson 기본값은 minScore(0.25)다
    if (r.detections.some((d) => d.label === "person" && d.score >= 0.25)) withPerson.push(x);
  }
  const used = withPerson.length ? withPerson : [{ name: "hub-1920.png(기본)", jpeg: fixtureJpeg() }];
  console.log(JSON.stringify({ photos: used.map((x) => x.name) }));
  if (!withPerson.length) console.log(JSON.stringify({ note: "사진에서 사람이 안 보여 관절이 돌지 않는다" }));
  let stopping = false;
  for (const sig of ["SIGTERM", "SIGINT"] as const) process.on(sig, () => { stopping = true; });
  await loadLoop(det, used.map((x) => x.jpeg), {
    frameMs: 100, now: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    report: (l) => console.log(JSON.stringify(l)), stop: () => stopping,
    cpuMicros: () => { const u = process.cpuUsage(); return u.user + u.system; },
  });
  process.exit(0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e: unknown) => { console.error(e); process.exit(1); });
}
