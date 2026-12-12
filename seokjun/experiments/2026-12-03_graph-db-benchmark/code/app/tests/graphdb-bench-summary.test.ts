import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { buildSummary } from "../scripts/graphdb-bench/summary";

const root = mkdtempSync(join(tmpdir(), "gb-summary-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

type St = "events" | "graph-sqlite" | "neo4j";
/** 가짜 실행 폴더: values[저장소][질문] = 그 질문의 모든 잰 값(밀리초). ping은 빈 질문 */
function fakeRun(name: string, values: Partial<Record<St, Record<string, number>>>, o: { cond?: string; load?: boolean; neoMem?: number } = {}): { name: string; dir: string } {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  const samples: string[] = [];
  for (const [store, qs] of Object.entries(values)) {
    for (const [q, ms] of Object.entries(qs)) {
      for (const trial of [1, 2, 3]) for (let i = 0; i < 5; i++) {
        samples.push(JSON.stringify({ store, q, months: 12, depth: null, trial, ms, innerMs: null }));
      }
    }
  }
  writeFileSync(join(dir, "samples.jsonl"), samples.join("\n") + "\n");
  const stores = Object.keys(values) as St[];
  writeFileSync(join(dir, "run-meta.json"), JSON.stringify({
    seed: 1, lineCount: 10, genDays: 365, periods: [{ months: 12, days: 365, lines: 10 }], stores, count: 20, warmup: 20, n: 200,
    machine: { cores: 8, mhz: 3000, memGiB: 16, os: "x", node: "v22" },
    docker: { cpus: 8, memBytes: 8 * 2 ** 30, serverVersion: "27" }, inContainer: true,
    neo4jMemory: "힙 2g", neo4jPageCacheBytes: 2 ** 30, neo4jFresh: true, cond: o.cond ?? "idle", qs: Object.keys(Object.values(values)[0] ?? {}).filter((q) => q !== "ping"), sets: [],
  }));
  writeFileSync(join(dir, "resources.json"), JSON.stringify(stores.map((store) => ({
    store, months: 12, loadMs: 1000, diskBytes: 2 ** 20,
    mem: { anonBytes: (store === "neo4j" ? (o.neoMem ?? 300) : 50) * 2 ** 20, fileBytes: 10 * 2 ** 20 },
    baseMem: store === "neo4j" ? null : { anonBytes: 20 * 2 ** 20, fileBytes: 0 },
  }))));
  if (o.load) writeFileSync(join(dir, "load.jsonl"), "npm 안내 줄\n" + JSON.stringify({ frames: 9, poses: 3, medianMs: 40 }) + "\n" + JSON.stringify({ frames: 7, poses: 2, medianMs: 60 }) + "\n");
  return { name, dir };
}
const all = (a: number, b: number, h: number, ping = 0.1) => ({ ping, "ping-after": ping / 2, A: a, B: b, H: h });

describe("graphdb-bench 종합 보고서", () => {
  const seed1 = fakeRun("seed1", { events: all(1, 2, 3), "graph-sqlite": all(2, 2, 2), neo4j: all(4, 5, 6, 1) });
  const seed2 = fakeRun("seed2", { events: all(1.5, 2, 3), "graph-sqlite": all(2, 2, 2), neo4j: all(4, 5, 6, 1) });
  const seed3 = fakeRun("seed3", { events: all(3, 2, 3), "graph-sqlite": all(2, 2, 2), neo4j: all(4, 5, 6, 1) });
  const yolo = fakeRun("yolo", { events: all(10, 20, 30), "graph-sqlite": all(10, 20, 30), neo4j: all(40, 50, 60, 2) }, { cond: "yolo", load: true });
  const sweep = ["neo4j-2g-1g", "neo4j-1g-512m", "neo4j-512m-256m"].map((n, i) => fakeRun(n, { neo4j: all(4 * (i + 1), 5, 6, 1) }, { neoMem: 300 - i * 50 }));
  const md = buildSummary([seed1, seed2, seed3, yolo, ...sweep]);
  const sec2 = (text: string, title: string): string => text.split("\n## ").find((x) => x.startsWith(title)) ?? "";
  const sec = (title: string): string => sec2(md, title);

  it("ping table shows the after-questions ping with the before one in brackets", () => {
    const section = sec("2.");
    expect(section).toMatch(/seed1[^\n]*\b0\.050 \(앞 0\.100\)[^\n]*\b0\.500 \(앞 1\.00\)/);
  });
  it("seed table keeps sub-0.01 ms medians", () => {
    const tiny = fakeRun("tiny", { events: all(0.004, 1, 1) });
    expect(sec2(buildSummary([{ ...tiny, name: "seed1" }]), "3.")).toMatch(/A[^\n]*0\.004/);
  });
  it("seed table shows A's three values and the spread", () => {
    expect(md).toMatch(/A[^\n]*\b1\.00\b[^\n]*\b1\.50\b[^\n]*\b3\.00\b[^\n]*×3\.0/);
  });
  it("idle-vs-yolo table has only A, B, H", () => {
    const section = sec("4.");
    expect(section).toMatch(/YOLO/);
    expect(section).toMatch(/\| A /);
    expect(section).toMatch(/\| H /);
    expect(section).not.toMatch(/\| C /);
    expect(section).toMatch(/초당 8장/);
  });
  it("sweep table gives multiples against the first setting", () => {
    const section = sec("5.");
    expect(section).toMatch(/neo4j-512m-256m[^\n]*×3\.0/);
    expect(section).toMatch(/neo4j-2g-1g[^\n]*×1\.0/);
  });
  it("empty runs are shown as 재지 않음", () => {
    const sparse = buildSummary([seed1]);
    expect(sparse.match(/재지 않음/g)!.length).toBeGreaterThanOrEqual(3);
    expect(buildSummary([])).toMatch(/재지 않음/);
  });
  it("memory table is in the same ruler", () => {
    const section = sec("6.");
    expect(section).toMatch(/MiB/);
    expect(section).toMatch(/neo4j-512m-256m/);
  });
});
