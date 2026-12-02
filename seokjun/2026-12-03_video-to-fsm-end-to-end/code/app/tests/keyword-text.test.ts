// 트리거 판단용 키워드 글(판단 글): World State를 장면그래프 줄 두 가지({사람 또는 물건}{상태}{장소}, {person}{관계}{물건})로 쓰고,
// 바뀐 줄만 시각과 start·end로, 이어지는 줄은 [ongoing]으로 쓴다(2026-12-02 사용자 결정).
import { describe, expect, it } from "vitest";
import type { WorldChange, WorldFact, WorldFixture, WorldObject, WorldPerson, WorldView } from "../src/contract/world.js";
import { graphLines, KeywordGraph, SEAT_OUT_OF_VIEW, SEAT_VACANT } from "../src/brain/keyword/text.js";

const T = (h: number, m: number, s: number) => Date.UTC(2026, 10, 7, h - 9, m, s);
const NOW = T(21, 0, 10);
const fact = (value: string, since: number, o: Partial<WorldFact> = {}): WorldFact => ({ value, at_ms: NOW, since_ms: since, certainty: "confirmed", ...o });
const person = (p: Partial<WorldPerson> = {}): WorldPerson => ({
  visible: true, since_ms: T(21, 0, 0), last_seen_ms: NOW, count: 1, room: "living", room_label: "거실·복도", position: null, near: [], holding: [], position_ms: null,
  answered_ms: NOW, facts: {}, ...p,
});
const object = (id: string, cls: string, facts: WorldObject["facts"], o: Partial<WorldObject> = {}): WorldObject => ({
  id, cls, position: null, surface: null, surface_label: null, room: "living", error_m: null, status: "present", first_seen_ms: T(21, 0, 0), last_seen_ms: NOW,
  last_in_view_ms: NOW, facts, answered_ms: NOW, devices: [], closer_hold: false, followed_by: null, ...o,
} as WorldObject);
const view = (p: Partial<WorldPerson>, objects: WorldObject[] = [], fixtures: Partial<WorldFixture>[] = [], at = NOW): WorldView => ({
  at_ms: at, objects, fixtures, devices: [], eye: null, frame_ms: null, vlm_missing: 0, yolo_missing: 0, person: person(p),
} as unknown as WorldView);

describe("판단 글 줄 (장면그래프)", () => {
  it("마시는 순간: 사람 줄, 물건 줄, 관계 줄", () => {
    const cup = object("cup_2", "cup", { place: fact("in_hand", T(21, 0, 4)), contents: fact("has_contents", T(21, 0, 2)), contact: fact("mouth_on", T(21, 0, 8)) });
    const bottle = object("bottle_3", "bottle", { place: fact("on_table", T(21, 0, 1)) });
    const w = view({ facts: { posture: fact("sitting", T(21, 0, 3)), place: fact("on_chair", T(21, 0, 3)) } }, [cup, bottle]);
    expect([...graphLines(w, { place: "photo", nowMs: NOW }).lines.keys()].sort()).toEqual([
      "{bottle_3}{contents_unknown}{on_table}",
      "{cup_2}{has_contents}{in_hand}",
      "{person}{holding}{cup_2}",
      "{person}{mouth_on}{cup_2}",
      "{person}{sitting}{on_chair}",
    ]);
  });

  it("확인 안 된 값(사진 한 장만 본 값)은 쓰지 않는다", () => {
    const cup = object("cup_2", "cup", { place: fact("on_table", T(21, 0, 1)), contact: fact("mouth_on", T(21, 0, 9), { certainty: "inferred" }) });
    const lines = [...graphLines(view({}, [cup]), { place: "photo", nowMs: NOW }).lines.keys()];
    expect(lines.some((l) => l.includes("mouth_on"))).toBe(false);
  });

  it("사람이 안 보이면: 자리는 보이는데 없음(left_seat), 자리가 화면 밖(seat_out_of_view). 관계 줄은 없다", () => {
    const cup = object("cup_2", "cup", { place: fact("on_table", T(21, 0, 1)), contact: fact("mouth_on", T(21, 0, 8)) });
    const left = [...graphLines(view({ visible: false, vacant: { since_ms: T(21, 0, 8), position: [1, 2], room: "living" } }, [cup]), { place: "photo", nowMs: NOW, lastPersonPlace: "on_chair" }).lines.keys()];
    expect(left).toContain(`${SEAT_VACANT}{on_chair}`);
    expect(left.some((l) => l.startsWith("{person}{mouth_on}"))).toBe(false);
    const away = [...graphLines(view({ visible: false, out_of_view: true }), { place: "photo", nowMs: NOW }).lines.keys()];
    expect(away).toEqual([`${SEAT_OUT_OF_VIEW}{unknown}`]);
  });

  it("장소: 영상 시험은 사진 AI 답(photo), 실제로는 트윈(twin: 사람 구역, 물건이 놓인 면)", () => {
    const cup = object("cup_2", "cup", { place: fact("on_counter", T(21, 0, 1)), contents: fact("empty", T(21, 0, 2)) }, { surface: "sink_counter_kitchen", surface_part: "basin" });
    const w = view({ zone: { id: "dining", name: "식탁" }, facts: { posture: fact("standing", T(21, 0, 3)), place: fact("at_sink", T(21, 0, 3)) } }, [cup]);
    expect([...graphLines(w, { place: "photo", nowMs: NOW }).lines.keys()].sort()).toEqual(["{cup_2}{empty}{on_counter}", "{person}{standing}{at_sink}"]);
    expect([...graphLines(w, { place: "twin", nowMs: NOW }).lines.keys()].sort()).toEqual(["{cup_2}{empty}{sink_counter_kitchen/basin}", "{person}{standing}{dining}"]);
  });

  it("가전 설비 상태와 바라봄 관계", () => {
    const w = view({ facts: { posture: fact("sitting", T(21, 0, 3)), place: fact("on_sofa", T(21, 0, 3)) } }, [],
      [{ id: "tv_living", cls: "tv", room: "living", facts: { screen: fact("screen_on", T(21, 0, 2)), gaze: fact("looked_at", T(21, 0, 5)) } } as Partial<WorldFixture>]);
    const lines = [...graphLines(w, { place: "photo", nowMs: NOW }).lines.keys()];
    expect(lines).toContain("{tv_living}{screen_on}{living}");
    expect(lines).toContain("{person}{looking_at}{tv_living}");
  });
});

describe("판단 글 (바뀐 줄만 시각과 함께)", () => {
  const sitting = { facts: { posture: fact("sitting", T(21, 0, 3)), place: fact("on_chair", T(21, 0, 3)) } };
  const cupWith = (contact?: WorldFact) => object("cup_2", "cup", { place: fact("in_hand", T(21, 0, 4)), contents: fact("has_contents", T(21, 0, 2)), ...(contact ? { contact } : {}) });

  it("생긴 줄은 start, 없어진 줄은 end로 쓰고, 이어지는 줄은 [ongoing] 한 줄이다", () => {
    const g = new KeywordGraph({ place: "photo", offsetMinutes: 540 });
    g.text(view(sitting, [cupWith()], [], T(21, 0, 6)), [], T(21, 0, 6));
    const drinking = g.text(view(sitting, [cupWith(fact("mouth_on", T(21, 0, 7)))], [], T(21, 0, 8)), [], T(21, 0, 8));
    expect(drinking).toContain("21:00:07 start {person}{mouth_on}{cup_2}");
    expect(drinking).toContain("[ongoing] {person}{sitting}{on_chair} since 21:00:03 (5s)");
    // 한 번 안 나온 것만으로는 끝나지 않는다(2장 연속 안 나와야 없어짐)
    const once = g.text(view(sitting, [cupWith()], [], T(21, 0, 10)), [], T(21, 0, 10));
    expect(once).toContain("[ongoing] {person}{mouth_on}{cup_2}");
    expect(once).not.toContain("end {person}{mouth_on}");
    // 같은 줄을 2초마다 다시 쓰지 않는다: 창 안의 start 줄 하나와 [ongoing] 줄 하나뿐
    expect(once.split("\n").filter((l) => l.includes("{person}{sitting}"))).toEqual(["21:00:03 start {person}{sitting}{on_chair}", "[ongoing] {person}{sitting}{on_chair} since 21:00:03 (7s)"]);
    const twice = g.text(view(sitting, [cupWith()], [], T(21, 0, 12)), [], T(21, 0, 12));
    expect(twice).toContain("21:00:07 start {person}{mouth_on}{cup_2}");
    expect(twice).toContain("21:00:10 end {person}{mouth_on}{cup_2}");
    expect(twice).not.toContain("[ongoing] {person}{mouth_on}");
  });

  it("사진 한 장만 다르게 본 값(확정 아님)으로는 확정된 자세가 바뀌지 않는다", () => {
    const g = new KeywordGraph({ place: "photo", offsetMinutes: 540 });
    g.text(view(sitting, [], [], T(21, 0, 6)), [], T(21, 0, 6));
    const flicker = { facts: { posture: fact("standing", T(21, 0, 7), { certainty: "inferred" }), place: fact("on_chair", T(21, 0, 3)) } };
    const text = g.text(view(flicker, [], [], T(21, 0, 8)), [], T(21, 0, 8));
    expect(text).toContain("[ongoing] {person}{sitting}{on_chair}");
    expect(text).not.toContain("end {person}{sitting}");
    expect(text).not.toContain("{person}{visible}");
  });

  it("start·end 줄은 창(기본 10초)이 지나면 빠진다", () => {
    const g = new KeywordGraph({ place: "photo", offsetMinutes: 540 });
    g.text(view(sitting, [cupWith(fact("mouth_on", T(21, 0, 7)))], [], T(21, 0, 8)), [], T(21, 0, 8));
    g.text(view(sitting, [cupWith()], [], T(21, 0, 10)), [], T(21, 0, 10));
    g.text(view(sitting, [cupWith()], [], T(21, 0, 12)), [], T(21, 0, 12));
    expect(g.text(view(sitting, [cupWith()], [], T(21, 0, 30)), [], T(21, 0, 30))).not.toContain("mouth_on");
  });

  it("들은 말 줄은 그대로 남긴다(말 트리거)", () => {
    const g = new KeywordGraph({ place: "photo", offsetMinutes: 540 });
    const heard: WorldChange = { kind: "heard", at_ms: T(21, 0, 4), subject: "x", text: "사람이 말함: 「아 덥다」", meaningful: false };
    const vlm: WorldChange = { kind: "vlm", at_ms: T(21, 0, 4), subject: "x", text: "VLM: 사람이 앉아 있다", meaningful: false };
    const text = g.text(view(sitting), [heard, vlm], NOW);
    expect(text).toContain("21:00:04 사람이 말함: 「아 덥다」");
    expect(text).not.toContain("VLM:");
  });
});
