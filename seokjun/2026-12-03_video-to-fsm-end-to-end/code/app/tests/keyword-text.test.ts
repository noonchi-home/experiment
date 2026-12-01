// 트리거 판단용 키워드 글: World State 관찰 텍스트에서 VLM 요약 문장 줄을 빼고(들은 말은 남김) 사람 자리 줄을 더한다.
import { describe, expect, it } from "vitest";
import type { WorldChange, WorldPerson, WorldView } from "../src/contract/world.js";
import { keywordText, sceneGraphLine, SEAT_OUT_OF_VIEW, SEAT_VACANT } from "../src/brain/keyword/text.js";

const T = (h: number, m: number, s: number) => Date.UTC(2026, 10, 7, h - 9, m, s);
const NOW = T(21, 0, 10);
const c = (kind: WorldChange["kind"], at: number, text: string): WorldChange => ({ kind, at_ms: at, subject: "x", text, meaningful: false });
const view = (person: Partial<WorldPerson> = {}): WorldView => ({
  at_ms: NOW, objects: [], fixtures: [], devices: [], eye: null, frame_ms: null, vlm_missing: 0, yolo_missing: 0,
  person: { visible: false, since_ms: T(21, 0, 8), last_seen_ms: T(21, 0, 6), count: 0, room: null, room_label: null, position: null, near: [], holding: [], position_ms: null, answered_ms: null, facts: {}, ...person },
} as WorldView);

describe("키워드 글", () => {
  const recent = [
    c("person_state", T(21, 0, 2), "사람 소파 위"),
    c("vlm", T(21, 0, 2), "VLM: 사람이 소파에 앉아 TV를 본다"),
    c("heard", T(21, 0, 4), "사람이 말함: 「아 덥다」"),
    c("person_gone", T(21, 0, 8), "사람 안 보임"),
  ];

  it("VLM 문장 줄은 빼고, 키워드 줄과 들은 말 줄은 남긴다", () => {
    const text = keywordText(view(), recent, { nowMs: NOW, offsetMinutes: 540 });
    expect(text).toContain("21:00:02 {사람}{위에 있다}{소파}");
    expect(text).toContain("21:00:08 사람 안 보임");
    expect(text).not.toContain("VLM:");
    expect(text).toContain("21:00:04 사람이 말함: 「아 덥다」");
  });

  it("사람이 있던 자리가 화면 안인데 사람이 없으면 그 줄을 더한다", () => {
    const text = keywordText(view({ vacant: { since_ms: T(21, 0, 8), position: [1, 2], room: "living" } }), recent, { nowMs: NOW, offsetMinutes: 540 });
    expect(text.split("\n").at(-1)).toBe(`[지속] ${SEAT_VACANT}: 21:00:08부터`);
  });

  it("사람이 있던 자리가 화면 밖이면 그 줄을 더한다", () => {
    const text = keywordText(view({ out_of_view: true }), recent, { nowMs: NOW, offsetMinutes: 540 });
    expect(text.split("\n").at(-1)).toBe(`[지속] ${SEAT_OUT_OF_VIEW}`);
  });

  it("기본 창은 최근 10초다", () => {
    const old = [c("person_state", T(20, 59, 58), "사람 의자 위"), ...recent];
    expect(keywordText(view(), old, { nowMs: NOW, offsetMinutes: 540 })).not.toContain("의자");
  });
});

describe("3칸 장면그래프 글", () => {
  // 2026-12-01 물 마시기 영상 기록(runtime/videos/kw-water.thigh.keywords.md)의 실제 줄
  it.each([
    ["15:24:09 사람 앉아 있음", "15:24:09 {사람}{앉아 있다}{?}"],
    ["15:24:03 사람 물건을 들고 있음", "15:24:03 {사람}{들고 있다}{물건}"],
    ["15:24:11 사람 입에 대고 있음", "15:24:11 {사람}{입에 대고 있다}{컵·병·캔}"],
    ["15:24:13 컵 cup_3 보임 · 거실·복도 식탁 위", "15:24:13 {컵 cup_3} 보임 · {컵 cup_3}{위에 있다}{거실·복도 식탁}"],
    ["15:24:34 컵 cup_4 싱크대 안", "15:24:34 {컵 cup_4}{안에 있다}{싱크대}"],
    ["15:24:32 컵 bottle_1 조리대 위", "15:24:32 {컵 bottle_1}{위에 있다}{조리대}"],
    ["[지속] 컵 cup_1 손에 있음: 15:41:08부터 5초째", "[지속] {사람}{들고 있다}{컵 cup_1}: 15:41:08부터 5초째"],
    ["[지속] 컵 cup_2 거실·복도 싱크대 안 · 치움: 15:24:34부터 2초째, 마지막 확인 15:24:36", "[지속] {컵 cup_2}{안에 있다}{거실·복도 싱크대}: 15:24:34부터 2초째, 마지막 확인 15:24:36"],
    ["[지속] 컵 cup_3 식탁 위(짐작): 15:24:13부터 5초째", "[지속] {컵 cup_3}{위에 있다}{식탁}(짐작): 15:24:13부터 5초째"],
    ["[지속] 사람 보임 · 거실·복도 · 냉장고 가까이: 15:24:03부터 6초째", "[지속] 사람 보임 · 거실·복도 · {사람}{가까이 있다}{냉장고}: 15:24:03부터 6초째"],
    ["15:24:01~15:24:05 사람 앉아 있음 3번", "15:24:01~15:24:05 {사람}{앉아 있다}{?} 3번"],
  ])("관계: %s", (line, want) => expect(sceneGraphLine(line)).toBe(want));

  it.each([
    "15:24:13 컵 cup_3 속이 비침",
    "[지속] 컵 cup_3 내용물 있음(짐작): 15:24:15부터 5초째",
    "15:24:22 사람 서 있음",
    "15:24:32 사람 안 보임",
    "15:24:03 거실·복도 냉장고 refrigerator_living 닫힘",
    "[지속] 주방·식당 냉장고 fridge_bbc363a3: 문 닫힘, 15:23:57부터 6초째",
    "[지속] 컵 cup_3 자리 모름: 15:24:13부터 5초째",
    `[지속] ${SEAT_VACANT}: 15:24:32부터`,
    "[때] 12월 1일 화요일 오후",
  ])("속성·그 밖은 그대로: %s", (line) => expect(sceneGraphLine(line)).toBe(line));
});
