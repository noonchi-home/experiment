// 트리거 판단용 키워드 글: World State 관찰 텍스트에서 VLM 요약 문장 줄을 빼고(들은 말은 남김) 사람 자리 줄을 더한다.
import { describe, expect, it } from "vitest";
import type { WorldChange, WorldPerson, WorldView } from "../src/contract/world.js";
import { keywordText, SEAT_OUT_OF_VIEW, SEAT_VACANT } from "../src/brain/keyword/text.js";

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
    expect(text).toContain("21:00:02 사람 소파 위");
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
    expect(keywordText(view(), old, { nowMs: NOW, offsetMinutes: 540 })).not.toContain("의자 위");
  });
});
