import { describe, it, expect, beforeAll } from "vitest";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import { DAY_MS, ROOM_PREFIX, type Line } from "../scripts/graphdb-bench/records";
import { simulateYear, DEFAULT_START, type YearOut } from "../scripts/graphdb-bench/life/year";
import { NIGHT_RULE } from "../scripts/graphdb-bench/life/nights";

const START = Date.UTC(2026, 0, 1) - 9 * 3600_000; // 2026-01-01 00:00 서울 시각
const DAYS = 365;
type Night = Extract<Line, { kind: "night" }>;

let Y: YearOut;
let nights: Night[];
beforeAll(() => {
  Y = simulateYear(1, DAYS, START);
  nights = Y.lines.filter((l): l is Night => l.kind === "night");
}, 600_000);

/** 서울 시각의 달(1~12) */
const monthOf = (t: number): number => new Date(t + 9 * 3600_000).getUTCMonth() + 1;
const nightMonth = (n: Night): number => Number(n.day.slice(5, 7));
const HELP = new Map(CATALOG.activities.filter((a) => a.help).map((a) => [a.name, a.help!]));
const helpKey = (act: string): string => `${act} ongoing|Timeout|${act} done|${HELP.get(act)!.action}`;

/** 시각 t에 쓰이는 판본: t 이전의 마지막 밤 줄(없으면 null = 판본 0) */
function versionAt(t: number): Night | null {
  let lo = 0, hi = nights.length - 1, ans: Night | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (nights[mid].t <= t) { ans = nights[mid]; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

/** 날마다 낮 12시에 놓임·칸 관계를 되짚어 본다. f(물건 → 놓인 칸, 칸 → 바깥 칸) */
function noonSamples(f: (placed: Map<string, string>, inside: Map<string, string>, day: number) => void): void {
  const placed = new Map<string, string>(), inside = new Map<string, string>();
  let i = 0;
  for (let d = 0; d < DAYS; d++) {
    const noon = START + d * DAY_MS + 12 * 3600_000;
    for (; i < Y.lines.length && Y.lines[i].t <= noon; i++) {
      const l = Y.lines[i];
      if (l.kind === "scene" && l.relation === "placed_at") { if (l.edge === "start") placed.set(l.subject, l.target); else placed.delete(l.subject); }
      if (l.kind === "container") { if (l.edge === "start") inside.set(l.inner, l.outer); else inside.delete(l.inner); }
    }
    f(placed, inside, d);
  }
}

/** 칸 사슬 길이(방까지 간 것만). 방에 닿지 않으면 null */
function depth(cont: string, inside: Map<string, string>): number | null {
  let x: string | undefined = cont, n = 0;
  while (x && !x.startsWith(ROOM_PREFIX) && n < 20) { n++; x = inside.get(x); }
  return x?.startsWith(ROOM_PREFIX) ? n : null;
}

describe("graphdb-bench 12달 흉내", () => {
  it("averages 1,000–3,000 lines per day", () => {
    const avg = Y.lines.length / DAYS;
    expect(avg).toBeGreaterThanOrEqual(1000);
    expect(avg).toBeLessThanOrEqual(3000);
  });

  it("keeps ids consecutive and times in order across the year", () => {
    Y.lines.forEach((l, i) => {
      if (i === 0) return;
      if (l.id !== Y.lines[i - 1].id + 1 || l.t < Y.lines[i - 1].t) expect.fail(`line ${l.id} @${i}`);
    });
    expect(DEFAULT_START).toBe(START);
  });

  it("uses integer milliseconds for every time", () => {
    for (const l of Y.lines) if (!Number.isInteger(l.t)) expect.fail(`line ${l.id} t ${l.t}`);
    for (const r of Y.truth.runs) {
      if (!Number.isInteger(r.start) || (r.end !== null && !Number.isInteger(r.end))) expect.fail(`run ${r.activity} ${r.start}`);
    }
  });

  it("is deterministic for the same seed", () => {
    const a = simulateYear(3, 10, START), b = simulateYear(3, 10, START), c = simulateYear(4, 10, START);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(JSON.stringify(a.lines)).not.toBe(JSON.stringify(c.lines));
  }, 120_000);

  it("night version increases by one each day and keeps a dropped list", () => {
    expect(nights).toHaveLength(DAYS);
    nights.forEach((n, i) => {
      expect(n.version).toBe(i + 1);
      expect(Array.isArray(n.dropped)).toBe(true);
      const prev = i === 0 ? new Set<string>() : new Set(nights[i - 1].arrows.map((a) => a.key));
      const now = new Set(n.arrows.map((a) => a.key));
      // 빠진 것 = 앞 판본에 있고 이 판본에 없는 것. 타이머·도움 화살표는 남은 근거가 최소 횟수보다 적다
      // (상태가 바뀐 이동 화살표는 비율(MIN_SHARE) 때문에 빠질 수도 있다)
      expect(new Set(n.dropped.map((d) => d.key))).toEqual(new Set([...prev].filter((k) => !now.has(k))));
      for (const d of n.dropped) {
        if (!d.key.endsWith("|")) expect(d.evidence.length, d.key).toBeLessThan(NIGHT_RULE.minCount);
        for (const e of d.evidence) expect(e).toBeLessThan(n.id);
      }
      // 화살표 근거: 최소 횟수 이상, 그 밤 이전 14일 안의 줄
      for (const a of n.arrows) {
        expect(a.evidence.length, a.key).toBeGreaterThanOrEqual(NIGHT_RULE.minCount);
        expect(Math.min(...a.evidence)).toBeLessThan(n.id);
      }
    });
    expect(nights.filter((n) => n.dropped.length > 0).length).toBeGreaterThan(50);
    // 근거 줄은 그 밤의 14일 창 안에 있다(몇 개만 골라 본다)
    const byId = new Map(Y.lines.map((l) => [l.id, l]));
    for (const n of nights.filter((_, i) => i % 30 === 29)) {
      for (const a of n.arrows) for (const e of a.evidence) {
        const l = byId.get(e)!;
        expect(l.t).toBeGreaterThan(n.t - NIGHT_RULE.windowDays * DAY_MS);
        expect(l.t).toBeLessThanOrEqual(n.t);
      }
    }
    // 낮의 울림 줄은 그 전날 밤 판본 번호를 단다
    for (const l of Y.lines) if (l.kind === "fire") { if (l.version !== (versionAt(l.t)?.version ?? 0)) expect.fail(`fire ${l.id} v${l.version}`); }
  });

  it("habit drift drops and adds arrows across versions", () => {
    const has = (n: Night, act: string) => n.arrows.some((a) => a.key.includes(`${act} `));
    const inMonths = (ms: number[]) => nights.filter((n) => ms.includes(nightMonth(n)));
    const count = (ns: Night[], act: string) => ns.reduce((s, n) => s + n.arrows.filter((a) => a.key.startsWith(`${act} `)).length, 0) / ns.length;
    // 4달째부터 TV 대신 휴대폰: TV 화살표와 그 근거가 줄고, 휴대폰 근거가 는다
    const ev = (ns: Night[], key: string) => ns.reduce((s, n) => s + (n.arrows.find((a) => a.key === key)?.evidence.length ?? 0), 0) / ns.length;
    const tv = "watching_tv done|watching_tv started|watching_tv ongoing|", phone = "using_phone done|using_phone started|using_phone ongoing|";
    expect(count(inMonths([2, 3]), "watching_tv")).toBeGreaterThan(count(inMonths([5, 6]), "watching_tv"));
    expect(ev(inMonths([2, 3]), tv)).toBeGreaterThan(2 * ev(inMonths([5, 6]), tv));
    expect(ev(inMonths([5, 6]), phone)).toBeGreaterThan(1.3 * ev(inMonths([2, 3]), phone));
    // 6달째 커피 끊음: 5달째에는 커피 화살표가 늘 있고, 8달째부터는 없다. 6~7달째 밤에 빠진다
    expect(inMonths([5]).every((n) => has(n, "drinking_coffee"))).toBe(true);
    expect(inMonths([8, 9, 10, 11, 12]).some((n) => has(n, "drinking_coffee"))).toBe(false);
    expect(inMonths([6, 7]).some((n) => n.dropped.some((d) => d.key.includes("drinking_coffee ")))).toBe(true);
    // 8달째 운동 시작: 그 전에는 운동 화살표가 없고, 9달째부터는 대부분의 판본에 있다
    expect(inMonths([1, 2, 3, 4, 5, 6, 7]).some((n) => has(n, "exercising"))).toBe(false);
    const late = inMonths([9, 10, 11, 12]);
    expect(late.filter((n) => n.arrows.some((a) => a.key === "exercising done|exercising started|exercising ongoing|")).length / late.length).toBeGreaterThan(0.8);
  });

  it("has ≥30 objects at each nesting depth 1..6", () => {
    // 날마다 낮 12시의 (물건, 날) 표본을 칸 사슬 길이별로 센다
    const byDepth = new Map<number, number>(), objs = new Map<number, Set<string>>();
    noonSamples((placed, inside) => {
      for (const [o, c] of placed) {
        const n = depth(c, inside);
        if (n === null) continue;
        byDepth.set(n, (byDepth.get(n) ?? 0) + 1);
        objs.set(n, (objs.get(n) ?? new Set()).add(o));
      }
    });
    for (let k = 1; k <= 6; k++) expect(byDepth.get(k) ?? 0, `depth ${k}`).toBeGreaterThanOrEqual(30);
    expect(objs.get(6)!.size).toBeGreaterThanOrEqual(2);
  });

  it("has ≥30 missed helps for each drop distance 2..6", () => {
    // 놓친 도움(질문 E): 사람의 마무리 신호 줄. 그 활동이 시작된 뒤 같은 물건에 그 도움 행동을 한 로봇 줄이 없다.
    // 그 시각 판본에 도움 화살표가 없으면, 그 key를 뺀 가장 최근 판본까지의 거리(질문 G의 hops)를 센다.
    const finishAct = new Map(CATALOG.finishing.map((f) => [f.signal, f]));
    const startAt = new Map<string, number>(), robotAt = new Map<string, number>();
    const hops = new Map<number, number>();
    let missed = 0;
    for (const l of Y.lines) {
      if (l.kind === "activity" && l.edge === "start") startAt.set(l.activity, l.t);
      if (l.kind === "robot" && l.object) robotAt.set(`${l.action}|${l.object}`, l.t);
      if (l.kind !== "signal" || !finishAct.has(l.name)) continue;
      const f = finishAct.get(l.name)!;
      const helped = robotAt.get(`${f.action}|${l.object}`);
      if (helped !== undefined && helped >= (startAt.get(f.activity) ?? 0)) continue;
      missed++;
      const v = versionAt(l.t);
      if (!v || v.arrows.some((a) => a.key === helpKey(f.activity))) continue;
      for (let i = v.version - 1; i >= 0; i--) {
        if (!nights[i].dropped.some((d) => d.key === helpKey(f.activity))) continue;
        const h = v.version - nights[i].version;
        hops.set(h, (hops.get(h) ?? 0) + 1);
        break;
      }
    }
    expect(missed).toBeGreaterThan(1000);
    for (let h = 2; h <= 6; h++) expect(hops.get(h) ?? 0, `hops ${h}`).toBeGreaterThanOrEqual(30);
  });

  it("has false fires from learned arrows (question F)", () => {
    // 헛울림: 울림 뒤 처음 나오는 활동 줄의 상태가 화살표 도착 상태가 아니다(출발 ≠ 도착인 화살표만)
    let fires = 0, falseFires = 0;
    const versions = new Set<number>(), keys = new Set<string>();
    let next: Line | undefined;
    for (let i = Y.lines.length - 1; i >= 0; i--) {
      const l = Y.lines[i];
      if (l.kind === "activity") { next = l; continue; }
      if (l.kind !== "fire") continue;
      const [from, , to] = l.arrow.split("|");
      if (from === to || !next || next.kind !== "activity") continue;
      fires++;
      if (`${next.activity} ${next.edge === "start" ? "ongoing" : "done"}` !== to) { falseFires++; versions.add(l.version); keys.add(l.arrow); }
    }
    expect(fires).toBeGreaterThan(falseFires);
    expect(falseFires).toBeGreaterThan(1000);
    expect(versions.size).toBeGreaterThan(200);
    expect(keys.size).toBeGreaterThan(20);
  });

  it("moves the sofa in month 7 and has paired objects", () => {
    const sofa = Y.lines.filter((l): l is Extract<Line, { kind: "container" }> => l.kind === "container" && l.inner === "sofa");
    const moved = sofa.filter((l) => l.edge === "start" && monthOf(l.t) === 7);
    expect(moved).toHaveLength(1);
    expect(moved[0].outer).not.toBe(`${ROOM_PREFIX}living_room`);
    expect(sofa.some((l) => l.edge === "end" && l.outer === `${ROOM_PREFIX}living_room` && monthOf(l.t) === 7)).toBe(true);
    // 리모컨과 안경, 열쇠와 지갑은 같은 칸에 자주 있다
    let rg = 0, kw = 0, rb = 0;
    noonSamples((placed) => {
      if (placed.get("remote_1") && placed.get("remote_1") === placed.get("glasses_1")) rg++;
      if (placed.get("keys_1") && placed.get("keys_1") === placed.get("wallet_1")) kw++;
      if (placed.get("remote_1") && placed.get("remote_1") === placed.get("book_1")) rb++;
    });
    expect(rg / DAYS).toBeGreaterThan(0.4);
    expect(kw / DAYS).toBeGreaterThan(0.4);
    expect(rg).toBeGreaterThan(2 * rb);
  });

  it("buys and breaks cups", () => {
    const placedStarts = (o: string) => Y.lines.filter((l) => l.kind === "scene" && l.relation === "placed_at" && l.edge === "start" && l.subject === o);
    // 새로 산 컵: 처음 놓인 줄이 1월이 아니다
    const bought = CATALOG.objects.filter((o) => ["glass", "mug"].includes(o.kind)).map((o) => placedStarts(o.id)[0]).filter((l) => l && monthOf(l.t) > 1);
    expect(bought.length).toBeGreaterThanOrEqual(2);
    // 깨진 컵: 쓰레기통에 들어간 뒤 다시 쓰이지 않는다
    const broken = CATALOG.objects.filter((o) => ["glass", "mug", "teacup"].includes(o.kind)).filter((o) => placedStarts(o.id).at(-1)?.kind === "scene" && (placedStarts(o.id).at(-1) as Extract<Line, { kind: "scene" }>).target === "trash_bin");
    expect(broken.length).toBeGreaterThanOrEqual(2);
  });

  it("has away, sick and robot-charging days", () => {
    const days = Y.truth.days;
    expect(days).toHaveLength(DAYS);
    // 사흘 여행: away가 사흘 이어진 묶음이 있고, 둘째·셋째 날에는 사람 줄이 없다
    const trips = days.map((d, i) => (d.kind === "away" && days[i + 1]?.kind === "away" && days[i + 2]?.kind === "away" && days[i - 1]?.kind !== "away" ? i : -1)).filter((i) => i >= 0);
    expect(trips.length).toBeGreaterThanOrEqual(2);
    for (const i of trips) {
      const empty = Y.lines.filter((l) => l.t >= START + (i + 1) * DAY_MS && l.t < START + (i + 3) * DAY_MS && l.kind === "scene" && l.subject === "person");
      expect(empty).toHaveLength(0);
    }
    expect(days.filter((d) => d.kind === "sick").length).toBeGreaterThanOrEqual(3);
    expect(days.filter((d) => d.kind === "late").length).toBeGreaterThanOrEqual(5);
    expect(days.filter((d) => d.kind === "remote").length).toBeGreaterThanOrEqual(30);
    expect(days.filter((d) => d.rain).length).toBeGreaterThanOrEqual(30);
    // 충전하는 날: 로봇 줄과 울림 줄이 없다
    const charging = days.map((d, i) => (d.charging ? i : -1)).filter((i) => i >= 0);
    expect(charging.length).toBeGreaterThanOrEqual(10);
    for (const i of charging) {
      // 그날 = 전날 밤 줄 뒤부터 그날 밤 줄까지(자정을 조금 넘긴 전날 줄은 빼고 본다)
      const from = i === 0 ? START : nights[i - 1].t;
      const robot = Y.lines.filter((l) => l.t > from && l.t < nights[i].t && (l.kind === "robot" || l.kind === "fire"));
      expect(robot, days[i].day).toHaveLength(0);
    }
  });
});
