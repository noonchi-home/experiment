import { describe, it, expect } from "vitest";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import { rng } from "../scripts/graphdb-bench/rng";
import { arrowKey, DAY_MS, ROOM_PREFIX, type Arrow, type Line } from "../scripts/graphdb-bench/records";
import { simulateDay, newWorld, DEFAULT_HABITS, type DayKind, type DayOut, type TruthRun } from "../scripts/graphdb-bench/life/day";
import { PROF, Sim } from "../scripts/graphdb-bench/life/day-engine";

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
    let robots = 0;
    for (const { out } of SAMPLE) {
      // 앉은 장면(sitting_on/sitting_at)이 열려 있으면 앉아 있는 것으로 본다
      const sitting = new Set<string>();
      let lastSeat: string | null = null;
      for (const l of out.lines) {
        if (l.kind === "scene" && l.subject === "person" && (l.relation === "sitting_on" || l.relation === "sitting_at")) {
          if (l.edge === "start") sitting.add(l.target); else sitting.delete(l.target);
        }
        if (l.kind === "signal" && (l.name === "sat down" || l.name === "left seat")) lastSeat = l.name;
        if (l.kind === "robot") {
          robots++;
          expect(sitting.size, `robot @${l.id} while sitting on ${[...sitting]}`).toBe(0);
          expect(lastSeat, `robot @${l.id}`).toBe("left seat");
        }
      }
    }
    expect(robots).toBeGreaterThan(0);
  });

  it("robot never takes an object out of the person's hand", () => {
    // 사람이 물건을 든 채 타이머가 끝나면: 울림 줄만 남고 로봇 줄은 없으며 활동은 그대로다(사람이 마무리한다)
    const w = newWorld(fullFsm());
    w.version = 7;
    const s = new Sim(w, DEFAULT_HABITS, rng(1), START);
    const obj = "beer_can_1";
    const run = s.start("drinking_beer", obj)!;
    s.pick(obj);
    s.signal("Timeout", obj, "drinking_beer");
    expect(s.lines.some((l) => l.kind === "fire" && l.arrow.startsWith("drinking_beer ongoing|Timeout|"))).toBe(true);
    expect(s.lines.some((l) => l.kind === "robot")).toBe(false);
    expect(s.open("drinking_beer")).toBe(run);
    expect(s.c.holding).toContain(obj);
    // 흉내 낸 날들에서도 로봇 줄의 물건은 그때 사람 손에 없다
    for (const { out } of SAMPLE) {
      const held = new Set<string>();
      for (const l of out.lines) {
        if (l.kind === "scene" && l.subject === "person" && l.relation === "holding") {
          if (l.edge === "start") held.add(l.target); else held.delete(l.target);
        }
        if (l.kind === "robot" && l.object) expect(held.has(l.object), `robot @${l.id} on ${l.object}`).toBe(false);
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
      // 울린 화살표의 출발 상태가 그 순간 활동 상태(켜짐 = ongoing, 꺼짐 = done)와 같다
      const on = new Set<string>();
      for (const l of out.lines) {
        if (l.kind === "activity") { if (l.edge === "start") on.add(l.activity); else on.delete(l.activity); }
        if (l.kind === "fire") {
          const from = l.arrow.split("|")[0];
          const act = from.slice(0, from.lastIndexOf(" "));
          expect(from, `fire @${l.id}`).toBe(`${act} ${on.has(act) ? "ongoing" : "done"}`);
        }
      }
    }
    expect(fires).toBeGreaterThan(0);
  });

  it("a help activity ends only by its finish signal or its robot action", () => {
    for (const { out } of SAMPLE) {
      for (const end of out.lines) {
        if (end.kind !== "activity" || end.edge !== "end") continue;
        const help = helpOf(end.activity);
        if (!help) continue;
        const ok = `${end.activity} ongoing|Timeout|${end.activity} done|${help.action}`;
        // 그 실행 안에서 끝 줄 바로 앞의 마무리 신호 또는 로봇 줄
        const start = out.lines.filter((l) => l.id < end.id && l.kind === "activity" && l.edge === "start" && l.activity === end.activity).at(-1);
        const cause = out.lines.filter((l) => l.id < end.id && (!start || l.id > start.id) &&
          ((l.kind === "signal" && l.name === help.finishSignal) || (l.kind === "robot" && l.arrow.startsWith(`${end.activity} ongoing|`)))).at(-1);
        expect(cause, `${end.activity} end @${end.id}`).toBeDefined();
        if (cause!.kind === "robot") expect(cause!.arrow).toBe(ok);
        // 원인과 끝 줄 사이에 다른 신호가 없다(로봇이 그릇을 여러 개 옮기는 장면 줄은 있을 수 있다)
        expect(out.lines.some((l) => l.id > cause!.id && l.id < end.id && l.kind === "signal"), `${end.activity} end @${end.id}`).toBe(false);
      }
    }
  });

  it("robot moves a movable object to its put-away place (laundry goes to the dryer)", () => {
    let moved = 0;
    for (const { out } of SAMPLE) {
      for (const rl of out.lines) {
        if (rl.kind !== "robot") continue;
        const act = rl.arrow.split(" ")[0];
        const p = PROF[act];
        if (p.fixed || !p.doneTo) continue;
        const near = out.lines.filter((l) => l.id > rl.id && l.id < rl.id + 12);
        const placed = near.find((l) => l.kind === "scene" && l.edge === "start" && l.relation === "placed_at" && l.subject === rl.object);
        expect(placed && placed.kind === "scene" && placed.target, `${rl.action} @${rl.id}`).toBe(p.doneTo);
        moved++;
      }
    }
    expect(moved).toBeGreaterThan(0);
    expect(PROF.doing_laundry.doneTo).toBe("dryer");
    expect(PROF.doing_laundry.fixed).toBeFalsy();
  });

  it("follows a wrong arrow: records fire and robot lines but does not end the activity", () => {
    // 맥주의 Timeout 화살표에 TV 끄기를 잘못 붙이고, TV에 「자리 떠남이면 끝」이라는 잘못된 화살표를 더한다
    const fsm = fullFsm().map((a) => a.from === "drinking_beer ongoing" && a.signal === "Timeout"
      ? { ...a, action: "turn off tv", key: arrowKey({ ...a, action: "turn off tv" }) } : a);
    const wrongTv = { from: "watching_tv ongoing", signal: "left seat", to: "watching_tv done" };
    fsm.push({ ...wrongTv, key: arrowKey(wrongTv), evidence: [] });
    let wrongRobot = 0, wrongFire = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const w = newWorld(fsm);
      const out = simulateDay(START, "weekend", DEFAULT_HABITS, w, rng(seed));
      /** 바로 뒤에 그 활동 끝 줄이 있으면, 그 앞에 사람의 마무리 신호나 그 활동의 올바른 로봇 행동(Timeout)이 먼저 있어야 한다 */
      const endedWithoutFinish = (from: number, act: string, finish: string) => {
        const next = out.lines.filter((x) => x.id > from && x.id <= from + 20);
        const end = next.find((x) => x.kind === "activity" && x.edge === "end" && x.activity === act);
        const right = `${act} ongoing|Timeout|${act} done|${helpOf(act)!.action}`;
        return !!end && !next.some((x) => x.id < end.id && ((x.kind === "signal" && x.name === finish) || (x.kind === "robot" && x.arrow === right)));
      };
      for (const l of out.lines) {
        if (l.kind === "robot" && l.arrow.startsWith("drinking_beer ongoing|Timeout|")) {
          wrongRobot++;
          expect(l.action).toBe("turn off tv");
          expect(endedWithoutFinish(l.id, "drinking_beer", "threw beer can away"), `beer ended by wrong action @${l.id}`).toBe(false);
          expect(endedWithoutFinish(l.id, "watching_tv", "turned off tv"), `tv ended by beer's arrow @${l.id}`).toBe(false);
        }
        if (l.kind === "fire" && l.arrow === arrowKey(wrongTv)) {
          wrongFire++;
          expect(endedWithoutFinish(l.id, "watching_tv", "turned off tv"), `tv ended by wrong fire @${l.id}`).toBe(false);
        }
      }
      // 잘못된 화살표가 있어도 도움 활동의 끝은 마무리 신호나 올바른 로봇 행동으로만 난다
      for (const run of out.truth.runs) if (run.activity === "drinking_beer" && run.end !== null) {
        const before = out.lines.filter((x) => x.t <= run.end! && x.t >= run.start && x.kind === "signal" && x.name === "threw beer can away");
        expect(before.length, `beer @${run.start}`).toBeGreaterThan(0);
      }
    }
    expect(wrongRobot).toBeGreaterThan(0);
    expect(wrongFire).toBeGreaterThan(0);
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
