// 실행 확인: 단계마다 끝 조건(until)을 그 동작의 PDDL 결과에서 만든다. LLM이 끝 조건을 따로 쓰지 않는다.
// 모양은 눈치서버 조건(src/world/condition-schema.ts)을 따른다: phone_near, object+facts/surface/status, device+state, person_holding, all, not.
import { changeOf, type State } from "./pddl.ts";
import { ME, type World } from "./home.ts";
import type { Step } from "./simulate.ts";

export type Condition = Record<string, unknown>;

/** 결과 사실 하나 → 눈치 조건(카메라·폰 위치·가전 연결로 볼 수 있는 것만). */
function cond(f: string, added: boolean, target: string | undefined, w: World): Condition | null {
  const [p, a, b] = f.split(" ");
  const furniture = (id: string) => w.entities.get(id)?.kind === "furniture";
  if (p === "next_to" && a === ME) return added && b === target ? { phone_near: b } : null; // 가 닿은 곳만(옆 물건 next_to는 따라 생긴 것)
  if ((p === "holds_rh" || p === "holds_lh") && a === ME) { const c = { object: b, facts: { place: "in_hand" } }; return added ? c : { not: c }; }
  if (!added) return null;
  if (p === "obj_ontop") return { object: a, surface: b };
  if (p === "obj_inside") return w.entities.get(b!)?.props.includes("grabbable") ? { object: b, facts: { contents: "has_contents" } } : { object: a, status: "out_of_view" };
  if ((p === "open" || p === "closed") && furniture(a!)) return { device: a, state: p === "open" ? "door_open" : "door_closed" };
  if ((p === "on" || p === "off") && furniture(a!)) return { device: a, state: p };
  if (p === "has") return { person_holding: b };
  return null;
}

export function untilOf(st: Step, s: State, w: World): Condition | null {
  const a = w.dom.actions.get(st.act);
  if (!a) return null;
  if (st.act === "check") return { elapsed_s: 3 };
  const args = a.params[0]?.type === "character" ? [ME, ...st.args] : st.args;
  const ch = changeOf(a, args, { dom: w.dom, objects: w.objects, s, know: false });
  const parts = [...ch.add.map((f) => cond(f, true, st.args[0], w)), ...ch.del.map((f) => cond(f, false, st.args[0], w))].filter((c): c is Condition => c !== null);
  // 손에서 내려놓는 not 조건: 실제로 들고 있던 손만(VirtualHome put_on은 두 손 모두 지운다)
  const uniq = [...new Map(parts.map((c) => [JSON.stringify(c), c])).values()]
    .filter((c) => !("not" in c) || ch.del.some((f) => s.facts.has(f) && f.endsWith(` ${((c.not as Condition).object as string)}`) && f.startsWith("holds_")));
  // 집을 때는 "손에 있음"이 이미 말해 준다: not 조건은 뺀다.
  const held = uniq.some((c) => (c.facts as { place?: string } | undefined)?.place === "in_hand");
  const kept = held ? uniq.filter((c) => !("not" in c)) : uniq;
  return kept.length === 0 ? null : kept.length === 1 ? kept[0]! : { all: kept };
}
