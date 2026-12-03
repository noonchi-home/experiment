import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadControl } from "../scripts/graphdb-bench/load/control";
import { loadLoop, type LoadReport } from "../scripts/graphdb-bench/load/yolo-load";
import { writeReport, type Meta } from "../scripts/graphdb-bench/report";

/** 가짜 시계: 감지하면 detectMs가 흐르고, 쉬면 쉰 만큼 흐른다 */
function fakeLoop(detectMs: number, runMs: number, poseOn: (i: number) => boolean = () => false, cpuPerMs?: number) {
  const clock = { t: 0 };
  const sleeps: number[] = [];
  const lines: LoadReport[] = [];
  let i = 0;
  const det = { detect: async () => { clock.t += detectMs; return poseOn(i++) ? { poses: [{}] } : {}; } };
  const run = loadLoop(det, [Buffer.from("a")], {
    frameMs: 100, now: () => clock.t,
    sleep: async (ms) => { sleeps.push(ms); clock.t += ms; },
    report: (l) => lines.push(l),
    stop: () => clock.t >= runMs,
    ...(cpuPerMs === undefined ? {} : { cpuMicros: () => clock.t * 1000 * cpuPerMs }),
  });
  return { run, sleeps, lines, clock };
}

describe("graphdb-bench 부하 프로그램", () => {
  it("loadLoop sleeps the rest of the frame", async () => {
    const f = fakeLoop(30, 1000);
    await f.run;
    expect(f.sleeps.length).toBeGreaterThan(5);
    expect(new Set(f.sleeps)).toEqual(new Set([70]));
  });

  it("loadLoop does not sleep when a frame is slow", async () => {
    const f = fakeLoop(150, 1000);
    await f.run;
    expect(f.sleeps).toEqual([]);
    const sec = f.lines.filter((l): l is Exclude<LoadReport, { ready: true }> => "frames" in l);
    expect(sec[0]!.frames).toBeGreaterThanOrEqual(6);
    expect(sec[0]!.frames).toBeLessThanOrEqual(7);
  });

  it("loadLoop reports ready after the first frame and per-second lines", async () => {
    const f = fakeLoop(30, 3200, (i) => i % 3 === 0);
    await f.run;
    expect(f.lines[0]).toEqual({ ready: true, startMs: 0 });
    const all = f.lines.slice(1) as { t: number; frames: number; poses: number; medianMs: number; partial?: true }[];
    const sec = all.filter((l) => !l.partial);
    expect(sec.map((l) => l.t)).toEqual([1, 2, 3]);
    // 끝날 때 1초를 못 채운 장이 있으면 partial 줄 하나가 맨 끝에 나온다
    expect(all.filter((l) => l.partial)).toHaveLength(1);
    expect(all.at(-1)!.partial).toBe(true);
    // 100밀리초마다 한 장이라 초당 약 10장, 관절은 3장에 한 번쯤
    expect(sec[0]).toMatchObject({ frames: 10, medianMs: 30 });
    expect(sec[0]!.poses).toBeGreaterThanOrEqual(3);
    expect(sec[0]!.poses).toBeLessThanOrEqual(4);
  });

  it("loadLoop reports cpuPct = cpu time / wall time x 100 when it can read the cpu time", async () => {
    const f = fakeLoop(30, 3200, () => false, 6); // 6코어를 계속 쓰는 척
    await f.run;
    const sec = f.lines.filter((l): l is Exclude<LoadReport, { ready: true }> => "frames" in l && !l.partial);
    expect(sec.length).toBeGreaterThanOrEqual(3);
    for (const l of sec) expect(l.cpuPct).toBeGreaterThanOrEqual(590), expect(l.cpuPct).toBeLessThanOrEqual(610);
    // CPU 시간을 읽지 못하면 cpuPct를 적지 않는다
    const g = fakeLoop(30, 2200);
    await g.run;
    expect(g.lines.some((l) => "cpuPct" in l)).toBe(false);
  });

  it("loadControl writes load.jsonl and stops the container even if logs fail", async () => {
    const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-load-"));
    try {
      const calls: string[][] = [];
      let polls = 0, failLogs = false;
      const exec = async (cmd: string, args: string[]): Promise<unknown> => {
        calls.push([cmd, ...args]);
        if (args[0] === "logs") {
          if (failLogs) throw new Error("logs 실패");
          // 처음 두 번은 아직 준비 안 됨
          return { stdout: ++polls < 3 ? "" : '{"ready":true}\n{"t":1,"frames":10,"poses":3,"medianMs":30}\n' };
        }
        return { stdout: "" };
      };
      const c = loadControl("gb-load", dir, exec, { sleep: async () => {}, now: () => 1_700_000_000_000 });
      await c.start();
      expect(calls[0]).toEqual(["docker", "start", "gb-load"]);
      expect(calls[1]).toEqual(["docker", "logs", "--since", "1700000000", "gb-load"]);
      expect(polls).toBe(3);
      expect(c.loadStartMs()).toBe(1_700_000_000_000); // 준비 줄에 startMs가 없으면 켠 시각
      await c.stop();
      expect(readFileSync(join(dir, "load.jsonl"), "utf8")).toContain('"frames":10');
      expect(calls.at(-1)).toEqual(["docker", "stop", "-t", "10", "gb-load"]);

      // 로그를 못 읽어도 멈춘다
      failLogs = true;
      calls.length = 0;
      await expect(c.stop()).rejects.toThrow("logs 실패");
      expect(calls.at(-1)).toEqual(["docker", "stop", "-t", "10", "gb-load"]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it("loadControl start waits a 60 s settle after ready and takes the loop start time from the ready line", async () => {
    const sleeps: number[] = [];
    const exec = async (_cmd: string, args: string[]): Promise<unknown> => ({ stdout: args[0] === "logs" ? '{"ready":true,"startMs":1700000012345}\n' : "" });
    const c = loadControl("gb-load", tmpdir(), exec, { sleep: async (ms) => { sleeps.push(ms); }, now: () => 1_700_000_000_000 });
    await c.start();
    expect(sleeps).toEqual([60_000]);
    expect(c.loadStartMs()).toBe(1_700_000_012_345);
  });

  it("loadControl stop saves the log, stops the container, then throws when the load container had died", async () => {
    const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-load-"));
    try {
      const calls: string[][] = [];
      const exec = async (cmd: string, args: string[]): Promise<unknown> => {
        calls.push([cmd, ...args]);
        if (args[0] === "inspect") return { stdout: "false\n" };
        if (args[0] === "logs") return { stdout: '{"ready":true}\n{"t":1,"frames":10,"poses":3,"medianMs":30}\n' };
        return { stdout: "" };
      };
      const c = loadControl("gb-load", dir, exec, { sleep: async () => {}, now: () => 0 });
      await expect(c.stop()).rejects.toThrow(/도중에 멈췄다/);
      expect(calls[0]).toEqual(["docker", "inspect", "-f", "{{.State.Running}}", "gb-load"]);
      expect(readFileSync(join(dir, "load.jsonl"), "utf8")).toContain('"frames":10');
      expect(calls.at(-1)).toEqual(["docker", "stop", "-t", "10", "gb-load"]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it("loadControl start throws when ready never shows up", async () => {
    const clock = { t: 0 };
    const c = loadControl("gb-load", tmpdir(), async () => ({ stdout: "" }), { sleep: async (ms) => { clock.t += ms; }, now: () => clock.t });
    await expect(c.start()).rejects.toThrow(/120/);
  });

  it("report shows load line when load.jsonl exists", () => {
    const dir = mkdtempSync(join(tmpdir(), "graphdb-bench-load-report-"));
    try {
      writeFileSync(join(dir, "samples.jsonl"), JSON.stringify({ store: "events", q: "A", months: 12, depth: null, trial: 1, ms: 1, innerMs: null }) + "\n");
      writeFileSync(join(dir, "same-answer.json"), JSON.stringify([{ months: 12, days: 365, ok: true, stores: ["events"], checked: 1, mismatches: [] }]));
      writeFileSync(join(dir, "resources.json"), "[]");
      writeFileSync(join(dir, "code-length.json"), "[]");
      const meta: Meta = {
        seed: 1, lineCount: 100, genDays: 365, periods: [{ months: 12, days: 365, lines: 40 }],
        stores: ["events"], count: 20, warmup: 20, n: 200, machine: { cores: 8, mhz: 1000, memGiB: 16, os: "os", node: "v22" },
        neo4jMemory: null, neo4jPageCacheBytes: null, neo4jFresh: false, cond: "yolo", qs: ["A"], sets: [],
      };
      writeFileSync(join(dir, "run-meta.json"), JSON.stringify(meta));
      const out = (): string => { writeReport(dir); return readFileSync(join(dir, "report.md"), "utf8"); };
      expect(out()).not.toContain("YOLO 부하");
      const rows = [{ ready: true }, { t: 1, frames: 8, poses: 2, medianMs: 40 }, { t: 2, frames: 10, poses: 3, medianMs: 50 }, { t: 3, frames: 9, poses: 3, medianMs: 60 }];
      writeFileSync(join(dir, "load.jsonl"), rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
      expect(out()).toContain("YOLO 부하: 초당 9장(가운데 값), 관절 돈 장 8장, 장당 50.0밀리초(가운데 값)");
      // 컨테이너 로그에 섞인 JSON 아닌 줄은 건너뛰고, 마지막 불완전한 초는 초당 장 수에서 빼되 관절 합에는 넣는다
      const junk = ["npm notice New version available", ...rows.map((r) => JSON.stringify(r)), "npm error signal SIGTERM", JSON.stringify({ t: 4, frames: 1, poses: 1, medianMs: 70, partial: true }), ""];
      writeFileSync(join(dir, "load.jsonl"), junk.join("\n"));
      const md2 = out();
      expect(md2).toContain("YOLO 부하: 초당 9장(가운데 값), 관절 돈 장 9장, 장당 55.0밀리초(가운데 값)");
      expect(existsSync(join(dir, "report.md"))).toBe(true);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
