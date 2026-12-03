/**
 * 하루 흉내의 바탕: 줄 내기, 장면 사실, 사람 자리, 켜진 활동 목록, 로봇 타이머.
 * 날을 넘어 이어지는 것(켜진 활동, 타이머, 사람 자리, 열린 장면 사실)은 world.carry에 둔다.
 *
 * 로봇 지도(world.robotFsm) 읽는 법 (answer-days.md의 FSM 뼈대와 같다):
 * - 활동마다 상태는 「<활동> ongoing」(켜져 있음)과 「<활동> done」(꺼져 있음) 둘이다. 상태는 활동 줄이 정한다(이상적 조건 ⑤, ⑥).
 * - 신호 줄이 나오면, 그 신호를 가진 화살표 중 출발 상태가 지금 상태와 같은 것이 울린다 → `fire` 줄.
 * - 행동이 Start_Timer면 그 활동의 타이머를 (다시) 켠다. 길이는 그 화살표의 timerSec, 없으면 Timeout 화살표의 timerSec.
 * - 행동이 Stop_Timer면 타이머를 끈다. 타이머가 다 되면 「Timeout」 신호 줄을 내고 그 활동의 화살표만 본다.
 * - 행동이 고정 목록의 로봇 행동이면 `robot` 줄을 내고, 로봇이 마무리한다(활동 끝 줄).
 * 로봇 줄과 그 결과 줄은 타이머가 다 된 그 시각에 함께 낸다(제 판단: 시각 순서를 지키기 쉽다).
 */
import { CATALOG, type ActivityDef } from "../catalog";
import { PLACED, ROOM_PREFIX, type Arrow, type Line, type Ms } from "../records";
import type { rng } from "../rng";
import type { Habits, TruthRun, World } from "./day";

export type Rng = ReturnType<typeof rng>;
export type Pose = "sit" | "stand" | "lie";
type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type Body = DistOmit<Line, "id" | "t">;

/** 켜진 활동 하나. */
export interface OpenRun {
  name: string;
  truth: TruthRun;
  /** 신호·로봇 줄에 붙는 물건(고정 목록에 있는 것만). */
  object?: string;
  room: string;
  spot: string;
  /** 사람이 손을 뗐다(다 마셨거나 그만 봄). 아직 마무리는 안 했다. */
  idle: boolean;
  /** 사람이 그 자리를 떠나 있다. */
  away: boolean;
  /** 두고 떠났다: 손 뗀 채 사람이 자리를 떴다. 한 번 서면 그대로다. 이 실행이 끝나면 「left」다. */
  left: boolean;
  /** 사람이 지금 마무리하러 들고 가는 중(자리를 떠도 두고 떠남이 아니다). */
  taking: boolean;
  /** 다 마시는(먹는) 시각. 지나면 손을 뗀다. */
  until: Ms | null;
  /** 「사람 → 하는 일」 장면 사실. 손을 떼면 null. 자리에 있을 때만 열려 있다. */
  verb: [string, string, string] | null;
}

/** 날을 넘어 들고 가는 상태. */
export interface Carry {
  /** 처음 놓임 줄을 냈는지 */
  started: boolean;
  home: boolean;
  room: string | null;
  spot: string | null;
  pose: Pose | null;
  holding: string[];
  open: OpenRun[];
  timers: { activity: string; due: Ms }[];
  /** 열린 장면 사실 「주어|관계|대상」 (놓임 제외) */
  scene: Set<string>;
  /** 물건 상태(empty 등)의 열린 장면 사실 */
  state: Map<string, [string, string, string]>;
  /** 마지막으로 자리를 뜬 방. 다시 들어오면 「person appeared」 */
  leftRoom: string | null;
  /** 마지막 줄의 시각. 다음 날이 이보다 앞서 시작하지 않게 한다. */
  t: Ms;
}

/** 활동마다 어디서, 어떤 자세로, 무엇을 들고 하는지 (제 판단). */
export interface Prof {
  room: string;
  spot: string;
  pose: Pose;
  /** 「사람 → 하는 일 → 대상」 장면 관계. 대상은 물건(obj·prop) 또는 target */
  verb?: string;
  target?: string;
  /** 신호·로봇 줄에 붙는 물건 종류와 가져오는 칸 */
  obj?: string;
  src?: string[];
  /** 장면에만 나오는 소품(물건 id) */
  prop?: string;
  /** 붙박이 물건(TV, 조명 등): 옮기지 않고 신호·로봇 줄에만 붙는다 */
  fixed?: boolean;
  /** 쓰고 버리는 물건(과자 봉지, 배달·택배 상자): 쓰레기통에 있으면 새것이 이 칸에 생긴다(이름은 그대로, 이상적 조건 ①). "table"이면 자리 앞 칸 */
  fresh?: string;
  /** 쓰는 동안 물건을 두는 칸(없으면 자리 앞 칸) */
  useAt?: string;
  /** 마무리하면 물건이 가는 칸(물건이 없으면 버리러 가는 칸) */
  doneTo?: string;
  /** 하는 동안 움직이는 비율 0~1 */
  move: number;
  /** 걸리는 분 [최소, 최대] */
  min: [number, number];
  /** 지금 자리에서 곁들이는 활동 */
  side?: boolean;
}

export const PROF: Record<string, Prof> = {
  drinking: { room: "kitchen", spot: "dining_table", pose: "sit", verb: "drinking", obj: "glass", src: ["cupboard", "dish_rack"], doneTo: "sink", move: 0, min: [3, 25], side: true },
  drinking_coffee: { room: "kitchen", spot: "dining_table", pose: "sit", verb: "drinking", obj: "mug", src: ["cupboard", "dish_rack"], doneTo: "sink", move: 0, min: [10, 50], side: true },
  drinking_beer: { room: "kitchen", spot: "dining_table", pose: "sit", verb: "drinking", obj: "beer_can", src: ["fridge"], doneTo: "trash_bin", move: 0, min: [20, 80], side: true },
  drinking_tea: { room: "kitchen", spot: "dining_table", pose: "sit", verb: "drinking", obj: "teacup", src: ["cupboard", "dish_rack"], doneTo: "sink", move: 0, min: [10, 40], side: true },
  eating: { room: "kitchen", spot: "dining_table", pose: "sit", verb: "eating_from", obj: "plate", src: ["cupboard", "dish_rack"], doneTo: "sink", move: 0.1, min: [12, 30] },
  snacking: { room: "living_room", spot: "sofa", pose: "sit", verb: "eating_from", obj: "snack_bag", src: ["cupboard"], fresh: "cupboard", doneTo: "trash_bin", move: 0, min: [8, 30], side: true },
  cooking: { room: "kitchen", spot: "kitchen_counter", pose: "stand", verb: "cooking_at", target: "kitchen_counter", obj: "pan", src: ["cupboard", "dish_rack", "kitchen_counter"], doneTo: "sink", move: 0.3, min: [12, 35] },
  washing_dishes: { room: "kitchen", spot: "sink", pose: "stand", verb: "washing_at", target: "sink", obj: "dish_tub", fixed: true, move: 0.4, min: [5, 15] },
  watching_tv: { room: "living_room", spot: "sofa", pose: "sit", verb: "watching", obj: "tv", fixed: true, prop: "remote_1", move: 0, min: [30, 120] },
  using_laptop: { room: "living_room", spot: "sofa", pose: "sit", verb: "using", obj: "laptop", src: ["desk", "coffee_table", "sofa"], doneTo: "desk", move: 0, min: [20, 90] },
  reading: { room: "living_room", spot: "sofa", pose: "sit", verb: "reading", obj: "book", src: ["bookshelf", "bed", "coffee_table"], doneTo: "bookshelf", prop: "glasses_1", move: 0, min: [15, 60] },
  grooming: { room: "bathroom", spot: "bathroom_shelf", pose: "stand", obj: "light", fixed: true, prop: "towel_1", move: 0.35, min: [4, 12] },
  gaming: { room: "living_room", spot: "sofa", pose: "sit", verb: "playing_with", obj: "controller", src: ["tv_stand_drawer", "coffee_table", "sofa"], doneTo: "tv_stand_drawer", move: 0.03, min: [30, 100] },
  working_from_home: { room: "small_room", spot: "desk", pose: "sit", verb: "using", target: "laptop_1", obj: "lamp", fixed: true, prop: "laptop_1", move: 0, min: [90, 180] },
  eating_delivery: { room: "living_room", spot: "sofa", pose: "sit", verb: "eating_from", obj: "delivery_box", fresh: "table", doneTo: "trash_bin", move: 0.05, min: [15, 35] },
  unpacking_parcel: { room: "living_room", spot: "coffee_table", pose: "stand", verb: "opening", obj: "parcel_box", fresh: "table", doneTo: "trash_bin", move: 0.4, min: [4, 12] },
  doing_laundry: { room: "bathroom", spot: "washer", pose: "stand", verb: "touching", target: "washer", obj: "laundry", src: ["basket", "wardrobe", "dryer"], doneTo: "dryer", move: 0.35, min: [5, 12] },
  folding_laundry: { room: "bedroom", spot: "bed", pose: "sit", verb: "folding_from", obj: "laundry_basket", src: ["wardrobe", "bed"], doneTo: "wardrobe", prop: "towel_1", move: 0.3, min: [10, 20] },
  watering_plants: { room: "living_room", spot: "balcony_chair", pose: "stand", verb: "using", obj: "watering_can", src: ["wall_shelf", "balcony_chair"], doneTo: "wall_shelf", move: 0.5, min: [3, 8] },
  exercising: { room: "living_room", spot: "tv_stand", pose: "stand", verb: "using", obj: "mat", src: ["wardrobe", "sofa"], doneTo: "wardrobe", move: 0.2, min: [20, 45] },
  listening_music: { room: "living_room", spot: "sofa", pose: "sit", obj: "speaker", fixed: true, move: 0, min: [20, 60], side: true },
  taking_medicine: { room: "kitchen", spot: "kitchen_counter", pose: "stand", verb: "drinking", obj: "glass", src: ["cupboard", "dish_rack"], doneTo: "sink", prop: "medicine_1", move: 0.3, min: [1, 3] },
  cooling_down: { room: "living_room", spot: "sofa", pose: "sit", obj: "aircon", fixed: true, move: 0, min: [30, 90], side: true },
  baking: { room: "kitchen", spot: "kitchen_counter", pose: "stand", verb: "baking_at", target: "kitchen_counter", obj: "tray", src: ["cupboard", "dish_rack"], doneTo: "cupboard", move: 0.2, min: [40, 80] },
  cleaning: { room: "living_room", spot: "coffee_table", pose: "stand", verb: "using", obj: "vacuum", src: ["wardrobe"], useAt: "sofa", doneTo: "wardrobe", move: 0.6, min: [20, 40] },
  sleeping: { room: "bedroom", spot: "bed", pose: "lie", move: 0, min: [400, 480] },
  napping: { room: "living_room", spot: "sofa", pose: "lie", move: 0, min: [20, 80] },
  showering: { room: "bathroom", spot: "bathroom_shelf", pose: "stand", move: 0.2, min: [8, 18] },
  using_phone: { room: "living_room", spot: "sofa", pose: "sit", verb: "using", prop: "phone_1", move: 0, min: [5, 30], side: true },
  resting: { room: "living_room", spot: "sofa", pose: "sit", move: 0, min: [10, 40] },
  phone_call: { room: "living_room", spot: "sofa", pose: "sit", verb: "talking_on", prop: "phone_1", move: 0.2, min: [3, 15], side: true },
  using_toilet: { room: "bathroom", spot: "bathroom_shelf", pose: "stand", move: 0.15, min: [2, 5] },
  brushing_teeth: { room: "bathroom", spot: "bathroom_shelf", pose: "stand", move: 0.4, min: [2, 4] },
  stretching: { room: "living_room", spot: "tv_stand", pose: "stand", move: 0.3, min: [5, 12] },
  meditating: { room: "bedroom", spot: "bed", pose: "sit", move: 0, min: [10, 20] },
  video_call: { room: "small_room", spot: "desk", pose: "sit", verb: "using", prop: "laptop_1", move: 0, min: [20, 60] },
  sitting_on_balcony: { room: "living_room", spot: "balcony_chair", pose: "sit", move: 0, min: [10, 30] },
  pacing: { room: "living_room", spot: "tv_stand", pose: "stand", prop: "phone_1", move: 0.8, min: [2, 6], side: true },
  writing_diary: { room: "small_room", spot: "desk", pose: "sit", verb: "writing_in", prop: "book_2", move: 0.05, min: [10, 20] },
  chatting_with_guest: { room: "living_room", spot: "sofa", pose: "sit", move: 0.05, min: [40, 120] },
};

/** 자리에 앉으면 물건을 내려놓는 칸 */
export const TABLE: Record<string, string> = {
  sofa: "coffee_table", desk: "desk", dining_table: "dining_table", bed: "bed", balcony_chair: "balcony_chair",
  kitchen_counter: "kitchen_counter", washer: "washer", dryer: "dryer", tv_stand: "sofa", coffee_table: "coffee_table", bathroom_shelf: "bathroom_shelf", basket: "basket", sink: "kitchen_counter",
};
const SIT_REL: Record<string, string> = { desk: "sitting_at", dining_table: "sitting_at" };
const TRANSIENT = ["near", "looking_at", "reaching_toward", "walking_past", "facing", "touching"];
export const DEF: Record<string, ActivityDef> = Object.fromEntries(CATALOG.activities.map((a) => [a.name, a]));
const ACTIONS = new Set(CATALOG.actions);
const KIND: Record<string, string> = Object.fromEntries(CATALOG.objects.map((o) => [o.id, o.kind]));

export class Sim {
  lines: Line[] = [];
  runs: TruthRun[] = [];
  t: Ms;
  /** 움직이는 시간 배율(날 종류별, 제 판단: 하루 1,000~3,000줄을 맞춘다). 1분에 17~47줄인 비율은 그대로다. */
  pace = 1;
  private flushing = false;
  private quiet = 0;
  private bySignal = new Map<string, Arrow[]>();

  constructor(readonly w: World, readonly h: Habits, readonly r: Rng, t0: Ms) {
    this.t = t0;
    for (const a of w.robotFsm) {
      const xs = this.bySignal.get(a.signal) ?? [];
      xs.push(a);
      this.bySignal.set(a.signal, xs);
    }
  }

  get c(): Carry { return this.w.carry; }

  // ── 시간 ──
  /** to까지 시각을 옮긴다. 그사이 다 된 로봇 타이머를 그 시각에 처리한다. */
  tick(to: Ms): void {
    if (!this.flushing) {
      this.flushing = true;
      for (;;) {
        let i = -1;
        this.c.timers.forEach((x, j) => { if (x.due <= to && (i < 0 || x.due < this.c.timers[i].due)) i = j; });
        if (i < 0) break;
        const tm = this.c.timers.splice(i, 1)[0];
        if (this.t < tm.due) this.t = tm.due;
        this.timeout(tm.activity);
      }
      this.flushing = false;
    }
    if (this.t < to) this.t = to;
  }
  wait(sec: number): void { this.tick(this.t + Math.round(sec * 1000)); }
  until(t: Ms): void { if (t > this.t) this.tick(t); }

  emit(body: Body): Line {
    // 줄 시각은 정수 밀리초로 낸다(움직이는 동안 시간을 나눠 쓰면 소수가 생긴다). 반올림은 순서를 바꾸지 않는다.
    const line = { id: this.w.nextLineId++, t: Math.round(this.t), ...body } as Line;
    this.lines.push(line);
    if (!this.flushing && !this.quiet) this.tick(this.t + this.r.int(150, 700));
    return line;
  }
  /** 물건 하나를 들고 놓는 줄들은 같은 시각에 한 번에 낸다. 그사이 로봇 타이머가 끼어들어 놓임이 엇갈리지 않게 한다. */
  private step(fn: () => void): void {
    this.quiet++;
    try { fn(); } finally { this.quiet--; }
    if (!this.quiet && !this.flushing) this.tick(this.t + this.r.int(150, 700));
  }

  // ── 장면 ──
  on(s: string, rel: string, t: string): void {
    const k = `${s}|${rel}|${t}`;
    if (this.c.scene.has(k)) return;
    this.c.scene.add(k);
    this.emit({ kind: "scene", edge: "start", subject: s, relation: rel, target: t });
  }
  off(s: string, rel: string, t: string): void {
    const k = `${s}|${rel}|${t}`;
    if (!this.c.scene.delete(k)) return;
    this.emit({ kind: "scene", edge: "end", subject: s, relation: rel, target: t });
  }
  /** 물건의 놓임을 바꾼다. 상태(empty 등)는 옮기면 끝난다. */
  place(obj: string, cont: string): void {
    const old = this.w.placed.get(obj);
    if (old === cont) return;
    this.step(() => {
      this.endState(obj);
      this.w.placed.set(obj, cont);
      if (old) this.emit({ kind: "scene", edge: "end", subject: obj, relation: PLACED, target: old });
      this.emit({ kind: "scene", edge: "start", subject: obj, relation: PLACED, target: cont });
    });
  }
  pick(obj: string, who = "person"): void {
    this.step(() => {
      const old = this.w.placed.get(obj);
      this.endState(obj);
      this.w.placed.delete(obj);
      if (who === "person" && !this.c.holding.includes(obj)) this.c.holding.push(obj);
      if (old) this.emit({ kind: "scene", edge: "end", subject: obj, relation: PLACED, target: old });
      this.on(who, "holding", obj);
    });
  }
  put(obj: string, cont: string, who = "person"): void {
    this.step(() => {
      this.c.holding = this.c.holding.filter((x) => x !== obj);
      this.off(who, "holding", obj);
      this.place(obj, cont);
    });
  }
  setState(obj: string, rel: string): void {
    const at = this.w.placed.get(obj);
    if (!at || this.c.state.has(obj)) return;
    this.c.state.set(obj, [obj, rel, at]);
    this.on(obj, rel, at);
  }
  private endState(obj: string): void {
    const st = this.c.state.get(obj);
    if (!st) return;
    this.c.state.delete(obj);
    this.off(...st);
  }
  /** 칸의 바깥 칸(또는 방)을 바꾼다. outer = null이면 집 밖으로 나간다. */
  moveContainer(inner: string, outer: string | null): void {
    const old = this.w.inside.get(inner);
    if (old === outer) return;
    if (old) this.emit({ kind: "container", edge: "end", inner, outer: old });
    if (outer) { this.w.inside.set(inner, outer); this.emit({ kind: "container", edge: "start", inner, outer }); }
    else this.w.inside.delete(inner);
  }
  /** 칸이 있는 방(앞말 없이). 집 밖이면 null */
  roomOf(cont: string): string | null {
    let x: string | undefined = cont;
    for (let i = 0; i < 10 && x; i++) {
      if (x.startsWith(ROOM_PREFIX)) return x.slice(ROOM_PREFIX.length);
      x = this.w.inside.get(x);
    }
    return null;
  }
  /** 방 안의 칸과 그 칸에 놓인 물건 */
  thingsIn(room: string): string[] {
    const conts = CATALOG.containers.map((x) => x.id).filter((x) => this.roomOf(x) === room);
    const set = new Set(conts);
    const objs = [...this.w.placed].filter(([, at]) => set.has(at)).map(([o]) => o);
    return [...conts, ...objs];
  }
  /** 움직이는 동안의 장면 줄: 1분에 17~47줄. 사람과 둘레 칸·물건 사이의 잠깐 관계(가까이, 쳐다봄 등). */
  motion(sec: number): void {
    const room = this.c.room;
    sec *= this.pace;
    const n = room && sec > 0 ? Math.round((sec / 60) * this.r.int(17, 47)) : 0;
    if (!room || n === 0) { this.wait(Math.max(0, sec)); return; }
    const end = this.t + sec * 1000;
    const pool = this.thingsIn(room);
    const opened: [string, string, string][] = [];
    for (let i = 0; i < n; i++) {
      const left = n - i;
      if (opened.length && (opened.length >= 2 || left <= opened.length || this.r.chance(0.45))) {
        this.off(...opened.shift()!);
      } else {
        const x: [string, string, string] = ["person", this.r.pick(TRANSIENT), this.r.pick(pool)];
        if (this.c.scene.has(x.join("|"))) continue;
        this.on(...x);
        opened.push(x);
      }
      this.tick(Math.min(end, this.t + ((end - this.t) / Math.max(1, left))));
    }
    while (opened.length) this.off(...opened.shift()!);
    this.until(end);
  }

  // ── 사람 ──
  private leaveSpot(): void {
    const { spot, pose, room } = this.c;
    if (!spot) return;
    const here = this.c.open.filter((x) => x.spot === spot);
    // 손 뗀 것 중 일부는 들고 가서 바로 마무리한다(나머지는 두고 떠난다)
    const take = here.filter((x) => x.idle && !x.taking && !x.away && (x.object || PROF[x.name].doneTo) && this.r.chance(1 - this.h.leaveBehindP));
    for (const x of take) {
      x.taking = true;
      if (x.object && !PROF[x.name].fixed && this.w.placed.get(x.object) === (PROF[x.name].useAt ?? TABLE[spot])) this.pick(x.object);
    }
    this.step(() => {
      if (pose === "sit") this.off("person", SIT_REL[spot] ?? "sitting_on", spot);
      else if (pose === "lie") this.off("person", "lying_on", spot);
      else this.off("person", "standing_at", spot);
      this.c.spot = null;
      this.c.pose = null;
      if (pose !== "stand" || here.length) {
        this.c.leftRoom = room;
        this.signal("left seat");
      }
    });
    for (const x of here) {
      if (x.taking) continue;
      x.away = true;
      if (x.idle) x.left = true;
      if (x.verb) this.verbOff(x); // 자리를 뜨면 「보는 중」 같은 장면 사실은 끝난다(활동은 켜진 채)
    }
    for (const x of take) if (this.c.open.includes(x)) this.finish(x);
  }

  /** 사람을 칸 옆 자리로 옮긴다. 자리 떠남·사람 나타남·앉음 신호를 낸다. */
  goTo(spot: string, pose: Pose): void {
    if (this.c.spot === spot && this.c.pose === pose) return;
    // 떠나며 들고 간 것을 치우러 가면 다른 자리에 서게 되므로, 빈손이 될 때까지 떠난다
    for (let i = 0; i < 5 && this.c.spot; i++) this.leaveSpot();
    const room = this.roomOf(spot);
    if (room && room !== this.c.room) {
      if (this.c.room) this.off("person", "in", ROOM_PREFIX + this.c.room);
      this.motion(this.r.int(3, 8));
      this.step(() => {
        this.c.room = room;
        this.on("person", "in", ROOM_PREFIX + room);
        if (this.c.leftRoom === room) { this.c.leftRoom = null; this.signal("person appeared"); }
      });
    } else this.motion(this.r.int(1, 4));
    this.c.spot = spot;
    this.c.pose = pose;
    if (pose === "sit") {
      // 앉는 장면과 「앉음」 신호 사이에 로봇 타이머가 끼어들지 않게 한 덩어리로 낸다
      this.step(() => {
        this.on("person", SIT_REL[spot] ?? "sitting_on", spot);
        this.c.leftRoom = null;
        this.signal("sat down");
      });
    } else if (pose === "lie") this.on("person", "lying_on", spot);
    else this.on("person", "standing_at", spot);
    // 그 자리에서 하던 일로 돌아온다
    for (const x of this.c.open) {
      if (x.spot !== spot) continue;
      x.away = false;
      if (x.verb) this.on(...x.verb);
    }
  }

  leaveHome(): void {
    for (let i = 0; i < 5 && this.c.spot; i++) this.leaveSpot();
    if (this.c.room) this.off("person", "in", ROOM_PREFIX + this.c.room);
    this.c.room = null;
    this.c.home = false;
  }
  arriveHome(room = "living_room"): void {
    this.c.home = true;
    this.c.room = room;
    this.step(() => {
      this.on("person", "in", ROOM_PREFIX + room);
      if (this.c.leftRoom === room) { this.c.leftRoom = null; this.signal("person appeared"); }
    });
    this.motion(this.r.int(10, 30));
  }

  // ── 활동 ──
  open(name: string): OpenRun | undefined { return this.c.open.find((x) => x.name === name); }

  /** 쓸 수 있는 물건: 그 종류이고, 손에 없고, 켜진 활동이 쓰고 있지 않은 것. 가져올 칸에 있는 것을 먼저 고른다. */
  freeObject(kind: string, src: string[] = []): string | undefined {
    const busy = new Set(this.c.open.map((x) => x.object));
    const ok = CATALOG.objects.map((o) => o.id).filter((o) => KIND[o] === kind && !busy.has(o) && !this.c.holding.includes(o) && this.roomOf(this.w.placed.get(o) ?? "") !== null);
    const pref = ok.filter((o) => src.includes(this.w.placed.get(o)!));
    // 버린 것(쓰레기통 안)은 다시 쓰지 않는다. 그릇은 가져올 칸에 없으면 싱크대 등 다른 데서 집는다.
    return (pref.length ? pref : ok.filter((o) => this.w.placed.get(o) !== "trash_bin"))[0];
  }

  /** 활동을 켠다: 시작 신호 → 활동 시작 줄 → 「사람 → 하는 일」 장면. 이미 켜져 있으면 아무것도 안 한다. */
  start(name: string, object?: string): OpenRun | null {
    if (this.open(name)) return null;
    const p = PROF[name];
    this.signal(DEF[name].startSignal, object);
    const line = this.emit({ kind: "activity", edge: "start", activity: name });
    const truth: TruthRun = { activity: name, start: line.t, end: null, how: null };
    this.runs.push(truth);
    const run: OpenRun = {
      name, truth, object, room: this.c.room ?? p.room, spot: this.c.spot ?? p.spot,
      idle: false, away: false, left: false, taking: false, until: null, verb: null,
    };
    this.c.open.push(run);
    const target = p.target ?? object ?? p.prop;
    if (p.verb && target) { run.verb = ["person", p.verb, target]; this.on(...run.verb); }
    return run;
  }
  /** 손을 뗀다(다 마심, 그만 봄). 마시던 그릇은 비었다는 상태를 낸다. */
  disengage(run: OpenRun): void {
    if (run.idle || !this.c.open.includes(run)) return;
    run.idle = true;
    if (this.c.spot !== run.spot) run.left = true;
    this.verbOff(run);
    run.verb = null;
    if (run.object && ["glass", "mug", "teacup", "beer_can", "plate"].includes(KIND[run.object])) this.setState(run.object, "empty");
  }
  /** 「사람 → 하는 일」을 닫는다. 같은 장면 사실을 쓰는 다른 켜진 활동이 자리에 있으면 그대로 둔다. */
  private verbOff(run: OpenRun): void {
    const v = run.verb;
    if (!v) return;
    const k = v.join("|");
    if (this.c.open.some((x) => x !== run && x.verb?.join("|") === k && !x.away && x.spot === this.c.spot)) return;
    this.off(...v);
  }
  private endRun(run: OpenRun, how: "finished" | "left" | "switched"): void {
    if (!this.c.open.includes(run)) return;
    this.verbOff(run);
    run.verb = null;
    const line = this.emit({ kind: "activity", edge: "end", activity: run.name });
    run.truth.end = line.t;
    run.truth.how = how;
    this.c.open = this.c.open.filter((x) => x !== run);
    this.c.timers = this.c.timers.filter((x) => x.activity !== run.name);
  }
  /** 사람이 직접 마무리한다: 물건을 들고 마무리 칸으로 가서 놓고, 마무리 신호를 낸다. 도움 없는 활동은 멈춤 신호로 끝낸다. */
  finish(run: OpenRun): void {
    if (!this.c.open.includes(run)) return;
    const p = PROF[run.name];
    run.taking = true;
    if (run.object && p.doneTo && !p.fixed) {
      if (!this.c.holding.includes(run.object)) {
        const at = this.w.placed.get(run.object);
        if (at && at !== TABLE[this.c.spot ?? ""]) this.goTo(at, "stand");
        this.pick(run.object);
      }
      this.goTo(p.doneTo, "stand");
      this.put(run.object, p.doneTo);
    } else if (p.doneTo) this.goTo(p.doneTo, "stand");
    if (!this.c.open.includes(run)) return; // 걸어가는 사이 로봇이 먼저 마무리했다
    if (run.name === "washing_dishes") this.rackDishes("person");
    const how = run.left ? "left" : "finished";
    this.signal(DEF[run.name].help?.finishSignal ?? DEF[run.name].stopSignal, run.object);
    this.endRun(run, how);
  }
  /** 마무리하지 않고 다른 일로 넘어가며 멈춘다: 멈춤 신호 → 끝 줄. 도움 있는 활동은 「끝」 = 마무리라서 마무리로 끝낸다. */
  stop(run: OpenRun): void {
    if (!this.c.open.includes(run)) return;
    if (DEF[run.name].help) { this.finish(run); return; }
    this.signal(DEF[run.name].stopSignal, run.object);
    this.endRun(run, "switched");
  }
  /** 싱크대의 그릇을 건조대로 옮긴다(설거지 마무리). */
  private rackDishes(who: string): void {
    for (const [o, at] of [...this.w.placed]) {
      if (at !== "sink" || KIND[o] === "dish_tub") continue;
      this.pick(o, who);
      this.put(o, "dish_rack", who);
    }
  }

  // ── 신호와 로봇 ──
  /** 신호 줄을 내고, 로봇 지도에서 울리는 화살표를 탄다. only가 있으면 그 활동의 화살표만 본다. */
  signal(name: string, object?: string, only?: string): Line {
    let s!: Line;
    // 신호 줄과 그 울림 줄들은 같은 시각에 한 덩어리로 낸다(그사이 로봇 타이머가 끼어들지 않는다)
    this.step(() => { s = this.emit({ kind: "signal", name, ...(object ? { object } : {}) }); this.fireArrows(name, s, only); });
    return s;
  }
  /** 활동마다 「ongoing/done」 상태를 보고 울리는 화살표를 탄다. 앞 화살표가 상태를 바꿨을 수 있어 화살표마다 다시 본다. */
  private fireArrows(name: string, s: Line, only?: string): void {
    for (const a of this.bySignal.get(name) ?? []) {
      const act = a.from.slice(0, a.from.lastIndexOf(" "));
      if (only && act !== only) continue;
      if (a.from !== `${act} ${this.open(act) ? "ongoing" : "done"}`) continue;
      this.emit({ kind: "fire", signal: name, arrow: a.key, version: this.w.version, cause: s.id });
      if (a.action === "Start_Timer") {
        const sec = a.timerSec ?? this.w.robotFsm.find((b) => b.from === a.from && b.signal === "Timeout")?.timerSec;
        if (sec === undefined) continue;
        this.c.timers = this.c.timers.filter((x) => x.activity !== act);
        this.c.timers.push({ activity: act, due: s.t + sec * 1000 });
      } else if (a.action === "Stop_Timer") {
        this.c.timers = this.c.timers.filter((x) => x.activity !== act);
      } else if (a.action && ACTIONS.has(a.action)) {
        const run = this.open(act);
        if (run) this.robot(run, a);
      }
    }
  }
  private timeout(act: string): void {
    const run = this.open(act);
    if (run) this.signal("Timeout", run.object, act);
  }
  /**
   * 로봇이 화살표대로 움직인다: 로봇 줄을 낸다. 그 활동의 도움 행동이고 도착 상태가 「그 활동 done」일 때만
   * 물건을 옮기고 활동을 끝낸다(두고 떠남). 아니면(잘못된 화살표) 줄만 남고 활동은 그대로다 → 질문 F의 헛울림 재료.
   */
  private robot(run: OpenRun, a: Arrow): void {
    // 사람 손에 있는 물건은 로봇이 건드리지 않는다(실제 로봇도 대상이 손에 있으면 검사가 막혀 기다린다): 울림 줄만 남고 사람이 마무리한다
    if (run.object && this.c.holding.includes(run.object)) return;
    this.emit({ kind: "robot", action: a.action!, arrow: a.key, ...(run.object ? { object: run.object } : {}) });
    if (a.to !== `${run.name} done` || a.action !== DEF[run.name].help?.action) return;
    const to = PROF[run.name].doneTo;
    if (run.object && to && !PROF[run.name].fixed) {
      this.pick(run.object, "robot");
      this.put(run.object, to, "robot");
    }
    if (run.name === "washing_dishes") this.rackDishes("robot");
    this.endRun(run, "left");
  }
}
