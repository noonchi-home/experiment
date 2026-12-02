/**
 * 물건 세계가 바뀌는 집안일(설계 6.4절 「물건 세계」, 제 판단으로 날짜를 정함).
 * 그날 집에서 쉬는 시간이 시작될 때 사람이 직접 한다(day.ts의 Errand). 못 하면(컵을 쓰는 중 등) 다음 날로 미룬다.
 * - 2월: 서랍 속 상자를 옷장 속 상자에 넣어 6겹을 만든다(작은 상자 b ⊂ 작은 상자 a ⊂ 상자 a ⊂ 상자 c ⊂ 상자 b ⊂ 옷장)
 * - 3월·9월: 컵을 새로 산다. 5월·11월: 컵을 깨뜨려 버린다
 * - 7월: 소파·탁자·TV장을 작은방으로 옮긴다
 * - 10월: 작은 상자를 침대 옆 서랍으로 꺼냈다가 11월에 다시 넣는다
 * - 여행 전날 여권을 가방에 넣고, 돌아온 날 상자에 다시 넣는다
 */
import { ROOM_PREFIX } from "../records";
import type { Sim } from "./day-engine";
import type { DayPlan } from "./year";

export interface Job {
  name: string;
  /** 했으면 true. false면 다음 날 다시 해 본다 */
  run(s: Sim): boolean;
  /** 이 날(시작에서 며칠째)부터는 안 한다 */
  last?: number;
}

const busy = (s: Sim, obj: string): boolean => s.c.open.some((x) => x.object === obj) || s.c.holding.includes(obj);

/** 물건을 지금 칸에서 집어 to 칸에 둔다 */
function moveObj(s: Sim, obj: string, to: string): boolean {
  const at = s.w.placed.get(obj);
  if (!at || at === to || busy(s, obj) || !s.roomOf(at) || !s.roomOf(to)) return false;
  s.goTo(at, "stand");
  s.pick(obj);
  s.goTo(to, "stand");
  s.put(obj, to);
  return true;
}

/** 칸(상자)을 들어서 다른 칸에 넣는다. 드는 동안은 어느 칸에도 없다 */
function carryBox(s: Sim, inner: string, outer: string): boolean {
  if (!s.roomOf(inner) || !s.roomOf(outer) || s.w.inside.get(inner) === outer) return false;
  s.goTo(inner, "stand");
  s.on("person", "holding", inner);
  s.moveContainer(inner, null);
  s.goTo(outer, "stand");
  s.moveContainer(inner, outer);
  s.off("person", "holding", inner);
  return true;
}

function buy(s: Sim, obj: string): boolean {
  if (s.w.placed.has(obj)) return true;
  s.goTo("cupboard", "stand");
  s.motion(s.r.int(20, 40)); // 포장을 뜯는다
  s.pick(obj);
  s.put(obj, "cupboard");
  return true;
}

/** 컵을 떨어뜨려 깨뜨리고 쓰레기통에 버린다. 그 뒤로는 다시 쓰지 않는다 */
function breakCup(s: Sim, obj: string): boolean {
  const at = s.w.placed.get(obj);
  if (!at || at === "trash_bin" || busy(s, obj) || !s.roomOf(at)) return false;
  s.goTo(at, "stand");
  s.pick(obj);
  s.motion(s.r.int(10, 30)); // 깨진 조각을 줍는다
  s.goTo("trash_bin", "stand");
  s.put(obj, "trash_bin");
  return true;
}

const FIXED: [string, Job][] = [
  ["02-07", { name: "nest boxes six deep", run: (s) => carryBox(s, "box_a", "box_c") && (moveObj(s, "charger_1", "box_a") || true) }],
  ["03-14", { name: "buy glass_3", run: (s) => buy(s, "glass_3") }],
  ["05-20", { name: "break glass_1", run: (s) => breakCup(s, "glass_1") }],
  ["07-11", {
    name: "move sofa to small room",
    run: (s) => {
      s.goTo("sofa", "stand");
      for (const c of ["sofa", "coffee_table", "tv_stand"]) { s.motion(s.r.int(40, 90)); s.moveContainer(c, `${ROOM_PREFIX}small_room`); }
      s.goTo("bookshelf", "stand");
      return true;
    },
  }],
  ["09-05", { name: "buy mug_3", run: (s) => buy(s, "mug_3") }],
  ["10-10", { name: "take small box out to nightstand drawer", run: (s) => carryBox(s, "small_box_a", "nightstand_drawer") }],
  ["11-14", { name: "break mug_1", run: (s) => breakCup(s, "mug_1") }],
  ["11-21", { name: "put small box back", run: (s) => carryBox(s, "small_box_a", "box_a") }],
];

/** i번째 날에 새로 생기는 집안일 */
export function errandsFor(i: number, iso: string, plan: DayPlan[]): Job[] {
  const jobs = FIXED.filter(([md]) => md === iso.slice(5)).map(([, j]) => j);
  if (plan[i + 1]?.kind === "away" && plan[i].kind !== "away") {
    jobs.push({ name: "pack passport", run: (s) => moveObj(s, "passport_1", "bag"), last: i + 1 });
  }
  if (i > 0 && plan[i - 1].kind === "away" && plan[i].kind !== "away") {
    jobs.push({ name: "unpack passport", run: (s) => s.w.placed.get("passport_1") !== "bag" || moveObj(s, "passport_1", "small_box_b") });
  }
  return jobs;
}
