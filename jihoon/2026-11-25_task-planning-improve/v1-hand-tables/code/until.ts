// 실행 확인: 단계마다 끝 조건(until)을 그 동작의 "결과"에서 만든다. LLM이 끝 조건을 따로 쓰지 않는다.
// 모양은 눈치서버 조건(src/world/condition-schema.ts)을 따른다: phone_near, object+facts/surface, device+state, all, not.
import { ACTION } from "./actions.ts";
import type { State } from "./facts.ts";
import type { World } from "./home.ts";
import type { Step } from "./simulate.ts";

export type Condition = Record<string, unknown>;

function cond(f: string, neg: boolean, w: World): Condition | null {
  const [pred, a, b] = f.split(" ");
  const isDevice = (id: string) => w.entities.get(id)?.props.includes("device") ?? false;
  let c: Condition | null = null;
  if (pred === "near") c = { phone_near: a };
  else if (pred === "holding") c = { object: a, facts: { place: "in_hand" } };
  else if (pred === "on") c = { object: a, surface: b };
  else if (pred === "inside") c = { object: a, status: "out_of_view" }; // 그릇 안은 카메라가 못 본다: 손에서 사라짐으로 확인
  else if (pred === "closed") return { device: a, state: neg ? "door_open" : "door_closed" };
  else if (pred === "power_on") return isDevice(a!) ? { device: a, state: neg ? "off" : "on" } : null;
  else if (pred === "filled") c = { object: a, facts: { contents: "has_contents" } };
  else if (pred === "has_user") c = { person_holding: a };
  if (!c) return null;
  return neg ? { not: c } : c;
}

/** 단계의 결과 사실들 → 끝 조건 하나(여럿이면 all). 문 열고 닫기는 가전 연결 상태, 나머지는 카메라·폰 위치. */
export function untilOf(st: Step, s: State, w: World): Condition | null {
  const def = ACTION.get(st.act);
  if (!def) return null;
  if (st.act === "look") return { elapsed_s: 3 };
  const { add, del } = def.eff(st.args, s, w);
  const parts = [
    ...add.filter((f) => f !== "handempty").map((f) => cond(f, false, w)),
    ...del.filter((f) => f !== "handempty" && !f.startsWith("near ")).map((f) => cond(f, true, w)),
  ].filter((c): c is Condition => c !== null);
  // "on O S"를 지울 때(들기)는 "손에 있음"이 이미 말해 준다: 같은 물건의 not 조건은 뺀다.
  const held = parts.some((c) => (c.facts as { place?: string } | undefined)?.place === "in_hand");
  const kept = held ? parts.filter((c) => !("not" in c)) : parts;
  return kept.length === 0 ? null : kept.length === 1 ? kept[0]! : { all: kept };
}
