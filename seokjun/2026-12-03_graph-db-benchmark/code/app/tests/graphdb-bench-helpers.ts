/**
 * 저장소 같은 답 시험(Task 5~7 공통): 시드 기록을 넣고, 질문마다 시작점 5개에서 정답 계산기와 같은 답인지 본다.
 * 시작점은 기록에서 정해진 규칙으로 고른다(같은 시드 → 같은 시작점). 검토할 경우를 넣는다:
 * 잘린 끝의 열린 구간(마지막 줄 시각), 없는 물건, 같은 값(H 상위 3개), 자정을 넘는 활동 실행 안의 시각.
 */
import { expect } from "vitest";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import { DAY_MS, PLACED, WINDOW_MS, type Line } from "../scripts/graphdb-bench/records";
import { sameAnswer, type Answers, type Params, type QName } from "../scripts/graphdb-bench/questions";
import { oracle } from "../scripts/graphdb-bench/oracle";
import { simulateYear } from "../scripts/graphdb-bench/life/year";
import { ask, type Store } from "../scripts/graphdb-bench/stores/store";

type Oracle = ReturnType<typeof oracle>;
type Cases = { [Q in QName]: Params[Q][] };
const H_MS = 3_600_000;
const UNKNOWN = "no_such_object";

export async function expectSameAsOracle(store: Store, seed: number, days: number): Promise<void> {
  const { lines } = simulateYear(seed, days);
  await store.load(lines, CATALOG);
  const o = oracle(lines, CATALOG);
  const cases = pickCases(lines, o);
  const wrong: string[] = [];
  for (const q of Object.keys(cases) as QName[]) {
    for (const p of cases[q] as Params[QName][]) {
      const want = o.ask(q, p as never) as Answers[QName];
      const got = (await ask(store, q, p as never)).answer as Answers[QName];
      if (!sameAnswer(q, want, got)) {
        wrong.push(`${store.name} ${q} ${JSON.stringify(p)}\n  정답: ${JSON.stringify(want)}\n  저장소: ${JSON.stringify(got)}`);
      }
    }
  }
  if (wrong.length) console.error(`다른 답 ${wrong.length}개\n${wrong.join("\n")}`);
  expect(wrong).toEqual([]);
}

/**
 * 손으로 만든 8줄 기록에서 정답 계산기와 같은 답인지 본다. 시드 기록에 없는 경우를 넣는다:
 * 같은 밀리초에 「시작 줄이 끝 줄보다 앞」(C는 세지 않는다), 장면이 아닌 신호 줄은 「보인 때」가 아니다(H),
 * 질문 시각 뒤에 끝나는 놓임은 질문 시각에 아직 열려 있다(A·B·H).
 */
export async function expectHandFixtures(store: Store): Promise<void> {
  const lines: Line[] = [
    { id: 1, t: 1_000, kind: "scene", edge: "start", subject: "glass_1", relation: "placed_at", target: "sink" },
    { id: 2, t: 2_000, kind: "scene", edge: "start", subject: "mug_1", relation: "placed_at", target: "sink" },
    { id: 3, t: 5_000, kind: "scene", edge: "end", subject: "glass_1", relation: "placed_at", target: "sink" },
    { id: 4, t: 100_000, kind: "signal", name: "put glass in sink", object: "glass_1" },
    { id: 5, t: 250_000, kind: "activity", edge: "start", activity: "cooking" },
    { id: 6, t: 300_000, kind: "activity", edge: "start", activity: "eating" },
    { id: 7, t: 300_000, kind: "activity", edge: "end", activity: "cooking" },
    { id: 8, t: 400_000, kind: "scene", edge: "end", subject: "mug_1", relation: "placed_at", target: "sink" },
  ];
  await store.load(lines, CATALOG);
  const o = oracle(lines, CATALOG);
  // 손 기록이 정말 그 경우를 만드는지(정답 계산기 기준)
  expect(o.ask("H", { object: "glass_1", t: 150_000, unseenMin: 1 })).toEqual([{ object: "mug_1", overlapSec: 3, container: "sink" }]);
  expect(o.ask("C", { from: "cooking", to: "eating", withinSec: 60, t: 350_000 })).toBe(0);
  const cases: [QName, Params[QName]][] = [
    ["H", { object: "glass_1", t: 150_000, unseenMin: 1 }], ["H", { object: "mug_1", t: 150_000, unseenMin: 1 }],
    ["A", { object: "mug_1", t: 350_000 }], ["B", { object: "mug_1", t: 350_000 }],
    ["C", { from: "cooking", to: "eating", withinSec: 60, t: 350_000 }],
  ];
  for (const [q, p] of cases) {
    expect((await ask(store, q, p as never)).answer, `${store.name} ${q} ${JSON.stringify(p)}`).toEqual(o.ask(q, p as never));
  }
}

/** 답이 비지 않았는가(시작점이 모두 빈 답이면 시험이 아무것도 못 본다) */
function filled(q: QName, a: Answers[QName]): boolean {
  if (a === null) return false;
  if (Array.isArray(a)) return a.length > 0;
  if (typeof a === "number") return a > 0;
  if (q === "D") return (a as Answers["D"]).n > 0;
  return true;
}

/** 질문마다 시작점 5개 */
function pickCases(lines: Line[], o: Oracle): Cases {
  const end = lines[lines.length - 1].t; // 잘린 끝: 끝 줄이 없는 구간이 열려 있다
  const at = (f: number) => lines[Math.floor((lines.length - 1) * f)].t;
  const mid = midnightInsideRun(lines) ?? at(0.5);

  // 놓인 횟수가 많은 물건 순서(같으면 이름 순서)
  const placedCount = new Map<string, number>();
  const firstPlaced = new Map<string, number>();
  for (const l of lines) {
    if (l.kind !== "scene" || l.relation !== PLACED || l.edge !== "start") continue;
    placedCount.set(l.subject, (placedCount.get(l.subject) ?? 0) + 1);
    if (!firstPlaced.has(l.subject)) firstPlaced.set(l.subject, l.t);
  }
  const busy = [...placedCount].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([x]) => x);
  const never = CATALOG.objects.map((x) => x.id).find((x) => !placedCount.has(x)) ?? UNKNOWN;
  const objects = CATALOG.objects.map((x) => x.id);

  // A: 열린 구간, 없는 이름, 자정 넘김, 처음 놓이기 1밀리초 전(null)과 그 시각(양 끝 포함)
  const A: Params["A"][] = [
    { object: busy[0], t: end }, { object: UNKNOWN, t: end }, { object: busy[1], t: mid },
    { object: busy[2], t: firstPlaced.get(busy[2])! - 1 }, { object: busy[2], t: firstPlaced.get(busy[2])! },
  ];

  // B: 가장 깊은 사슬, 칸 관계가 바뀐 바로 그 시각, 놓인 적 없는 물건
  const depth = (object: string, t: number) => o.ask("B", { object, t })?.chain.length ?? 0;
  const deepest = [...objects].sort((a, b) => depth(b, end) - depth(a, end) || (a < b ? -1 : 1))[0];
  const change = lines.find((l): l is Extract<Line, { kind: "container" }> => l.kind === "container" && l.edge === "end");
  const changed = change && objects.find((x) => o.ask("B", { object: x, t: change.t - 1 })?.chain.includes(change.inner));
  const B: Params["B"][] = [
    { object: deepest, t: end }, { object: deepest, t: mid }, { object: never, t: end }, { object: busy[0], t: at(0.6) },
    changed ? { object: changed, t: change!.t } : { object: busy[1], t: at(0.3) },
  ];

  // C: 「P 끝 → 60초 안에 Q 시작」이 가장 많은 짝 두 개, Q 시작 1밀리초 전에 자른 시각(그 시작은 아직 없다), 창이 기록 시작보다 앞인 시각
  const pairs = new Map<string, number>(), lastStart = new Map<string, number>();
  const acts = lines.filter((l): l is Extract<Line, { kind: "activity" }> => l.kind === "activity");
  for (let i = 1; i < acts.length; i++) {
    const p = acts[i - 1], q = acts[i];
    if (p.edge !== "end" || q.edge !== "start" || q.t - p.t > 60_000) continue;
    const k = `${p.activity}|${q.activity}`;
    pairs.set(k, (pairs.get(k) ?? 0) + 1);
    if (q.t > p.t) lastStart.set(k, q.t);
  }
  const [p1, p2] = [...pairs].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([k]) => k.split("|"));
  const C: Params["C"][] = [
    { from: p1[0], to: p1[1], withinSec: 60, t: end }, { from: p1[0], to: p1[1], withinSec: 5, t: mid },
    { from: p2[0], to: p2[1], withinSec: 120, t: at(0.7) }, { from: p1[0], to: p1[1], withinSec: 60, t: (lastStart.get(p1.join("|")) ?? end + 1) - 1 },
    { from: p1[0], to: p1[1], withinSec: 60, t: lines[0].t + 10 * DAY_MS },
  ];

  // D: 자리 떠남이 가장 많이 잡히는 활동 두 개, 자정 넘김, 없는 활동
  const dn = (activity: string, t: number) => o.ask("D", { activity, t }).n;
  const names = CATALOG.activities.map((a) => a.name);
  const [d1, d2] = [...names].sort((a, b) => dn(b, end) - dn(a, end) || (a < b ? -1 : 1));
  const D: Params["D"][] = [
    { activity: d1, t: end }, { activity: d1, t: mid }, { activity: d2, t: at(0.6) },
    { activity: "sleeping", t: mid }, { activity: "no_such_activity", t: end },
  ];

  // E·F: 열린 구간, 자정 넘김, 놓친 도움 신호 시각 그대로, 가장 이른 놓친 도움·밤 줄이 창 시작에 딱 걸리는 시각, 밤 줄 시각 그대로
  const missAt = o.ask("E", { t: end })[0]?.t ?? at(0.5);
  const firstMiss = o.ask("E", { t: at(0.3) })[0]?.t ?? lines[0].t;
  const nights = lines.filter((l): l is Extract<Line, { kind: "night" }> => l.kind === "night");
  const nightAt = nights[Math.floor(nights.length / 2)]?.t ?? at(0.5);
  const edge = (t: number) => (t + WINDOW_MS <= end ? t + WINDOW_MS : at(0.4)); // 그 줄이 t - 30일에 딱 놓이는 시각
  const E: Params["E"][] = [{ t: end }, { t: mid }, { t: missAt }, { t: edge(firstMiss) }, { t: at(0.4) }];
  const F: Params["F"][] = [{ t: end }, { t: mid }, { t: nightAt }, { t: edge(nights[0]?.t ?? end) }, { t: at(0.6) }];

  // G: 밤 줄 시각마다 도움 화살표를 물어 거리가 가장 먼 답, 오늘 뺀 답(거리 0), 근거가 빈 답, 오늘 판본에 있는 화살표(null), 뺀 적 없는 활동
  const helps = CATALOG.activities.filter((a) => a.help).map((a) => ({ activity: a.name, action: a.help!.action }));
  const gs: { p: Params["G"]; a: Answers["G"] }[] = [];
  for (const n of nights) for (const h of helps) gs.push({ p: { ...h, t: n.t + H_MS }, a: o.ask("G", { ...h, t: n.t + H_MS }) });
  const hit = gs.filter((g) => g.a !== null);
  const far = [...hit].sort((x, y) => y.a!.hops - x.a!.hops)[0];
  const today = hit.find((g) => g.a!.hops === 0) ?? hit[1];
  const empty = hit.find((g) => g.a!.evidence.length === 0) ?? hit[2];
  const present = nights.at(-1) && helps.find((h) => nights.at(-1)!.arrows.some((a) => a.key === `${h.activity} ongoing|Timeout|${h.activity} done|${h.action}`));
  const G: Params["G"][] = [
    ...[far, today, empty].filter(Boolean).map((g) => g!.p),
    present ? { ...present, t: end } : { activity: helps[0].activity, action: helps[0].action, t: end },
    { activity: "no_such_activity", action: "clear cup", t: end },
  ];

  // H: 같은 값이 있는 답, 3개 찬 답, 자정 넘김에서 빈 답 아닌 것, 없는 이름, 방금 보여 빈 답
  const hs: { p: Params["H"]; a: Answers["H"] }[] = [];
  for (const t of [end, mid, at(0.25), at(0.5), at(0.75)]) {
    for (const object of objects) hs.push({ p: { object, t, unseenMin: 30 }, a: o.ask("H", { object, t, unseenMin: 30 }) });
  }
  const tied = hs.find((h) => h.a.some((x, i) => i > 0 && x.overlapSec === h.a[i - 1].overlapSec));
  const full = hs.find((h) => h.a.length === 3 && h !== tied);
  const atMid = hs.find((h) => h.p.t === mid && h.a.length > 0);
  const recent = hs.find((h) => h.a.length === 0 && placedCount.has(h.p.object));
  const H: Params["H"][] = [
    ...[tied, full, atMid, recent].filter(Boolean).map((h) => h!.p),
    { object: UNKNOWN, t: end, unseenMin: 30 },
  ];

  const cases: Cases = { A, B, C, D, E, F, G, H };
  // 시작점이 모두 빈 답이면 같은 답 시험이 아무것도 보지 못한다
  for (const q of Object.keys(cases) as QName[]) {
    const ps = cases[q] as Params[QName][];
    if (!ps.some((p) => filled(q, o.ask(q, p as never) as Answers[QName]))) throw new Error(`${q}: 시작점 ${ps.length}개가 모두 빈 답이다`);
  }
  return cases;
}

/** 날을 넘는 활동 실행(잠 등) 안의 자정 뒤 시각. 마지막 것을 고른다. 없으면 undefined. */
function midnightInsideRun(lines: Line[]): number | undefined {
  const open = new Map<string, number>();
  let found: number | undefined;
  for (const l of lines) {
    if (l.kind !== "activity") continue;
    if (l.edge === "start") { open.set(l.activity, l.t); continue; }
    const s = open.get(l.activity);
    open.delete(l.activity);
    if (s === undefined) continue;
    const midnight = Math.floor((l.t + 9 * H_MS) / DAY_MS) * DAY_MS - 9 * H_MS; // 끝난 날의 서울 0시
    if (s < midnight && midnight < l.t) found = midnight + Math.floor(Math.min(H_MS, (l.t - midnight) / 2));
  }
  return found;
}
