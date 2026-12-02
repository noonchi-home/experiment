import { describe, it, expect } from "vitest";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import { rng } from "../scripts/graphdb-bench/rng";
import { arrowKey, DAY_MS, ROOM_PREFIX, type Arrow, type Line } from "../scripts/graphdb-bench/records";
import { simulateDay, newWorld, DEFAULT_HABITS, type DayKind, type DayOut, type TruthRun } from "../scripts/graphdb-bench/life/day";
import { PROF } from "../scripts/graphdb-bench/life/day-engine";

const START = Date.UTC(2026, 0, 5) - 9 * 3600_000; // 2026-01-05(월) 00:00 서울 시각
const TIMER: Record<string, number> = Object.fromEntries(CATALOG.activities.filter((a) => a.help).map((a) => [a.name, a.help!.timerSec]));

/** 도움 있는 활동마다 정답 지도 모양의 화살표 6개(answer-days.md FSM 1~3과 같은 뼈대). */
function fullFsm(): Arrow[] {
  return CATALOG.activities.filter((a) => a.help).flatMap((a) => {
    const on = `${a.name} ongoing`, done = `${a.name} done`, T = a.help!.timerSec;
    const raw: Omit<Arrow, "key" | "evidence">[] = [
      { from: done, signal: a.startSignal, to: on },
      { from: on, signal: "left seat", to: on, action: "Start_Timer", timerSec: T },
      { from: on, signal: "sat down", to: on, action: "Stop_Timer" },
      { from: on, signal: "person appeared", to: on, action: "Stop_Timer" },
      { from: on, signal: a.help!.finishSignal, to: done },
      { from: on, signal: "Timeout", to: done, action: a.help!.action, timerSec: T },
    ];
    return raw.map((x) => ({ ...x, key: arrowKey(x), evidence: [] }));
  });
}

function day(kind: DayKind, seed: number): DayOut {
  const w = newWorld(fullFsm());
  w.version = 7;
  return simulateDay(START, kind, DEFAULT_HABITS, w, rng(seed));
}

const KINDS: DayKind[] = ["workday", "remote", "weekend"];
const SAMPLE: { kind: DayKind; seed: number; out: DayOut }[] = KINDS.flatMap((kind) => [1, 2, 3, 4, 5].map((seed) => ({ kind, seed, out: day(kind, seed) })));

const sig = (ls: Line[], name: string) => ls.filter((l): l is Extract<Line, { kind: "signal" }> => l.kind === "signal" && l.name === name);
const helpOf = (name: string) => CATALOG.activities.find((a) => a.name === name)?.help;

describe("graphdb-bench 하루 흉내", () => {
  it("emits 1,000–3,000 lines on a normal day", () => {
    for (const s of SAMPLE) {
      expect(s.out.lines.length, `${s.kind} seed ${s.seed}`).toBeGreaterThanOrEqual(1000);
      expect(s.out.lines.length, `${s.kind} seed ${s.seed}`).toBeLessThanOrEqual(3000);
    }
  });

  it("is deterministic for the same seed", () => {
    expect(JSON.stringify(day("weekend", 3))).toBe(JSON.stringify(day("weekend", 3)));
    expect(JSON.stringify(day("weekend", 3))).not.toBe(JSON.stringify(day("weekend", 4)));
  });

  it("keeps ids consecutive and times in order", () => {
    for (const { out } of SAMPLE) {
      out.lines.forEach((l, i) => {
        if (i === 0) return;
        expect(l.id).toBe(out.lines[i - 1].id + 1);
        expect(l.t).toBeGreaterThanOrEqual(out.lines[i - 1].t);
      });
    }
  });

  it("an activity is never active twice at once", () => {
    for (const { out } of SAMPLE) {
      const open = new Set<string>();
      for (const l of out.lines) {
        if (l.kind !== "activity") continue;
        if (l.edge === "start") { expect(open.has(l.activity), `${l.activity} @${l.id}`).toBe(false); open.add(l.activity); }
        else { expect(open.has(l.activity), `${l.activity} end without start @${l.id}`).toBe(true); open.delete(l.activity); }
      }
    }
  });

  it("stopping always passes through done", () => {
    let switched = 0;
    for (const { out } of SAMPLE) {
      for (const run of out.truth.runs) {
        if (run.end === null) continue;
        const end = out.lines.find((l) => l.kind === "activity" && l.edge === "end" && l.activity === run.activity && l.t === run.end);
        expect(end, `${run.activity} ${run.how}`).toBeDefined();
        if (run.how === "switched") {
          switched++;
          const def = CATALOG.activities.find((a) => a.name === run.activity)!;
          const before = out.lines.filter((l) => l.id < end!.id).at(-1)!;
          // 바로 앞 몇 줄 안에 멈춤 신호가 있다
          const near = out.lines.filter((l) => l.id < end!.id && l.id >= end!.id - 8);
          expect(near.some((l) => l.kind === "signal" && l.name === def.stopSignal), `${run.activity} before ${before.id}`).toBe(true);
        }
      }
    }
    expect(switched).toBeGreaterThan(0);
  });

  it("ongoing→ongoing keeps the first activity on", () => {
    let overlap = 0, tvEndsFirst = 0;
    for (const { out } of SAMPLE) {
      const tvs = out.truth.runs.filter((r) => r.activity === "watching_tv");
      const beers = out.truth.runs.filter((r) => r.activity === "drinking_beer");
      for (const tv of tvs) for (const b of beers) {
        const tvEnd = tv.end ?? Infinity, bEnd = b.end ?? Infinity;
        if (tv.start < b.start && b.start < tvEnd) {
          overlap++;
          if (tvEnd < bEnd) tvEndsFirst++;
          // 그사이 두 활동 모두 열려 있다: 맥주 시작 줄 시각에 TV 끝 줄이 아직 없다
          const tvEndLine = out.lines.find((l) => l.kind === "activity" && l.edge === "end" && l.activity === "watching_tv" && l.t >= tv.start);
          expect(tvEndLine === undefined || tvEndLine.t > b.start).toBe(true);
        }
      }
    }
    expect(overlap).toBeGreaterThan(0);
    expect(tvEndsFirst).toBeGreaterThan(0);
  });

  it("left-behind help activity gets a robot action after its timer", () => {
    let robots = 0, checked = 0;
    for (const { out } of SAMPLE) {
      const robotLines = out.lines.filter((l): l is Extract<Line, { kind: "robot" }> => l.kind === "robot");
      for (const rl of robotLines) {
        robots++;
        const activity = rl.arrow.split(" ")[0];
        const help = helpOf(activity)!;
        expect(rl.action).toBe(help.action);
        expect(rl.arrow).toBe(`${activity} ongoing|Timeout|${activity} done|${help.action}`);
        const ls = sig(out.lines, "left seat").filter((l) => l.t <= rl.t).at(-1)!;
        expect(rl.t - ls.t).toBe(TIMER[activity] * 1000);
        const run = out.truth.runs.find((r) => r.activity === activity && r.start <= rl.t && (r.end === null || r.end >= rl.t))!;
        expect(run.how).toBe("left");
      }
      // 두고 떠난 도움 활동: 마지막 자리 떠남 뒤 타이머 동안 앉거나 나타나지 않았고 그때까지 안 끝났으면 그 시각에 로봇 줄이 있다
      for (const run of out.truth.runs) {
        if (run.how !== "left" || run.end === null || !helpOf(run.activity)) continue;
        const T = TIMER[run.activity] * 1000;
        const ls = sig(out.lines, "left seat").filter((l) => l.t >= run.start && l.t <= run.end!).at(-1);
        if (!ls || ls.t + T > run.end) continue;
        const broke = out.lines.some((l) => l.kind === "signal" && (l.name === "sat down" || l.name === "person appeared") && l.t > ls.t && l.t <= ls.t + T);
        if (broke) continue;
        checked++;
        expect(robotLines.some((l) => l.t === ls.t + T && l.arrow.startsWith(`${run.activity} ongoing|Timeout|`)), `${run.activity} @${run.start}`).toBe(true);
      }
    }
    expect(robots).toBeGreaterThan(0);
    expect(checked).toBeGreaterThan(0);
  });

  it("robot does nothing while the person sits", () => {
    for (const { out } of SAMPLE) {
      for (const rl of out.lines.filter((l) => l.kind === "robot")) {
        const last = out.lines.filter((l) => l.t <= rl.t && l.id < rl.id && l.kind === "signal" && (l.name === "sat down" || l.name === "left seat")).at(-1);
        expect(last && last.kind === "signal" && last.name, `robot @${rl.id}`).toBe("left seat");
      }
    }
  });

  it("fire lines point at an existing arrow and a cause line", () => {
    const keys = new Set(fullFsm().map((a) => a.key));
    let fires = 0;
    for (const { out } of SAMPLE) {
      const byId = new Map(out.lines.map((l) => [l.id, l]));
      for (const f of out.lines) {
        if (f.kind !== "fire") continue;
        fires++;
        expect(keys.has(f.arrow)).toBe(true);
        expect(f.version).toBe(7);
        const cause = byId.get(f.cause);
        expect(cause?.kind).toBe("signal");
        expect(cause && cause.kind === "signal" && cause.name).toBe(f.signal);
        expect(cause!.id).toBeLessThan(f.id);
        expect(f.arrow.split("|")[1]).toBe(f.signal);
      }
    }
    expect(fires).toBeGreaterThan(0);
  });

  it("robot and signal objects are known objects; scene names are known", () => {
    const objects = new Set(CATALOG.objects.map((o) => o.id));
    const places = new Set([...CATALOG.containers.map((c) => c.id), ...CATALOG.rooms.map((r) => ROOM_PREFIX + r), "person", "robot"]);
    for (const { out } of SAMPLE) {
      for (const l of out.lines) {
        if ((l.kind === "robot" || l.kind === "signal") && l.object !== undefined) expect(objects.has(l.object), l.object).toBe(true);
        if (l.kind === "scene") {
          expect(objects.has(l.subject) || places.has(l.subject), l.subject).toBe(true);
          expect(objects.has(l.target) || places.has(l.target), l.target).toBe(true);
        }
      }
    }
  });

  it("every help activity has a catalog object kind", () => {
    const kinds = new Set(CATALOG.objects.map((o) => o.kind));
    for (const a of CATALOG.activities.filter((x) => x.help)) {
      expect(PROF[a.name].obj, a.name).toBeDefined();
      expect(kinds.has(PROF[a.name].obj!), a.name).toBe(true);
    }
  });

  it("every finish signal line and robot line carries a known object of that activity", () => {
    const kindOf = new Map(CATALOG.objects.map((o) => [o.id, o.kind]));
    const byFinish = new Map(CATALOG.activities.filter((a) => a.help).map((a) => [a.help!.finishSignal, a.name]));
    const seen = new Set<string>();
    for (const { out } of SAMPLE) {
      for (const l of out.lines) {
        if (l.kind === "signal" && byFinish.has(l.name)) {
          const act = byFinish.get(l.name)!;
          seen.add(act);
          expect(l.object, l.name).toBeDefined();
          expect(kindOf.get(l.object!), `${l.name} ${l.object}`).toBe(PROF[act].obj);
        }
        if (l.kind === "robot") {
          const act = l.arrow.split(" ")[0];
          expect(l.object, l.arrow).toBeDefined();
          expect(kindOf.get(l.object!), `${l.arrow} ${l.object}`).toBe(PROF[act].obj);
        }
      }
    }
    expect(seen.size).toBeGreaterThanOrEqual(15);
  });

  it("never picks a thrown-away object back out of the trash bin", () => {
    for (const { out } of SAMPLE) {
      const lastPlace = new Map<string, string>();
      for (const l of out.lines) {
        if (l.kind !== "scene") continue;
        if (l.relation === "placed_at" && l.edge === "end") lastPlace.set(l.subject, l.target);
        if (l.relation === "placed_at" && l.edge === "start") lastPlace.delete(l.subject);
        if (l.relation === "holding" && l.edge === "start" && l.subject === "person") expect(lastPlace.get(l.target), `${l.target} @${l.id}`).not.toBe("trash_bin");
      }
    }
  });

  it("does not emit [ongoing] repeats and keeps still periods quiet", () => {
    for (const { out } of SAMPLE) {
      // 같은 장면 사실이 열린 채로 또 start 되지 않는다
      const open = new Set<string>();
      for (const l of out.lines) {
        if (l.kind !== "scene") continue;
        const k = `${l.subject}|${l.relation}|${l.target}`;
        if (l.edge === "start") { expect(open.has(k), k).toBe(false); open.add(k); } else open.delete(k);
      }
      // 자는 시간(새벽 1~5시)에는 줄이 거의 없다
      const night = out.lines.filter((l) => l.t >= START + 3600_000 && l.t < START + 5 * 3600_000);
      expect(night.length).toBeLessThan(30);
    }
  });

  it("carries a sleep across midnight and closes the same truth run next day", () => {
    const w = newWorld(fullFsm());
    const r = rng(11);
    const d1 = simulateDay(START, "workday", DEFAULT_HABITS, w, r);
    const sleep = d1.truth.runs.filter((x: TruthRun) => x.activity === "sleeping").at(-1)!;
    expect(sleep.end).toBeNull();
    const d2 = simulateDay(START + DAY_MS, "workday", DEFAULT_HABITS, w, r);
    expect(sleep.end).not.toBeNull();
    expect(sleep.end!).toBeGreaterThan(START + DAY_MS);
    expect(sleep.how).toBe("finished");
    expect(d2.lines[0].id).toBe(d1.lines.at(-1)!.id + 1);
    expect(d2.lines.some((l) => l.kind === "activity" && l.edge === "end" && l.activity === "sleeping")).toBe(true);
  });

  it("replaying placed_at and container lines gives the world's maps; scene ends match starts", () => {
    const w = newWorld(fullFsm());
    const r = rng(5);
    const kinds: DayKind[] = ["workday", "workday", "remote", "late", "weekend", "weekend", "sick", "away", "away", "away", "workday"];
    const all: Line[] = [];
    kinds.forEach((k, i) => all.push(...simulateDay(START + i * DAY_MS, k, DEFAULT_HABITS, w, r).lines));
    const placed = new Map<string, string>(), inside = new Map<string, string>(), open = new Set<string>(), acts = new Set<string>();
    all.forEach((l, i) => {
      if (i > 0) { expect(l.id).toBe(all[i - 1].id + 1); expect(l.t).toBeGreaterThanOrEqual(all[i - 1].t); }
      if (l.kind === "scene") {
        const k = `${l.subject}|${l.relation}|${l.target}`;
        if (l.edge === "start") { expect(open.has(k), k).toBe(false); open.add(k); } else { expect(open.has(k), `end without start ${k} @${l.id}`).toBe(true); open.delete(k); }
        if (l.relation === "placed_at") { if (l.edge === "start") { expect(placed.has(l.subject), l.subject).toBe(false); placed.set(l.subject, l.target); } else placed.delete(l.subject); }
      }
      if (l.kind === "container") { if (l.edge === "start") inside.set(l.inner, l.outer); else { expect(inside.get(l.inner)).toBe(l.outer); inside.delete(l.inner); } }
      if (l.kind === "activity") {
        if (l.edge === "start") { expect(acts.has(l.activity)).toBe(false); acts.add(l.activity); } else { expect(acts.has(l.activity)).toBe(true); acts.delete(l.activity); }
      }
    });
    expect(placed).toEqual(new Map([...w.placed].filter(([o]) => !w.carry.holding.includes(o))));
    expect(inside).toEqual(w.inside);
    expect(new Set(w.carry.open.map((x) => x.name))).toEqual(acts);
    // 여행 중(빈집)인 날은 줄이 거의 없다
    const awayDay = all.filter((l) => l.t >= START + 8 * DAY_MS && l.t < START + 9 * DAY_MS);
    expect(awayDay.length).toBeLessThan(50);
  });

  it("an empty robot map means no robot lines and no fires", () => {
    const out = simulateDay(START, "weekend", DEFAULT_HABITS, newWorld([]), rng(2));
    expect(out.lines.some((l) => l.kind === "robot" || l.kind === "fire")).toBe(false);
  });
});
