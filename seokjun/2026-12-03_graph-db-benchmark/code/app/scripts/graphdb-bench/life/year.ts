/**
 * 12달을 하루씩 흉내 내고, 밤마다 그날까지 14일 기록으로 습관 지도 판본을 만든다(설계 6.4절, 이상적 조건 ⑧).
 * - 하루 흉내는 그날 판본의 화살표(world.robotFsm)대로 로봇이 움직인다. 밤 줄은 그날 마지막 시각에 들어간다.
 * - 날 종류(출근·재택·야근·주말·여행·아픈 날), 비, 로봇 충전, 계절, 몇 달에 걸친 습관 변화, 집안일(errands.ts)을 섞는다.
 */
import { DAY_MS, type Line, type Ms } from "../records";
import { rng } from "../rng";
import { DEFAULT_HABITS, newWorld, simulateDay, type DayKind, type Habits, type TruthRun } from "./day";
import { buildNight, NIGHT_WINDOW_MS } from "./nights";
import { errandsFor, type Job } from "./errands";

/** 날마다의 정답(평가용, 저장소에는 넣지 않는다) */
export interface DayPlan {
  day: string; kind: DayKind; rain: boolean; charging: boolean;
  /** 그 주에 도움 활동을 두고 떠날 확률: 바쁜 주에는 어질러 두고, 정리하는 주에는 바로 치운다 */
  leaveBehindP: number;
  errands: string[];
}
export interface YearOut { lines: Line[]; truth: { runs: TruthRun[]; days: DayPlan[] } }

/** 2026-01-01 00:00 서울 시각 */
export const DEFAULT_START: Ms = Date.UTC(2026, 0, 1) - 9 * 3600_000;

/** 서울 날짜 */
export function seoulDate(t: Ms): { iso: string; month: number; dom: number; dow: number } {
  const d = new Date(t + 9 * 3600_000);
  return { iso: d.toISOString().slice(0, 10), month: d.getUTCMonth() + 1, dom: d.getUTCDate(), dow: d.getUTCDay() };
}

// ── 날 짜기 (제 판단) ──
/** 달별 비 올 확률: 장마(7월)가 가장 높다 */
const RAIN = [0, 0.1, 0.1, 0.12, 0.12, 0.15, 0.3, 0.5, 0.3, 0.15, 0.1, 0.12, 0.1];
/** 사흘 여행이 시작될 수 있는 날 범위(시작에서 며칠째): 봄, 여름휴가, 가을 */
const TRIPS: [number, number][] = [[70, 110], [190, 230], [280, 320]];
const P = { remote: 0.25, late: 0.08, sick: 0.015, charging: 0.06 };
/** 주마다 고르는 두고 떠날 확률(제 판단). 14일 창에서 도움 화살표가 생겼다 빠졌다 한다 */
const LEAVE_BEHIND = [0.2, 0.4, 0.6];

function planYear(seed: number, days: number, start: Ms): DayPlan[] {
  const r = rng(seed);
  const away = new Set<number>();
  for (const [lo, hi] of TRIPS) {
    const s = r.int(lo, hi);
    for (let k = 0; k < 3; k++) if (s + k < days) away.add(s + k);
  }
  const plan: DayPlan[] = [];
  let leaveBehindP = DEFAULT_HABITS.leaveBehindP;
  for (let i = 0; i < days; i++) {
    if (i % 7 === 0) leaveBehindP = r.pick(LEAVE_BEHIND);
    const d = seoulDate(start + i * DAY_MS);
    let kind: DayKind = d.dow === 0 || d.dow === 6 ? "weekend" : r.chance(P.remote) ? "remote" : r.chance(P.late) ? "late" : "workday";
    if (r.chance(P.sick)) kind = "sick";
    if (away.has(i)) kind = "away";
    plan.push({ day: d.iso, kind, rain: r.chance(RAIN[d.month]), charging: i > 0 && r.chance(P.charging), leaveBehindP, errands: [] });
  }
  return plan;
}

/** 그날 습관: 기본 습관에 몇 달에 걸친 변화, 계절, 비를 더한다(제 판단) */
export function habitsFor(t: Ms, rain: boolean, leaveBehindP = DEFAULT_HABITS.leaveBehindP): Habits {
  const { month: m, dom } = seoulDate(t);
  const x = { ...DEFAULT_HABITS.perDay };
  // 4달째부터 TV 대신 휴대폰, 6달째(6월 10일)부터 커피 끊음, 8달째부터 운동 시작
  if (m >= 4) { x.watching_tv *= 0.1; x.using_phone *= 1.8; }
  if (m > 6 || (m === 6 && dom >= 10)) x.drinking_coffee = 0;
  x.exercising = m >= 8 ? 1 : 0;
  // 여름엔 찬물과 에어컨, 겨울엔 차
  const summer = m >= 6 && m <= 8, winter = m === 12 || m <= 2;
  x.cooling_down = summer ? 1.2 : m === 5 || m === 9 ? 0.3 : 0;
  if (summer) { x.drinking *= 1.4; x.drinking_tea *= 0.3; }
  if (winter) { x.drinking_tea *= 2; x.drinking *= 0.8; }
  // 비 오는 날은 집에 오래 있고 안에서 지낸다
  if (rain) {
    x.reading *= 1.5; x.gaming *= 1.5; x.napping *= 2; x.drinking_tea *= 1.5;
    x.watering_plants = 0; x.sitting_on_balcony = 0;
  }
  return { ...DEFAULT_HABITS, perDay: x, leaveBehindP, goOutP: rain ? 0.15 : 0.5 };
}

export function simulateYear(seed: number, days: number, start: Ms = DEFAULT_START): YearOut {
  const plan = planYear(seed, days, start);
  const world = newWorld([]);
  const lines: Line[] = [];
  const runs: TruthRun[] = [];
  let pending: Job[] = [];
  let from = 0; // 밤 창의 첫 줄 위치
  for (let i = 0; i < days; i++) {
    const p = plan[i];
    const day0 = start + i * DAY_MS;
    pending = [...pending.filter((j) => j.last === undefined || j.last > i), ...errandsFor(i, p.day, plan)];
    // 집에서 쉬는 날에만 집안일을 한다. 못 한 일은 다음 날로 미룬다.
    const jobs = p.kind === "away" || p.kind === "sick" ? [] : pending;
    const done = new Set<Job>();
    const errand = jobs.length ? (s: Parameters<Job["run"]>[0]) => { for (const j of jobs) if (j.run(s)) done.add(j); } : undefined;
    // 로봇 충전: 그날은 지도를 쓰지 않고, 걸려 있던 타이머도 사라진다
    const arrows = world.robotFsm;
    if (p.charging) { world.robotFsm = []; world.carry.timers = []; }
    const out = simulateDay(day0, p.kind, habitsFor(day0, p.rain, p.leaveBehindP), world, rng((seed * 100_003 + i * 7_919 + 1) >>> 0), errand);
    world.robotFsm = arrows;
    p.errands = [...done].map((j) => j.name);
    pending = pending.filter((j) => !done.has(j));
    for (const l of out.lines) lines.push(l);
    runs.push(...out.truth.runs);

    // 밤: 그날 마지막 시각에 지난 14일 기록으로 다음 판본을 만든다
    const t = world.carry.t;
    while (from < lines.length && lines[from].t <= t - NIGHT_WINDOW_MS) from++;
    const night = buildNight(world.version + 1, p.day, lines.slice(from), world.robotFsm);
    night.id = world.nextLineId++;
    night.t = Math.round(t);
    lines.push(night);
    world.robotFsm = night.arrows;
    world.version = night.version;
  }
  return { lines, truth: { runs, days: plan } };
}
