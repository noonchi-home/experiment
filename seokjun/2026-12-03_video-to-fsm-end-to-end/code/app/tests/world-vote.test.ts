// 키워드 모드의 사람 관계 면(contact·posture_rel): 「연속 두 번」 대신 최근 3장 답 가운데 같은 값 2번이면 confirmed(2026-12-03).
// 2026-12-03 물 마시기 영상: 2초 간격에서는 마심이 한 장에만 찍혔고, 1초 간격에서는 마심 → 입 댐으로 낱말이 갈려 판단 글에 마심 줄이 없었다.
import { describe, expect, it } from "vitest";
import type { EngineFrame, SceneObservation } from "../src/contract/observe.js";
import { WorldState } from "../src/world/state/world.js";
import { LOOK_SIZE, LOOK_VIEW, engineFrame } from "./helpers/camera.js";
import { det } from "./helpers/detectors.js";

const ws = () => new WorldState({ evidenceStepMs: 1000, surfaces: () => [], floorAt: () => 0, roomAt: () => ({ id: "kitchen", label: "주방" }), devices: () => [] });
const EYE: [number, number] = [0, 0];
const look = { view: LOOK_VIEW, ...LOOK_SIZE, eye: EYE };
const frame = (id: string, at: number): EngineFrame => ({ ...engineFrame(id, at, { view: LOOK_VIEW, jpeg: Buffer.from(id) }), eye: { position: EYE, height_m: 1.5, yaw_deg: 0, pitch_deg: 0 } as never });
const PERSON = det("person", 0.9, [40, 40, 120, 280], 0);
const CUP: [number, number, number, number] = [230, 170, 20, 10];
/** 컵 v1 하나가 보이는 답. states: 컵에 붙인 사실. */
const scene = (states: string[]): SceneObservation => ({
  scene: "k", summary: "s", objects: [{ id: "v1", cls: "cup", box: { x: CUP[0] / 480, y: CUP[1] / 360, w: CUP[2] / 480, h: CUP[3] / 360 }, det: null }],
  observations: states.map((state) => ({ object_id: "v1", state: state as never })),
});
function withPerson(): WorldState {
  const w = ws();
  for (let t = 0; t <= 3000; t += 100) w.applyDetections(frame(`e${t}`, t), [PERSON]);
  return w;
}
/** 1초마다 답을 넣고 마지막 답 뒤 컵의 contact 사실. */
function run(answers: string[][]) {
  const w = withPerson();
  let at = 4000;
  for (const s of answers) { w.applyScene(`e${at}`, at, scene(s), new Map(), look); at += 1000; }
  return w.view(at).objects.find((o) => o.cls === "cup")?.facts.contact;
}

describe("최근 3장 중 2번이면 사람 관계 확정", () => {
  it("마심 → (말 안 함) → 마심: 연속은 아니어도 3장 중 2번이라 confirmed", () => {
    expect(run([["on_table"], ["on_table", "drinking_from"], ["on_table"], ["on_table", "drinking_from"]])).toMatchObject({ value: "drinking_from", certainty: "confirmed" });
  });
  it("마심 → 마심: 그대로 confirmed", () => {
    expect(run([["on_table"], ["on_table", "drinking_from"], ["on_table", "drinking_from"]])).toMatchObject({ value: "drinking_from", certainty: "confirmed" });
  });
  it("마심 한 번뿐이면 inferred로 남는다", () => {
    expect(run([["on_table"], ["on_table"], ["on_table", "drinking_from"]])).toMatchObject({ value: "drinking_from", certainty: "inferred" });
  });
  it("3장 넘게 떨어진 두 번은 세지 않는다", () => {
    expect(run([["on_table", "drinking_from"], ["on_table"], ["on_table"], ["on_table", "drinking_from"]])).toMatchObject({ value: "drinking_from", certainty: "inferred" });
  });
  it("마심 → 입 댐처럼 값이 다르면 확정하지 않는다", () => {
    expect(run([["on_table"], ["on_table", "drinking_from"], ["on_table", "mouth_on"]])).toMatchObject({ value: "mouth_on", certainty: "inferred" });
  });
});
