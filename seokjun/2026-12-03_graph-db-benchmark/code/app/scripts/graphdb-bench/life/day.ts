/**
 * 1인 가정의 하루를 흉내 낸다(설계 6.3절 겹치는 규칙).
 * - 「하는 중 → 다른 하는 중」은 같이 하는 것이다(켜진 활동 목록). 같은 활동은 하나만 켜진다.
 * - 「하는 중」은 마무리 전까지 이어진다. 손을 떼고 두고 떠나도 켜져 있다.
 * - 멈출 때는 끝 줄을 낸다(마무리 = finished / 두고 떠남 = left / 다른 일로 넘어감 = switched).
 * - 로봇은 world.robotFsm의 화살표대로만 움직인다(day-engine.ts 머리말).
 * 줄 바탕은 day-engine.ts의 Sim이 맡고, 이 파일은 날 종류별 일과를 짠다.
 */
import type { Arrow, Line, Ms } from "../records";
import { DAY_MS, ROOM_PREFIX } from "../records";
import type { rng } from "../rng";
import { CATALOG } from "../catalog";
import { DEF, PROF, Sim, TABLE, type Carry, type OpenRun, type Pose } from "./day-engine";

const CATALOG_KIND = new Map(CATALOG.objects.map((o) => [o.id, o.kind]));

export type DayKind = "workday" | "remote" | "weekend" | "away" | "sick" | "late";

export interface Habits {
  /** 활동별 하루 횟수 기대값(집에 있는 보통 날). 한 번뿐인 자리에서는 확률로, 곁들이는 활동은 1분당 빈도(÷600)로 쓴다. */
  perDay: Record<string, number>;
  /** 자리 비움 시간(초): 보통 usual 근처, longP 확률로 long 근처 */
  awaySec: { usual: number; long: number; longP: number };
  /** 이어지는 활동 짝: from이 끝나면 p 확률로 to를 바로 한다 */
  follows: { from: string; to: string; p: number }[];
  /** 도움 있는 활동을 마무리하지 않고 두고 떠날 확률 */
  leaveBehindP: number;
  /** 주말 낮에 나갔다 올 확률(없으면 0.5). 비 오는 날은 낮춘다 */
  goOutP?: number;
}

export interface World {
  /** 물건 → 놓인 칸 */
  placed: Map<string, string>;
  /** 칸 → 바깥 칸 또는 「room:방」 */
  inside: Map<string, string>;
  nextLineId: number;
  /** 그날 로봇 지도 판본 번호(fire 줄에 붙는다) */
  version: number;
  /** 그날 판본의 화살표 */
  robotFsm: Arrow[];
  /** 날을 넘어 이어지는 상태(켜진 활동, 타이머, 사람 자리). simulateDay가 고친다. */
  carry: Carry;
}

export interface TruthRun { activity: string; start: Ms; end: Ms | null; how: "finished" | "left" | "switched" | null }
/**
 * truth.runs: 이날 시작한 활동 실행. 날을 넘어 이어지는 실행(잠 등)은 end·how가 null로 나가고,
 * 끝나는 날의 simulateDay가 같은 객체를 고친다. 12달을 이어 붙이면 끝난 값이 들어 있다.
 */
export interface DayOut { lines: Line[]; truth: { runs: TruthRun[] } }

/** 그날 집에서 쉬는 시간이 처음 시작될 때 한 번 하는 일(year.ts가 넘긴다: 컵 사 오기·깨뜨리기, 상자·소파 옮기기). */
export type Errand = (s: Sim) => void;

export const DEFAULT_HABITS: Habits = {
  perDay: {
    drinking: 3, drinking_coffee: 1.5, drinking_beer: 0.5, drinking_tea: 0.6, eating: 1.5, snacking: 0.7, cooking: 0.8,
    washing_dishes: 0.6, watching_tv: 1, using_laptop: 0.5, reading: 0.4, grooming: 1, gaming: 0.3, working_from_home: 1,
    eating_delivery: 0.3, unpacking_parcel: 0.2, doing_laundry: 0.3, folding_laundry: 0.25, watering_plants: 0.2, exercising: 0.15,
    listening_music: 0.4, taking_medicine: 0.2, cooling_down: 0.2, baking: 0.08, cleaning: 0.3,
    sleeping: 1, napping: 0.3, showering: 0.9, using_phone: 3, resting: 0.6, phone_call: 0.5, using_toilet: 5, brushing_teeth: 2,
    stretching: 0.3, meditating: 0.1, video_call: 0.3, sitting_on_balcony: 0.2, pacing: 0.3, writing_diary: 0.15, chatting_with_guest: 0.08,
  },
  awaySec: { usual: 90, long: 300, longP: 0.2 },
  follows: [
    { from: "cooking", to: "eating", p: 0.85 },
    { from: "eating", to: "washing_dishes", p: 0.45 },
    { from: "showering", to: "grooming", p: 0.7 },
    { from: "watching_tv", to: "gaming", p: 0.15 },
    { from: "using_laptop", to: "watching_tv", p: 0.3 },
    { from: "doing_laundry", to: "folding_laundry", p: 0.3 },
    { from: "exercising", to: "showering", p: 0.6 },
  ],
  leaveBehindP: 0.4,
};

/** 처음 집 모양(제 판단): 칸 → 바깥 칸/방. 서랍 속 상자 속 상자까지 5겹. */
const INSIDE: [string, string][] = [
  ["coffee_table", "room:living_room"], ["sofa", "room:living_room"], ["tv_stand", "room:living_room"], ["bookshelf", "room:living_room"],
  ["balcony_chair", "room:living_room"], ["tv_stand_drawer", "tv_stand"], ["box_a", "tv_stand_drawer"], ["small_box_a", "box_a"], ["small_box_b", "small_box_a"],
  ["dining_table", "room:kitchen"], ["kitchen_counter", "room:kitchen"], ["sink", "room:kitchen"], ["fridge", "room:kitchen"], ["cupboard", "room:kitchen"],
  ["wall_shelf", "room:kitchen"], ["dish_rack", "kitchen_counter"], ["trash_bin", "room:kitchen"],
  ["bed", "room:bedroom"], ["wardrobe", "room:bedroom"], ["nightstand_drawer", "room:bedroom"], ["box_b", "wardrobe"], ["box_c", "box_b"],
  ["bathroom_shelf", "room:bathroom"], ["bathroom_drawer", "bathroom_shelf"], ["basket", "room:bathroom"], ["washer", "room:bathroom"], ["dryer", "room:bathroom"],
  ["desk", "room:small_room"], ["desk_drawer", "desk"], ["bag", "room:small_room"],
];
const PLACED0: [string, string][] = [
  ["glass_1", "cupboard"], ["glass_2", "dish_rack"], ["mug_1", "cupboard"], ["mug_2", "dish_rack"], ["teacup_1", "cupboard"],
  ["beer_can_1", "fridge"], ["beer_can_2", "fridge"], ["plate_1", "cupboard"], ["plate_2", "cupboard"], ["remote_1", "coffee_table"],
  ["glasses_1", "coffee_table"], ["phone_1", "bed"], ["laptop_1", "desk"], ["book_1", "bookshelf"], ["book_2", "desk_drawer"],
  ["keys_1", "bag"], ["wallet_1", "bag"], ["controller_1", "tv_stand_drawer"], ["medicine_1", "small_box_b"], ["watering_can_1", "wall_shelf"],
  ["yoga_mat_1", "wardrobe"], ["towel_1", "bathroom_shelf"], ["charger_1", "desk_drawer"], ["headphones_1", "box_c"],
  ["passport_1", "small_box_b"], ["spare_key_1", "small_box_a"],
  ["tv_1", "tv_stand"], ["bathroom_light_1", "bathroom_shelf"], ["desk_lamp_1", "desk"], ["speaker_1", "bookshelf"], ["aircon_1", "tv_stand"],
  ["pan_1", "cupboard"], ["dish_tub_1", "sink"], ["snack_bag_1", "cupboard"], ["delivery_box_1", "trash_bin"], ["parcel_box_1", "trash_bin"],
  ["laundry_1", "basket"], ["laundry_basket_1", "wardrobe"], ["oven_tray_1", "cupboard"], ["vacuum_1", "wardrobe"],
];

/** 빈 세계. 첫 simulateDay가 칸·물건의 처음 놓임 줄을 낸다. 사람은 침대에 누워 있다. */
export function newWorld(robotFsm: Arrow[] = []): World {
  return {
    placed: new Map(), inside: new Map(), nextLineId: 1, version: 0, robotFsm,
    carry: {
      started: false, home: true, room: "bedroom", spot: "bed", pose: "lie", holding: [], open: [], timers: [],
      scene: new Set(), state: new Map(), leftRoom: null, t: 0,
    },
  };
}

function setup(s: Sim): void {
  for (const [inner, outer] of INSIDE) s.moveContainer(inner, outer);
  for (const [obj, at] of PLACED0) s.place(obj, at);
  s.on("person", "in", ROOM_PREFIX + "bedroom");
  s.on("person", "lying_on", "bed");
  s.c.started = true;
}

export function simulateDay(dayStart: Ms, kind: DayKind, habits: Habits, world: World, r: ReturnType<typeof rng>, errand?: Errand): DayOut {
  const s = new Sim(world, habits, r, Math.max(dayStart, world.carry.t));
  if (!world.carry.started) setup(s);
  s.pace = PACE[kind];
  const d: Ctx = { s, kind, day0: dayStart, showered: false, errand };
  PLAN[kind](d);
  s.until(dayStart + DAY_MS - 1);
  world.carry.t = s.t;
  return { lines: s.lines, truth: { runs: s.runs } };
}

// ── 일과 ──

/** 날 종류별 움직임 배율: 주말은 늘어지고 출근날 저녁은 바쁘다(제 판단) */
const PACE: Record<DayKind, number> = { workday: 1.25, remote: 0.95, weekend: 0.8, away: 1, sick: 1, late: 1 };

interface Ctx { s: Sim; kind: DayKind; day0: Ms; showered: boolean; errand?: Errand }
/** 그날 h시(소수 가능)부터 h2시 사이 아무 시각 */
const at = (d: Ctx, h: number, h2 = h): Ms => d.day0 + Math.round((h + d.s.r.next() * (h2 - h)) * 3600_000);
const hourOf = (d: Ctx): number => (d.s.t - d.day0) / 3600_000;
const pd = (d: Ctx, name: string): number => d.s.h.perDay[name] ?? 0;
const want = (d: Ctx, name: string, share = 1): boolean => d.s.r.chance(Math.min(1, pd(d, name) * share));
const mins = (d: Ctx, [lo, hi]: [number, number]): number => lo + d.s.r.next() * (hi - lo);
const seated = (d: Ctx): boolean => d.s.c.pose === "sit";

function follow(d: Ctx, from: string): string | null {
  for (const f of d.s.h.follows) if (f.from === from && d.s.r.chance(f.p)) return f.to;
  return null;
}

/** 자리 비움 시간(초) */
function awaySec(d: Ctx): number {
  const a = d.s.h.awaySec;
  return d.s.r.chance(a.longP) ? a.long * (0.7 + d.s.r.next() * 0.8) : a.usual * (0.5 + d.s.r.next() * 1.1);
}

/** 소품을 지금 자리 앞 칸에 둔다. 같은 방에 있으면 집어 오고, 휴대폰은 다른 방에서도 가지러 간다. */
function bring(d: Ctx, obj: string): void {
  const { s } = d;
  const spot = s.c.spot;
  if (!spot || s.c.holding.includes(obj)) return;
  const where = s.w.placed.get(obj);
  const table = TABLE[spot];
  if (!where || where === table || s.c.open.some((x) => x.object === obj)) return;
  const room = s.roomOf(where);
  if (!room) return;
  if (room !== s.c.room) {
    if (obj !== "phone_1") return;
    const back = { spot, pose: s.c.pose! };
    s.goTo(where, "stand");
    s.pick(obj);
    s.goTo(back.spot, back.pose);
  } else s.pick(obj);
  s.put(obj, table);
}

/** 활동을 시작한다. 물건이 있으면 가져와서 자리 앞 칸에 둔다. 곁들이는 활동은 지금 자리에서, 나머지는 그 활동 자리(또는 where)로 간다. */
function begin(d: Ctx, name: string, where?: { spot: string; pose: Pose }): OpenRun | null {
  const { s } = d;
  if (s.open(name)) return null;
  const p = PROF[name];
  const dest = where ?? (p.side && s.c.spot && s.c.pose ? { spot: s.c.spot, pose: s.c.pose } : { spot: p.spot, pose: p.pose });
  let obj: string | undefined;
  const useAt = p.useAt ?? TABLE[dest.spot];
  if (p.obj) {
    if (p.fresh) renew(d, p.obj, p.fresh === "table" ? useAt : p.fresh);
    obj = s.freeObject(p.obj, p.src);
    if (!obj) return null;
    if (!p.fixed && s.w.placed.get(obj) !== useAt) {
      s.goTo(s.w.placed.get(obj)!, "stand");
      s.pick(obj);
    }
  }
  s.goTo(dest.spot, dest.pose);
  if (obj && s.c.holding.includes(obj)) s.put(obj, useAt);
  if (p.prop) bring(d, p.prop);
  if (name === "watching_tv" && s.r.chance(0.6)) bring(d, "glasses_1"); // 리모컨과 안경은 늘 같이 있다
  const run = s.start(name, obj);
  if (run && obj) run.until = s.t + mins(d, p.min) * 60_000;
  return run;
}

/** 쓰고 버린 물건(쓰레기통 안)이면 새것이 그 칸에 생긴다. 이름은 그대로 쓴다(이상적 조건 ①). */
function renew(d: Ctx, kind: string, at: string): void {
  const { s } = d;
  for (const o of s.w.placed.keys()) {
    if (s.w.placed.get(o) !== "trash_bin" || s.c.open.some((x) => x.object === o)) continue;
    if (CATALOG_KIND.get(o) === kind) { s.place(o, at); return; }
  }
}

/** 활동을 닫는다: 마무리하거나, 두고 떠나거나(도움 있는 것만), 멈추고 넘어간다. */
function close(d: Ctx, run: OpenRun | null, canSwitch = false): void {
  const { s } = d;
  if (!run || !s.c.open.includes(run)) return;
  if (DEF[run.name].help && s.r.chance(s.h.leaveBehindP)) { s.disengage(run); return; }
  if (canSwitch && !DEF[run.name].help && s.r.chance(0.25)) { s.stop(run); return; } // 넘어가며 멈춤은 도움 없는 활동만
  s.finish(run);
}

/** 한 활동을 자리에서 하고 닫는다. */
function act(d: Ctx, name: string, where?: { spot: string; pose: Pose }, minutes?: number): void {
  const run = begin(d, name, where);
  if (!run) return;
  const p = PROF[name];
  live(d, minutes ?? mins(d, p.min), p.move);
  close(d, run);
  if (name === "showering") d.showered = true;
}

/** 곁들이는 활동들: 조건과 덤 배율 */
const SIDES: { name: string; ok: (d: Ctx) => boolean; boost: (d: Ctx) => number }[] = [
  { name: "drinking", ok: () => true, boost: () => 1 },
  { name: "drinking_coffee", ok: (d) => hourOf(d) < 17, boost: (d) => (d.kind === "remote" ? 2 : 1) },
  { name: "drinking_beer", ok: (d) => hourOf(d) >= (d.kind === "weekend" ? 15 : 18), boost: (d) => (d.s.open("watching_tv") || d.s.open("gaming") ? 12 : 3) },
  { name: "drinking_tea", ok: () => true, boost: () => 1 },
  { name: "snacking", ok: () => true, boost: (d) => (d.s.open("watching_tv") || d.s.open("gaming") ? 4 : 0.7) },
  { name: "using_phone", ok: (d) => !d.s.open("phone_call"), boost: () => 1 },
  { name: "phone_call", ok: (d) => !d.s.open("using_phone") && !d.s.open("video_call"), boost: () => 1 },
  { name: "listening_music", ok: (d) => d.s.c.spot === "desk" || d.s.c.spot === "sofa", boost: () => 1 },
  { name: "cooling_down", ok: () => true, boost: () => 1 },
];

/** 잠깐 다녀오기: 화장실이나 다른 방. 자리 비움 시간은 habits.awaySec를 따른다. */
function trip(d: Ctx, toilet: boolean): void {
  const { s } = d;
  if (!s.c.spot || !s.c.pose) return;
  const back = { spot: s.c.spot, pose: s.c.pose };
  const end = s.t + awaySec(d) * 1000;
  if (toilet && !s.open("using_toilet")) {
    s.goTo("bathroom_shelf", "stand");
    const run = s.start("using_toilet");
    s.motion(s.r.int(5, 15));
    s.until(end - 8000);
    if (run) s.finish(run);
  } else {
    s.goTo(s.r.pick(["wardrobe", "desk", "fridge", "bookshelf", "cupboard", "bathroom_shelf"]), "stand");
    s.motion(s.r.int(3, 10));
    s.until(end - 8000);
  }
  s.goTo(back.spot, back.pose);
}

/** 자리에서 minutes분 지낸다. 움직이는 활동이면 그 비율만큼 장면 줄이 난다. 앉아 있으면 곁들이기·잠깐 다녀오기가 섞인다. */
function live(d: Ctx, minutes: number, move = 0): void {
  const { s } = d;
  const end = s.t + minutes * 60_000;
  while (s.t < end - 20_000) {
    const step = Math.min((end - s.t) / 1000, s.r.int(90, 300));
    const t0 = s.t;
    if (move > 0) s.motion(step * move);
    s.until(Math.min(end, t0 + step * 1000));
    const stepMin = step / 60;
    // 다 마신(먹은) 것은 손을 뗀다. 가끔 바로 치우고 돌아온다.
    for (const x of [...s.c.open]) {
      if (x.idle || x.until === null || x.until > s.t) continue;
      s.disengage(x);
      if (x.spot === s.c.spot && s.c.pose && s.r.chance(0.3) && !s.r.chance(s.h.leaveBehindP)) {
        const back = { spot: s.c.spot, pose: s.c.pose };
        s.finish(x);
        s.goTo(back.spot, back.pose);
      }
    }
    if (!seated(d)) continue;
    // 한 모금, 한 입: 물건을 잠깐 든다
    const sip = s.c.open.filter((x) => !x.idle && x.object && s.w.placed.get(x.object) === TABLE[s.c.spot!]);
    if (sip.length && s.r.chance(0.5)) {
      const o = s.r.pick(sip).object!;
      s.on("person", "holding", o);
      s.wait(s.r.int(3, 15));
      s.off("person", "holding", o);
    }
    for (const side of SIDES) {
      if (s.open(side.name) || !side.ok(d)) continue;
      if (!s.r.chance(Math.min(0.9, (pd(d, side.name) / 600) * stepMin * side.boost(d)))) continue;
      const run = begin(d, side.name);
      if (run && !PROF[side.name].obj) run.until = s.t + mins(d, PROF[side.name].min) * 60_000;
      if (run && side.name === "phone_call" && s.r.chance(0.5)) { // 통화하며 서성인다
        const back = { spot: s.c.spot!, pose: s.c.pose! };
        s.goTo("tv_stand", "stand");
        const pace = s.start("pacing");
        s.motion(s.r.int(40, 150));
        if (pace) s.finish(pace);
        s.goTo(back.spot, back.pose);
      }
      break;
    }
    // 물건 없는 곁들이기(폰, 통화)는 정한 시각이 되면 끝낸다. 물건 있는 것(음악·에어컨 포함)은 위에서 손만 뗀다.
    for (const x of [...s.c.open]) {
      if (!PROF[x.name].side || PROF[x.name].obj || x.until === null || x.until > s.t) continue;
      if (s.r.chance(0.3)) s.stop(x); else s.finish(x);
    }
    if (s.r.chance(Math.min(0.9, (pd(d, "using_toilet") / 600) * stepMin))) trip(d, true);
    else if (s.r.chance(stepMin / 120)) trip(d, false);
  }
  s.until(end);
}

/** 두고 떠난 것을 사람이 정리한다(로봇이 안 했을 때). */
function tidy(d: Ctx, p: number, room?: string): void {
  const { s } = d;
  for (const x of [...s.c.open]) {
    if (!s.c.open.includes(x) || !x.left || !DEF[x.name].help || (room && x.room !== room) || !s.r.chance(p)) continue;
    const near = x.object ? s.w.placed.get(x.object) : TABLE[x.spot] ?? x.spot;
    if (near && s.roomOf(near)) s.goTo(near, "stand");
    s.finish(x);
  }
}

function wake(d: Ctx, t: Ms): void {
  const { s } = d;
  s.until(t);
  const sl = s.open("sleeping");
  if (sl) s.finish(sl);
  if (want(d, "using_phone", 0.15) && s.w.placed.get("phone_1") === "bed") {
    const run = begin(d, "using_phone", { spot: "bed", pose: "sit" });
    live(d, s.r.int(3, 15));
    close(d, run);
  }
}

function bathroom(d: Ctx, shower: boolean): void {
  act(d, "using_toilet");
  act(d, "brushing_teeth");
  if (shower) {
    act(d, "showering");
    if (follow(d, "showering") === "grooming") act(d, "grooming");
  } else if (want(d, "grooming", 0.6)) act(d, "grooming");
}

function breakfast(d: Ctx, minutes: number): void {
  const { s } = d;
  const end = s.t + minutes * 60_000;
  if (want(d, "drinking_coffee", 0.6)) begin(d, "drinking_coffee", { spot: "dining_table", pose: "sit" });
  else if (want(d, "drinking", 0.3)) begin(d, "drinking", { spot: "dining_table", pose: "sit" });
  if (want(d, "taking_medicine", 0.5)) takeMedicine(d);
  if (want(d, "eating", 0.4)) {
    const run = begin(d, "eating");
    live(d, mins(d, [8, 15]));
    close(d, run);
  }
  s.goTo("dining_table", "sit");
  live(d, Math.max(1, (end - s.t) / 60_000));
}

function takeMedicine(d: Ctx): void {
  const { s } = d;
  const med = s.w.placed.get("medicine_1");
  if (med && s.roomOf(med)) { s.goTo(med, "stand"); s.pick("medicine_1"); }
  act(d, "taking_medicine");
  if (s.c.holding.includes("medicine_1")) {
    // 약은 보통 상자에 다시 넣지만 가끔 부엌에 둔다
    if (s.r.chance(0.7)) { s.goTo("small_box_b", "stand"); s.put("medicine_1", "small_box_b"); } else s.put("medicine_1", "kitchen_counter");
  }
}

/** 옷을 갈아입는다(활동 목록에는 없는 움직임) */
function dress(d: Ctx): void {
  d.s.goTo("wardrobe", "stand");
  d.s.motion(d.s.r.int(60, 150));
}

/** 하던 일에서 손을 뗀다(나가거나 자러 갈 때). 도움 없는 활동은 멈춘다. */
function wrapUp(d: Ctx): void {
  for (const x of [...d.s.c.open]) {
    if (x.name === "sleeping") continue;
    if (DEF[x.name].help) d.s.disengage(x);
    else d.s.stop(x);
  }
}

function leave(d: Ctx): void {
  const { s } = d;
  wrapUp(d);
  dress(d);
  s.goTo("bag", "stand");
  for (const o of ["keys_1", "wallet_1", "phone_1"]) {
    const w = s.w.placed.get(o);
    if (w === "bag" || !w) continue;
    if (s.roomOf(w) !== s.c.room) s.goTo(w, "stand");
    s.pick(o);
  }
  for (const o of ["keys_1", "wallet_1", "phone_1"]) if (s.c.holding.includes(o)) s.put(o, "bag");
  s.moveContainer("bag", null);
  s.leaveHome();
}

function arrive(d: Ctx): void {
  const { s } = d;
  s.arriveHome();
  s.goTo("sofa", "stand");
  s.moveContainer("bag", s.r.chance(0.4) ? "sofa" : "room:small_room");
  if (s.r.chance(0.5)) { // 열쇠와 지갑을 함께 꺼내 둔다
    for (const o of ["keys_1", "wallet_1"]) { s.pick(o); s.put(o, "tv_stand"); }
  }
  if (s.w.placed.get("phone_1") === "bag") { s.pick("phone_1"); s.put("phone_1", "coffee_table"); }
  s.goTo("fridge", "stand");
  if (s.r.chance(0.4)) s.motion(s.r.int(40, 120)); // 장 본 것을 넣는다
  // 새 캔을 사 와서 같은 이름으로 다시 쓴다(이상적 조건 ①: 물건 이름이 이어진다)
  for (const o of ["beer_can_1", "beer_can_2"]) if (s.w.placed.get(o) === "trash_bin" && !s.c.open.some((x) => x.object === o)) s.place(o, "fridge");
  tidy(d, 0.6);
  if (d.kind !== "weekend") dress(d);
}

function dinner(d: Ctx): void {
  const { s } = d;
  if (want(d, "cooking", 1.1)) {
    const cook = begin(d, "cooking");
    if (want(d, "phone_call", 0.3)) { const call = s.start("phone_call"); live(d, mins(d, [3, 10]), 0.4); if (call) s.finish(call); }
    live(d, cook ? mins(d, PROF.cooking.min) : 5, PROF.cooking.move);
    close(d, cook);
    if (follow(d, "cooking") !== "eating") return;
  } else if (want(d, "eating_delivery", 2.5)) {
    s.goTo("sofa", "sit");
    s.motion(s.r.int(20, 60)); // 배달 받기
    const run = begin(d, "eating_delivery");
    if (want(d, "watching_tv", 0.5)) begin(d, "watching_tv", { spot: "sofa", pose: "sit" });
    live(d, mins(d, PROF.eating_delivery.min));
    close(d, run);
    return;
  }
  const eat = begin(d, "eating");
  if (want(d, "drinking", 0.3)) begin(d, "drinking", { spot: "dining_table", pose: "sit" });
  live(d, mins(d, PROF.eating.min), PROF.eating.move);
  close(d, eat);
  if (follow(d, "eating") === "washing_dishes") act(d, "washing_dishes");
}

const BASES = ["watching_tv", "using_laptop", "gaming", "reading", "resting", "listening_music", "exercising", "stretching", "meditating",
  "sitting_on_balcony", "writing_diary", "napping", "chatting_with_guest", "watering_plants"];

function pickBase(d: Ctx): string {
  const h = hourOf(d);
  const w = BASES.map((n) => {
    let x = pd(d, n);
    if (n === "napping") x = d.kind === "weekend" && h >= 13 && h < 18 ? x * 3 : 0; // 주말 오후는 늘어진다
    if (n === "chatting_with_guest" && d.kind !== "weekend") x = 0;
    if ((n === "exercising" || n === "watering_plants") && h >= 21) x = 0;
    return x;
  });
  let k = d.s.r.next() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < BASES.length; i++) { k -= w[i]; if (k <= 0 && w[i] > 0) return BASES[i]; }
  return "resting";
}

/** 쉬는 시간: 앉아서 하는 활동을 이어 가며 곁들인다. */
function leisure(d: Ctx, until: Ms): void {
  const { s } = d;
  if (d.errand) { const e = d.errand; d.errand = undefined; e(s); }
  let prev: string | null = null;
  while (s.t < until - 10 * 60_000) {
    const name: string = (prev && follow(d, prev)) || pickBase(d);
    const run = begin(d, name);
    if (!run) { live(d, 5); prev = null; continue; }
    const p = PROF[name];
    live(d, Math.min((until - s.t) / 60_000, mins(d, p.min)), p.move);
    close(d, run, true);
    prev = name;
    if (name === "exercising" && follow(d, "exercising") === "showering") act(d, "showering");
  }
}

function night(d: Ctx, latest: Ms): void {
  const { s } = d;
  wrapUp(d);
  tidy(d, 0.5);
  const late = () => s.t > latest - 30 * 60_000;
  if (!d.showered && !late() && want(d, "showering")) act(d, "showering");
  act(d, "brushing_teeth");
  if (!late() && want(d, "reading", 0.4)) {
    const run = begin(d, "reading", { spot: "bed", pose: "sit" });
    live(d, Math.min(mins(d, [10, 30]), Math.max(1, (latest - s.t) / 60_000 - 5)));
    if (run && s.c.open.includes(run)) close(d, run); // 책은 덮거나(마무리) 침대에 둔 채 잔다
  } else if (!late() && want(d, "using_phone", 0.2)) {
    const run = begin(d, "using_phone", { spot: "bed", pose: "sit" });
    live(d, s.r.int(5, 20));
    if (run && s.c.open.includes(run)) s.stop(run);
  }
  for (const x of [...s.c.open]) if (!DEF[x.name].help && x.name !== "sleeping") s.stop(x); // 자기 전에 폰·음악 등은 멈춘다
  s.goTo("bed", "lie");
  s.start("sleeping");
}

function home(d: Ctx): boolean { return d.s.c.home; }

const PLAN: Record<DayKind, (d: Ctx) => void> = {
  workday(d) {
    if (!home(d)) { d.s.until(at(d, 18.5, 19.5)); arrive(d); }
    else {
      const late = d.s.r.chance(0.1); // 늦잠
      wake(d, at(d, late ? 7.6 : 6.6, late ? 7.9 : 7.2));
      bathroom(d, !late && want(d, "showering", 0.6));
      breakfast(d, late ? 3 : d.s.r.int(10, 25));
      leave(d);
      d.s.until(at(d, 18.5, 19.6));
      arrive(d);
    }
    dinner(d);
    leisure(d, at(d, 22.3, 23.2));
    night(d, d.day0 + 23.9 * 3600_000);
  },
  remote(d) {
    if (!home(d)) { d.s.until(at(d, 9, 10)); arrive(d); }
    else { wake(d, at(d, 7.3, 8.2)); bathroom(d, want(d, "showering", 0.5)); breakfast(d, d.s.r.int(10, 20)); }
    work(d, at(d, 11.8, 12.3));
    lunch(d);
    work(d, at(d, 17.8, 18.6));
    dinner(d);
    leisure(d, at(d, 22.3, 23.2));
    night(d, d.day0 + 23.9 * 3600_000);
  },
  weekend(d) {
    if (!home(d)) { d.s.until(at(d, 13, 18)); arrive(d); }
    else { wake(d, at(d, 8.5, 10.5)); bathroom(d, want(d, "showering", 0.7)); breakfast(d, d.s.r.int(15, 40)); }
    chores(d);
    if (d.s.r.chance(d.s.h.goOutP ?? 0.5) && hourOf(d) < 14) { // 나갔다 온다
      d.s.until(at(d, 13, 14.5));
      leave(d);
      d.s.until(at(d, 17, 18.5));
      arrive(d);
    } else leisure(d, at(d, 17.5, 18.5));
    dinner(d);
    leisure(d, at(d, 22.8, 23.3));
    night(d, d.day0 + 23.9 * 3600_000);
  },
  away(d) {
    if (!home(d)) return; // 여행 중: 빈집
    wake(d, at(d, 6.5, 8));
    bathroom(d, true);
    breakfast(d, d.s.r.int(5, 15));
    leave(d);
  },
  sick(d) {
    const { s } = d;
    if (!home(d)) { s.until(at(d, 12, 16)); arrive(d); }
    else wake(d, at(d, 8.5, 10));
    const bed = { spot: "bed", pose: "sit" as Pose };
    while (s.t < at(d, 21, 21)) {
      const k = s.r.next();
      if (k < 0.15) act(d, "using_toilet");
      else if (k < 0.3) { begin(d, "drinking_tea"); s.goTo("bed", "sit"); }
      else if (k < 0.4) { takeMedicine(d); s.goTo("bed", "sit"); }
      else if (k < 0.5) { act(d, "eating_delivery", bed); }
      else if (k < 0.75) { s.goTo("bed", "lie"); const n = s.start("napping"); s.wait(s.r.int(30, 90) * 60); if (n) s.finish(n); }
      else { act(d, s.r.chance(0.6) ? "using_phone" : "resting", bed); }
    }
    night(d, d.day0 + 22.5 * 3600_000);
  },
  late(d) { // 야근
    if (home(d)) {
      wake(d, at(d, 6.6, 7.2));
      bathroom(d, want(d, "showering", 0.6));
      breakfast(d, d.s.r.int(8, 20));
      leave(d);
    }
    d.s.until(at(d, 21.5, 22.5));
    arrive(d);
    if (d.s.r.chance(0.5)) act(d, "eating_delivery");
    else { d.s.goTo("sofa", "sit"); begin(d, "drinking_beer"); act(d, "snacking"); }
    leisure(d, at(d, 23.1, 23.3));
    night(d, d.day0 + 23.9 * 3600_000);
  },
};

function work(d: Ctx, until: Ms): void {
  const { s } = d;
  const run = begin(d, "working_from_home");
  while (s.t < until - 10 * 60_000) {
    if (want(d, "video_call", 0.4) && !s.open("video_call")) {
      const call = s.start("video_call");
      live(d, mins(d, PROF.video_call.min), PROF.video_call.move);
      if (call) s.finish(call);
    }
    live(d, Math.min((until - s.t) / 60_000, s.r.int(30, 80)), PROF.working_from_home.move);
  }
  close(d, run);
}

function lunch(d: Ctx): void {
  if (want(d, "cooking", 0.5)) dinner(d);
  else if (want(d, "eating_delivery", 1.5)) { act(d, "eating_delivery", { spot: "dining_table", pose: "sit" }); }
  else { const run = begin(d, "eating"); live(d, mins(d, [10, 20])); close(d, run); }
}

/** 빨래 개기: 건조기의 빨래를 꺼내 개고 옷장에 넣는다 */
function fold(d: Ctx): void {
  const { s } = d;
  const fromDryer = s.w.placed.get("laundry_1") === "dryer";
  if (fromDryer) { s.goTo("dryer", "stand"); s.pick("laundry_1"); }
  act(d, "folding_laundry");
  if (s.c.holding.includes("laundry_1")) { s.goTo("wardrobe", "stand"); s.put("laundry_1", "wardrobe"); }
}

/** 주말 집안일: 하루에 많아야 두 가지 */
function chores(d: Ctx): void {
  const { s } = d;
  let n = 0;
  const more = () => n++ < 2;
  if (want(d, "doing_laundry", 1.5) && more()) { act(d, "doing_laundry"); if (follow(d, "doing_laundry") === "folding_laundry") fold(d); }
  if (want(d, "cleaning", 1.5) && more()) {
    const run = begin(d, "cleaning");
    for (const spot of ["coffee_table", "kitchen_counter", "bed", "desk", "bathroom_shelf"]) {
      if (!s.r.chance(0.6)) continue;
      s.goTo(spot, "stand");
      s.motion(s.r.int(60, 150));
    }
    close(d, run);
  }
  if (want(d, "unpacking_parcel", 1.5) && more()) act(d, "unpacking_parcel");
  if (want(d, "watering_plants", 1.5) && more()) act(d, "watering_plants");
  if (want(d, "baking", 2) && more()) act(d, "baking");
  if (want(d, "exercising", 1.5) && more()) act(d, "exercising");
}

