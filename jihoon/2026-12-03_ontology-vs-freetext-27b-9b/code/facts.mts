// 사진 설명 답 → 같은 꼴의 사실(Facts) → ① 채점 칸(코드, O·S) ② 트리거 판단 줄(O·S).
//   O(서버 온톨로지): PR #6 grade.mts ontoSlots·trigger2.mts photoGraph와 같은 읽기. id → 종류는 감지 목록 d… 과 답의 objects v….
//   S(얇은 온톨로지): 물건마다 종류·자리·접촉을 답이 직접 준다. O와 같은 Facts로 바꿔 같은 코드로 채점·판단 줄을 만든다.
//   F(줄글): 칸은 9B 해석(code/interpret.mts)이 준다. 판단 줄은 줄글 그대로(PR #6 trigger2와 같음).
import { join } from "node:path";
import { DETS, NOONCHI } from "./common.mts";
import { SLIM_WORDS } from "./slim.mts";

const vocab = await import(join(NOONCHI, "src/world/vocab.ts"));
const SCENE_WORDS = new Set<string>(vocab.SCENE_STATES as string[]);

/** 채점 칸 5개(사람 보임은 참고만). */
export const SLOTS = ["posture", "holding_bottle", "pouring", "drinking", "cup_place"] as const;
export type Slot = (typeof SLOTS)[number];
export type Slots = Record<Slot, string> & { person: string };

export interface Facts {
  person: boolean;
  /** 자세 관계 낱말(sitting_on.chair …) 또는 null. */
  posture: string | null;
  /** 물건(사람 말고): 나온 순서대로 종류와 상태 낱말들. */
  objs: { id: string; cls: string; states: string[] }[];
  /** 서버 parseScene이 버릴 관찰 수(id를 모름). O만. */
  dropped: number;
  /** 허용 낱말 밖 값 수(구조화 출력이면 0이어야 함). */
  offVocab: number;
}
export interface Parsed { facts: Facts | null; invalid: boolean }

const POSTURE_RE = /^(sitting_on|standing_at|lying_on)\./;

/** O 답 읽기. */
export function fromOnto(text: string, file: string): Parsed {
  let j: any;
  try { j = JSON.parse(text); } catch { return { facts: null, invalid: true }; }
  const kind = new Map<string, string>([...(DETS[file] ?? []).map((d) => [d.id, d.class] as const), ...((j.objects ?? []) as any[]).map((o) => [o.id, o.cls] as const)]);
  const obs = (j.observations ?? []) as { object_id: string; state: string }[];
  const posture = obs.find((o) => POSTURE_RE.test(o.state))?.state ?? null;
  const objs = new Map<string, { id: string; cls: string; states: string[] }>();
  for (const o of obs) {
    const c = kind.get(o.object_id);
    if (!c || c === "person" || POSTURE_RE.test(o.state)) continue;
    if (!objs.has(o.object_id)) objs.set(o.object_id, { id: o.object_id, cls: c, states: [] });
    objs.get(o.object_id)!.states.push(o.state);
  }
  return {
    invalid: false,
    facts: {
      person: (j.household?.people ?? []).length > 0 || !!posture, posture, objs: [...objs.values()],
      dropped: obs.filter((o) => !kind.has(o.object_id)).length,
      offVocab: obs.filter((o) => !SCENE_WORDS.has(o.state)).length,
    },
  };
}

/** S 답 읽기. */
export function fromSlim(text: string): Parsed {
  let j: any;
  try { j = JSON.parse(text); } catch { return { facts: null, invalid: true }; }
  if (typeof j !== "object" || !j || !Array.isArray(j.objects)) return { facts: null, invalid: true };
  const posture = typeof j.posture === "string" && j.posture !== "not_visible" ? j.posture : null;
  let off = 0;
  for (const w of [j.person, j.posture, ...j.objects.flatMap((o: any) => [o.cls, o.place, o.contact])]) if (!SLIM_WORDS.has(String(w))) off++;
  return {
    invalid: false,
    facts: {
      person: j.person === "visible" || !!posture, posture,
      objs: (j.objects as any[]).map((o) => ({ id: String(o.id), cls: String(o.cls), states: [String(o.place), ...(o.contact && o.contact !== "none" ? [String(o.contact)] : [])] })),
      dropped: 0, offVocab: off,
    },
  };
}

/** Facts → 채점 칸(PR #6 ontoSlots와 같은 규칙). */
export function slotsOf(f: Facts): Slots {
  const on = (cls: string) => f.objs.filter((o) => o.cls === cls).flatMap((o) => o.states);
  const cup = on("cup");
  const place = cup.includes("in_hand") ? "in_hand" : cup.includes("in_sink") ? "in_sink" : cup.includes("on_table") ? "on_table" : cup.includes("on_counter") ? "on_counter" : cup.includes("not_visible") ? "not_visible" : "unknown";
  return {
    person: f.person ? "present" : "absent",
    posture: ({ sitting_on: "sitting", standing_at: "standing", lying_on: "lying" } as Record<string, string>)[f.posture?.split(".")[0] ?? ""] ?? "unknown",
    cup_place: place,
    holding_bottle: on("bottle").includes("in_hand") ? "yes" : "no",
    pouring: f.objs.some((o) => o.states.includes("pouring_into")) ? "yes" : "no",
    drinking: cup.includes("drinking_from") || cup.includes("mouth_on") ? "yes" : "no",
  };
}

/** Facts → 트리거 판단 한 줄(PR #6 trigger2 photoGraph와 같은 꼴). */
const REL = ["drinking_from", "mouth_on", "pouring_into", "rinsing", "wiping", "stirring", "cutting", "touching", "pressing", "reaching_into", "looking_at"];
const STATE = ["has_contents", "empty", "open", "closed", "screen_on", "screen_off", "in_use", "not_in_use", "water_running"];
export function graphLine(p: Parsed): string {
  if (!p.facts) return "(답 형식 오류)";
  const f = p.facts;
  const out: string[] = [f.person ? "{person}{visible}" : "{person}{not_visible}"];
  if (f.posture) { const [r, t] = f.posture.split("."); out.push(`{person}{${r}}{${t}}`); }
  const count = new Map<string, number>();
  for (const o of f.objs) {
    const n = (count.get(o.cls) ?? 0) + 1; count.set(o.cls, n);
    const name = `${o.cls}_${n}`;
    for (const s of o.states) {
      if (s === "in_hand") out.push(`{person}{holding}{${name}}`);
      else if (REL.includes(s)) out.push(`{person}{${s}}{${name}}`);
      else if (STATE.includes(s)) out.push(`{${name}}{${s}}`);
      else if (s.startsWith("on_") || s.startsWith("in_")) out.push(`{${name}}{${s}}`);
    }
  }
  return [...new Set(out)].join(" ");
}

/** 해석 답(JSON) → 칸. 실패하면 null. */
export function slotsFromInterpret(text: string): Slots | null {
  try {
    const j = JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] ?? "");
    const s = { person: String(j.person ?? "unknown"), ...Object.fromEntries(SLOTS.map((k) => [k, String(j[k] ?? "unknown")])) } as Slots;
    return s;
  } catch { return null; }
}
