import { describe, it, expect } from "vitest";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import { DAY_MS, PLACED, ROOM_PREFIX, WINDOW_MS, type Arrow, type Dropped, type Line } from "../scripts/graphdb-bench/records";
import { COLUMNS, DAY_QUESTIONS, sameAnswer, toAnswer, type Answers } from "../scripts/graphdb-bench/questions";
import { oracle } from "../scripts/graphdb-bench/oracle";
import { simulateYear } from "../scripts/graphdb-bench/life/year";

const T0 = Date.UTC(2026, 0, 10) - 9 * 3600_000; // 2026-01-10 00:00 서울 시각
const S = 1000, M = 60_000, H = 3_600_000;

type Body = Line extends infer L ? (L extends Line ? Omit<L, "id"> : never) : never;
/** 손으로 쓴 줄에 id를 1부터 차례로 붙인다(시각순으로 써야 한다). */
function mk(...bodies: Body[]): Line[] {
  return bodies.map((b, i) => ({ id: i + 1, ...b }) as Line);
}
const put = (t: number, edge: "start" | "end", subject: string, target: string): Body => ({ t, kind: "scene", edge, subject, relation: PLACED, target });
const see = (t: number, edge: "start" | "end", subject: string, relation: string, target: string): Body => ({ t, kind: "scene", edge, subject, relation, target });
const box = (t: number, edge: "start" | "end", inner: string, outer: string): Body => ({ t, kind: "container", edge, inner, outer });
const act = (t: number, edge: "start" | "end", activity: string): Body => ({ t, kind: "activity", edge, activity });
const sig = (t: number, name: string, object?: string): Body => ({ t, kind: "signal", name, ...(object ? { object } : {}) });
const robot = (t: number, action: string, object?: string): Body => ({ t, kind: "robot", action, arrow: "x|Timeout|y|" + action, ...(object ? { object } : {}) });
const fire = (t: number, arrow: string, version: number): Body => ({ t, kind: "fire", signal: arrow.split("|")[1], arrow, version, cause: 0 });
const night = (t: number, version: number, arrows: string[], dropped: Dropped[] = []): Body => ({
  t, kind: "night", version, day: `v${version}`, dropped,
  arrows: arrows.map((key): Arrow => { const [from, signal, to, action] = key.split("|"); return { key, from, signal, to, ...(action ? { action } : {}), evidence: [] }; }),
});

describe("graphdb-bench 질문과 정답 계산기", () => {
  it("A: last placed container", () => {
    const o = oracle(mk(
      put(T0 + 1 * M, "start", "glass_1", "coffee_table"),
      put(T0 + 5 * M, "end", "glass_1", "coffee_table"),
      put(T0 + 5 * M, "start", "glass_1", "sink"),
      put(T0 + 7 * M, "end", "glass_1", "sink"), // 사람이 들었다: 마지막 놓인 칸은 여전히 싱크대
    ), CATALOG);
    expect(o.ask("A", { object: "glass_1", t: T0 })).toBeNull();
    expect(o.ask("A", { object: "glass_1", t: T0 + 3 * M })).toEqual({ container: "coffee_table" });
    expect(o.ask("A", { object: "glass_1", t: T0 + 5 * M })).toEqual({ container: "sink" });
    expect(o.ask("A", { object: "glass_1", t: T0 + 9 * M })).toEqual({ container: "sink" });
  });

  it("B: walks 3 levels to the room", () => {
    const o = oracle(mk(
      box(T0, "start", "wardrobe", `${ROOM_PREFIX}bedroom`),
      box(T0, "start", "nightstand_drawer", "wardrobe"),
      box(T0, "start", "box_a", "nightstand_drawer"),
      put(T0 + 1 * M, "start", "passport_1", "box_a"),
      box(T0 + 10 * M, "end", "nightstand_drawer", "wardrobe"),
      box(T0 + 10 * M, "start", "nightstand_drawer", `${ROOM_PREFIX}small_room`),
    ), CATALOG);
    expect(o.ask("B", { object: "passport_1", t: T0 + 9 * M })).toEqual({ chain: ["box_a", "nightstand_drawer", "wardrobe"], room: "bedroom" });
    // 칸 관계는 [시작, 끝): 바뀐 시각에는 새 관계를 따른다
    expect(o.ask("B", { object: "passport_1", t: T0 + 10 * M })).toEqual({ chain: ["box_a", "nightstand_drawer"], room: "small_room" });
    // 바깥 칸이 없는 칸: 방은 null
    const o2 = oracle(mk(put(T0, "start", "keys_1", "bag")), CATALOG);
    expect(o2.ask("B", { object: "keys_1", t: T0 + M })).toEqual({ chain: ["bag"], room: null });
  });

  it("C: counts end→start within N sec", () => {
    const t = T0 + 40 * DAY_MS;
    const o = oracle(mk(
      act(t - 35 * DAY_MS, "end", "cooking"), act(t - 35 * DAY_MS + 10 * S, "start", "eating"), // 30일 밖
      act(t - 3 * H, "end", "cooking"), act(t - 3 * H + 30 * S, "start", "eating"), // 30초 → 셈
      act(t - 2 * H, "end", "cooking"), act(t - 2 * H + 90 * S, "start", "eating"), // 90초 → 안 셈
      act(t - 1 * H, "end", "cooking"), act(t - 1 * H + 60 * S, "start", "eating"), // 딱 60초 → 셈
      act(t - 10 * S, "end", "cooking"), // t 뒤에 시작 줄이 없다 → 안 셈
      act(t + 20 * S, "start", "eating"), // t 뒤 줄은 보지 않는다
    ), CATALOG);
    expect(o.ask("C", { from: "cooking", to: "eating", withinSec: 60, t })).toBe(2);
    expect(o.ask("C", { from: "eating", to: "cooking", withinSec: 60, t })).toBe(0);
  });

  it("D: mean and even-count median", () => {
    const t = T0 + 2 * DAY_MS;
    const o = oracle(mk(
      sig(T0 + 1 * M, "left seat"), sig(T0 + 2 * M, "sat down"), // 활동 밖 → 안 셈
      act(T0 + 10 * M, "start", "drinking"),
      sig(T0 + 11 * M, "left seat"), sig(T0 + 11 * M + 10 * S, "sat down"), // 10초
      sig(T0 + 12 * M, "left seat"), sig(T0 + 12 * M + 20 * S, "person appeared"), // 20초
      sig(T0 + 13 * M, "left seat"), sig(T0 + 13 * M + 5 * S, "put glass in sink"), sig(T0 + 13 * M + 40 * S, "sat down"), // 40초
      sig(T0 + 14 * M, "left seat"), sig(T0 + 14 * M + 90 * S, "sat down"), // 90초
      sig(T0 + 20 * M, "left seat"), // 끝 전에 돌아오지 않음 → 뺀다
      act(T0 + 21 * M, "end", "drinking"),
      sig(T0 + 22 * M, "sat down"),
    ), CATALOG);
    expect(o.ask("D", { activity: "drinking", t })).toEqual({ n: 4, meanSec: 40, medianSec: 30 });
    expect(o.ask("D", { activity: "reading", t })).toEqual({ n: 0, meanSec: null, medianSec: null });
  });

  it("E: finishing signal without robot action is a miss", () => {
    const t = T0 + 40 * DAY_MS;
    const o = oracle(mk(
      act(t - 35 * DAY_MS, "start", "drinking"), sig(t - 35 * DAY_MS + M, "put glass in sink", "glass_1"), act(t - 35 * DAY_MS + 2 * M, "end", "drinking"), // 30일 밖
      robot(t - 10 * H, "clear cup", "glass_1"), // 앞 실행의 로봇 행동은 이번 실행과 상관없다
      act(t - 9 * H, "start", "drinking"), sig(t - 8 * H, "put glass in sink", "glass_1"), act(t - 8 * H + S, "end", "drinking"), // 놓침
      act(t - 7 * H, "start", "drinking"), robot(t - 6 * H, "clear cup", "glass_2"), sig(t - 5 * H, "put glass in sink", "glass_1"), act(t - 5 * H + S, "end", "drinking"), // 다른 물건 → 놓침
      act(t - 4 * H, "start", "drinking"), robot(t - 3 * H, "clear cup", "glass_1"), sig(t - 3 * H + M, "put glass in sink", "glass_1"), act(t - 3 * H + 2 * M, "end", "drinking"), // 도움 받음
      sig(t - 2 * H, "put glass in sink", "glass_1"), // 실행 밖 → 안 셈
      act(t - 90 * M, "start", "watching_tv"), sig(t - 60 * M, "turned off tv", "tv_1"), act(t - 60 * M + S, "end", "watching_tv"), // 놓침
      act(t - 30 * M, "start", "reading"), sig(t - 20 * M, "reading stopped"), act(t - 20 * M + S, "end", "reading"), // 마무리 신호 아님
    ), CATALOG);
    expect(o.ask("E", { t })).toEqual([
      { t: t - 8 * H, activity: "drinking", action: "clear cup", object: "glass_1" },
      { t: t - 5 * H, activity: "drinking", action: "clear cup", object: "glass_1" },
      { t: t - 60 * M, activity: "watching_tv", action: "turn off tv", object: "tv_1" },
    ]);
  });

  it("F: false fire when next change ≠ arrow.to", () => {
    const read = "reading done|sat down|reading ongoing|", leave = "drinking ongoing|left seat|drinking done|";
    const timer = "drinking ongoing|left seat|drinking ongoing|Start_Timer", help = "drinking ongoing|Timeout|drinking done|clear cup";
    const t = T0 + 40 * DAY_MS;
    const o = oracle(mk(
      fire(T0 + H, read, 0), act(T0 + H + S, "start", "eating"), // 판본 0(밤 줄 없음) → 안 셈
      night(t - 35 * DAY_MS, 1, [read]), fire(t - 35 * DAY_MS + H, read, 1), act(t - 35 * DAY_MS + H + S, "start", "eating"), // 30일 밖 판본
      night(t - 2 * DAY_MS, 2, [read, leave, timer, help]),
      fire(t - 47 * H, read, 2), act(t - 47 * H + 5 * S, "start", "reading"), // 맞음
      fire(t - 46 * H, read, 2), act(t - 46 * H + 5 * S, "start", "eating"), // 헛울림: 다른 활동이 먼저 바뀜
      act(t - 45 * H, "start", "drinking"),
      fire(t - 44 * H, timer, 2), // 출발 = 도착 → 안 셈
      fire(t - 44 * H, leave, 2), act(t - 44 * H + 3 * S, "start", "reading"), // 헛울림
      fire(t - 43 * H, help, 2), act(t - 43 * H, "end", "drinking"), // 같은 시각, 줄 순서로 뒤 → 맞음
      fire(t - 30 * M, read, 2), // 그 뒤 활동 줄이 t 전에 없다 → 울림만 셈
      act(t + M, "start", "eating"),
    ), CATALOG);
    expect(o.ask("F", { t })).toEqual([
      { version: 2, arrow: help, fires: 1, falseFires: 0 },
      { version: 2, arrow: leave, fires: 1, falseFires: 1 },
      { version: 2, arrow: read, fires: 3, falseFires: 1 },
    ]);
  });

  it("G: hops back to the dropping version; null when arrow still present", () => {
    const K = "drinking ongoing|Timeout|drinking done|clear cup";
    const o = oracle(mk(
      night(T0 + 1 * DAY_MS, 1, [K]),
      night(T0 + 2 * DAY_MS, 2, [], [{ key: K, evidence: [5, 3] }]),
      night(T0 + 3 * DAY_MS, 3, [K]),
      night(T0 + 4 * DAY_MS, 4, [], [{ key: K, evidence: [] }]),
      night(T0 + 5 * DAY_MS, 5, []),
      night(T0 + 6 * DAY_MS, 6, []),
    ), CATALOG);
    const g = (t: number) => o.ask("G", { activity: "drinking", action: "clear cup", t });
    expect(g(T0 + 12 * H)).toBeNull(); // 밤 줄 전(판본 0): 뺀 판본이 없다
    expect(g(T0 + 1 * DAY_MS + H)).toBeNull(); // 판본 1에 있음
    expect(g(T0 + 2 * DAY_MS)).toEqual({ dropVersion: 2, hops: 0, evidence: [3, 5] }); // 밤 줄 시각 = 그 판본
    expect(g(T0 + 3 * DAY_MS + H)).toBeNull(); // 다시 생김
    expect(g(T0 + 6 * DAY_MS + H)).toEqual({ dropVersion: 4, hops: 2, evidence: [] });
    expect(o.ask("G", { activity: "eating", action: "clear plate", t: T0 + 6 * DAY_MS + H })).toBeNull(); // 뺀 적 없음
  });

  it("H: top 3 by overlap, ties by name", () => {
    const o = oracle(mk(
      put(T0, "start", "remote_1", "coffee_table"),
      put(T0 + 10 * M, "start", "glasses_1", "coffee_table"),
      put(T0 + 20 * M, "start", "book_1", "coffee_table"),
      put(T0 + 30 * M, "start", "phone_1", "sofa"),
      put(T0 + 50 * M, "start", "keys_1", "coffee_table"),
      put(T0 + 60 * M, "end", "glasses_1", "coffee_table"), put(T0 + 60 * M, "start", "glasses_1", "desk"),
      put(T0 + 70 * M, "start", "wallet_1", "coffee_table"),
      see(T0 + 80 * M, "start", "person", "holding", "phone_1"),
      put(T0 + 100 * M, "end", "remote_1", "coffee_table"), put(T0 + 100 * M, "end", "keys_1", "coffee_table"),
      put(T0 + 100 * M, "start", "keys_1", "bag"),
      put(T0 + 100 * M, "end", "wallet_1", "coffee_table"),
    ), CATALOG);
    expect(o.ask("H", { object: "remote_1", t: T0 + 131 * M, unseenMin: 30 })).toEqual([
      { object: "book_1", overlapSec: 80 * 60, container: "coffee_table" },
      { object: "glasses_1", overlapSec: 50 * 60, container: "desk" },
      { object: "keys_1", overlapSec: 50 * 60, container: "bag" },
    ]);
    // 마지막으로 보인 지 30분이 안 지났다
    expect(o.ask("H", { object: "remote_1", t: T0 + 120 * M, unseenMin: 30 })).toEqual([]);
    // subject가 아니라 target으로 보인 것도 「보인 때」다: phone_1은 80분에 보였다
    expect(o.ask("H", { object: "phone_1", t: T0 + 100 * M, unseenMin: 30 })).toEqual([]);
  });

  it("open interval at cut", () => {
    // 3달로 자른 끝처럼 끝 줄이 없는 놓임·칸 관계·활동
    const o = oracle(mk(
      box(T0, "start", "box_a", "wardrobe"), box(T0, "start", "wardrobe", `${ROOM_PREFIX}bedroom`),
      put(T0 + M, "start", "spare_key_1", "box_a"),
      put(T0 + 2 * M, "start", "medicine_1", "box_a"),
      act(T0 + 3 * M, "start", "drinking"),
      sig(T0 + 4 * M, "left seat"), sig(T0 + 4 * M + 30 * S, "sat down"),
      sig(T0 + 5 * M, "left seat"), // 돌아오지 않은 채 잘림 → 뺀다
    ), CATALOG);
    const t = T0 + 3 * H;
    expect(o.ask("A", { object: "spare_key_1", t })).toEqual({ container: "box_a" });
    expect(o.ask("B", { object: "spare_key_1", t })).toEqual({ chain: ["box_a", "wardrobe"], room: "bedroom" });
    expect(o.ask("D", { activity: "drinking", t })).toEqual({ n: 1, meanSec: 30, medianSec: 30 });
    // 열린 놓임은 t까지 겹친다: spare_key_1이 마지막으로 보인 때는 T0 + M
    expect(o.ask("H", { object: "spare_key_1", t, unseenMin: 60 })).toEqual([
      { object: "medicine_1", overlapSec: (3 * H - 2 * M) / S, container: "box_a" },
    ]);
  });

  it("unknown object", () => {
    const o = oracle(mk(put(T0, "start", "glass_1", "sink")), CATALOG);
    for (const object of ["glass_3", "no_such_thing"]) {
      expect(o.ask("A", { object, t: T0 + H })).toBeNull();
      expect(o.ask("B", { object, t: T0 + H })).toBeNull();
      expect(o.ask("H", { object, t: T0 + H, unseenMin: 1 })).toEqual([]);
    }
  });

  it("tie order", () => {
    const t = T0 + 2 * DAY_MS;
    const a1 = "reading done|sat down|reading ongoing|", a2 = "eating done|sat down|eating ongoing|";
    const o = oracle(mk(
      night(T0 + DAY_MS, 7, [a1, a2]),
      act(T0 + DAY_MS + H, "start", "eating"), act(T0 + DAY_MS + H, "start", "drinking"),
      sig(T0 + DAY_MS + 2 * H, "put plate in sink", "plate_1"), sig(T0 + DAY_MS + 2 * H, "put glass in sink", "glass_1"),
      act(T0 + DAY_MS + 2 * H + S, "end", "eating"), act(T0 + DAY_MS + 2 * H + S, "end", "drinking"),
      fire(T0 + DAY_MS + 3 * H, a2, 7), fire(T0 + DAY_MS + 3 * H, a1, 7), act(T0 + DAY_MS + 3 * H + S, "start", "reading"),
    ), CATALOG);
    expect(o.ask("E", { t }).map((e) => e.activity)).toEqual(["drinking", "eating"]);
    expect(o.ask("F", { t })).toEqual([
      { version: 7, arrow: a2, fires: 1, falseFires: 1 },
      { version: 7, arrow: a1, fires: 1, falseFires: 0 },
    ]);
  });

  it("crosses midnight", () => {
    // 잠들기 23:30 ~ 07:00, 03:00에 화장실 다녀옴(5분)
    const d = T0 + 31 * DAY_MS;
    const t = d + 8 * H;
    const o = oracle(mk(
      act(t - WINDOW_MS - 1, "end", "cooking"), // 창 1밀리초 밖 → 안 셈
      act(t - WINDOW_MS, "end", "cooking"), // 창 시작 딱 그 시각 → 셈
      act(t - WINDOW_MS + 2 * S, "start", "eating"),
      act(d - 30 * M, "start", "sleeping"),
      sig(d + 3 * H, "left seat"), sig(d + 3 * H + 5 * M, "person appeared"),
      act(d + 7 * H, "end", "sleeping"),
    ), CATALOG);
    expect(o.ask("D", { activity: "sleeping", t })).toEqual({ n: 1, meanSec: 300, medianSec: 300 });
    expect(o.ask("C", { from: "cooking", to: "eating", withinSec: 60, t })).toBe(1);
  });

  it("toAnswer turns COLUMNS rows into Answers", () => {
    expect(COLUMNS.G).toEqual(["drop_version", "hops", "evidence"]);
    expect(DAY_QUESTIONS).toEqual(["A", "B", "H"]);
    expect(toAnswer.A([])).toBeNull();
    expect(toAnswer.A([{ container: "sink" }])).toEqual({ container: "sink" });
    expect(toAnswer.B([])).toBeNull();
    expect(toAnswer.B([
      { depth: 2, container: "drawer", room: null }, { depth: 3, container: "wardrobe", room: "bedroom" }, { depth: 1, container: "box_a", room: null },
    ])).toEqual({ chain: ["box_a", "drawer", "wardrobe"], room: "bedroom" });
    expect(toAnswer.C([{ n: 3 }])).toBe(3);
    expect(toAnswer.D([{ n: 0, mean_sec: null, median_sec: null }])).toEqual({ n: 0, meanSec: null, medianSec: null });
    expect(toAnswer.D([{ n: 2, mean_sec: 1.5, median_sec: 1.5 }])).toEqual({ n: 2, meanSec: 1.5, medianSec: 1.5 });
    expect(toAnswer.E([
      { t: 20, activity: "eating", action: "clear plate", object: "plate_1" }, { t: 10, activity: "drinking", action: "clear cup", object: null },
    ])).toEqual([
      { t: 10, activity: "drinking", action: "clear cup", object: null }, { t: 20, activity: "eating", action: "clear plate", object: "plate_1" },
    ]);
    // 같은 시각·같은 활동이면 물건 이름 순서
    expect(toAnswer.E([
      { t: 10, activity: "drinking", action: "clear cup", object: "glass_2" }, { t: 10, activity: "drinking", action: "clear cup", object: "glass_1" },
    ]).map((x) => x.object)).toEqual(["glass_1", "glass_2"]);
    expect(toAnswer.F([{ version: 3, arrow: "b", fires: 2, false_fires: 1 }, { version: 3, arrow: "a", fires: 1, false_fires: 0 }]))
      .toEqual([{ version: 3, arrow: "a", fires: 1, falseFires: 0 }, { version: 3, arrow: "b", fires: 2, falseFires: 1 }]);
    expect(toAnswer.G([])).toBeNull();
    expect(toAnswer.G([{ drop_version: 4, hops: 2, evidence: null }])).toEqual({ dropVersion: 4, hops: 2, evidence: [] });
    expect(toAnswer.G([{ drop_version: 4, hops: 2, evidence: 9 }, { drop_version: 4, hops: 2, evidence: 3 }])).toEqual({ dropVersion: 4, hops: 2, evidence: [3, 9] });
    expect(toAnswer.H([{ object: "b", overlap_sec: 5, container: null }, { object: "a", overlap_sec: 5, container: "sink" }, { object: "c", overlap_sec: 9, container: "bag" }]))
      .toEqual([{ object: "c", overlapSec: 9, container: "bag" }, { object: "a", overlapSec: 5, container: "sink" }, { object: "b", overlapSec: 5, container: null }]);
    // 초 값은 1e-6 차이까지 같다
    const d: Answers["D"] = { n: 2, meanSec: 1.5, medianSec: 1.5 };
    expect(sameAnswer("D", d, { ...d, meanSec: 1.5 + 1e-9 })).toBe(true);
    expect(sameAnswer("D", d, { ...d, meanSec: 1.5001 })).toBe(false);
    expect(sameAnswer("G", null, { dropVersion: 1, hops: 0, evidence: [] })).toBe(false);
    expect(sameAnswer("G", null, null)).toBe(true);
    expect(sameAnswer("E", [], [])).toBe(true);
  });

  it("toAnswer throws on null or empty in a never-nullable column", () => {
    // 질문 글이 틀려 빈 값이 오면 0이나 "null"로 바뀌어 맞는 답처럼 보이지 않게 한다
    expect(() => toAnswer.A([{ container: null }])).toThrow();
    expect(() => toAnswer.B([{ depth: 1, container: "", room: null }])).toThrow();
    expect(() => toAnswer.B([{ depth: null, container: "box_a", room: null }])).toThrow();
    expect(() => toAnswer.C([{ n: null }])).toThrow();
    expect(() => toAnswer.D([{ n: null, mean_sec: null, median_sec: null }])).toThrow();
    expect(() => toAnswer.E([{ t: 1, activity: "", action: "clear cup", object: null }])).toThrow();
    expect(() => toAnswer.E([{ t: null, activity: "drinking", action: "clear cup", object: null }])).toThrow();
    expect(() => toAnswer.F([{ version: null, arrow: "a", fires: 1, false_fires: 0 }])).toThrow();
    expect(() => toAnswer.F([{ version: 1, arrow: "a", fires: 1, false_fires: undefined }])).toThrow();
    expect(() => toAnswer.G([{ drop_version: 4, hops: null, evidence: 3 }])).toThrow();
    expect(() => toAnswer.H([{ object: "a", overlap_sec: null, container: "sink" }])).toThrow();
    expect(() => toAnswer.H([{ object: "", overlap_sec: 1, container: "sink" }])).toThrow();
    // 없어도 되는 칸의 null은 그대로 null이다
    expect(toAnswer.E([{ t: 1, activity: "drinking", action: "clear cup", object: null }])[0].object).toBeNull();
    expect(toAnswer.H([{ object: "a", overlap_sec: 1, container: null }])).toEqual([{ object: "a", overlapSec: 1, container: null }]);
  });

  it("toAnswer.H rounds seconds to 1e-6 before ordering ties", () => {
    // 소수 오차로 0.000000000001초 많은 b가 a 앞에 서면 같은 값의 이름 순서가 깨진다
    expect(toAnswer.H([
      { object: "b", overlap_sec: 10.000000000001, container: null }, { object: "a", overlap_sec: 10, container: null },
    ])).toEqual([{ object: "a", overlapSec: 10, container: null }, { object: "b", overlapSec: 10, container: null }]);
  });

  it("oracle E agrees with truth runs on seed 1, 60 days", () => {
    const Y = simulateYear(1, 60);
    const o = oracle(Y.lines, CATALOG);
    const last = Y.lines[Y.lines.length - 1].t;
    // 두 30일 창으로 60일 전체를 덮는다
    const seen = new Map<string, Answers["E"][number]>();
    for (const t of [last - WINDOW_MS, last]) for (const e of o.ask("E", { t })) seen.set(`${e.t}|${e.activity}`, e);
    const missed = [...seen.values()];

    // 정답 기록: 도움 활동 실행 중 끝났고, 그 실행 안에 그 활동의 도움 행동 로봇 줄이 없는 것(= 사람이 마무리)
    const help = new Map(CATALOG.activities.filter((a) => a.help).map((a) => [a.name, a.help!]));
    const robots = Y.lines.filter((l): l is Extract<Line, { kind: "robot" }> => l.kind === "robot");
    const expected = Y.truth.runs.filter((r) => help.has(r.activity) && r.end !== null
      && !robots.some((l) => l.action === help.get(r.activity)!.action && l.t >= r.start && l.t <= r.end!));
    expect(expected.length).toBeGreaterThan(100);
    // 놓친 도움 하나하나가 정답 실행 하나에 들어간다
    const runOf = (e: Answers["E"][number]) => Y.truth.runs.find((r) => r.activity === e.activity && r.start <= e.t && r.end !== null && e.t < r.end);
    const got = new Set(missed.map((e) => { const r = runOf(e); expect(r, `${e.activity}@${e.t}`).toBeDefined(); return r; }));
    expect(got.size).toBe(missed.length);
    expect(new Set(expected)).toEqual(got);
    // 사람이 자리에서 바로 마무리한 실행(finished)도 놓친 도움이다
    expect(expected.some((r) => r.how === "finished")).toBe(true);
    expect(expected.some((r) => r.how === "left")).toBe(true);
  }, 300_000);
});
