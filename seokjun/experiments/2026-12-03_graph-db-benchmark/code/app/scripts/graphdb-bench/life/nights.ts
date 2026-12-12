/**
 * 밤 판본 만드는 규칙(이상적 조건 ⑧, 설계 6.5절). 밤 AI 없이 지난 14일 기록 줄만 보고 기계적으로 만든다.
 *
 * 「이동」을 세는 법 (제 판단):
 * 1. 상태가 바뀐 이동: 활동 줄 하나(「X ongoing」이나 「X done」이 됨)마다, 바로 앞 활동 줄 뒤에 나온 신호 중
 *    그 줄 앞 CREDIT_SEC초 안의 신호를 모두 그 이동의 신호로 센다(Timeout은 3번에서 센다).
 *    로봇은 어느 신호 때문에 바뀌었는지 모르므로, 자리를 뜨자마자 컵을 치우면 「자리 떠남 → 마시기 끝」도 함께 배운다.
 *    다만 그 출발 상태에서 그 신호가 온 횟수 중 이동이 일어난 비율이 MIN_SHARE보다 낮으면 두지 않는다.
 *    이렇게 우연히 같이 나온 신호로 배운 화살표가 헛울림(질문 F)을 낸다.
 * 2. 타이머: 도움 활동이 켜져 있을 때 자리 떠남 = 「X ongoing → X ongoing, Start_Timer」.
 *    자리를 뜬 뒤 앉음·사람 나타남 = 「X ongoing → X ongoing, Stop_Timer」.
 * 3. 도움: 자리를 뜬 뒤 타이머 시간(고정 목록) 넘게 앉거나 나타나지 않았는데 그때까지 안 끝난 실행은
 *    「X ongoing → Timeout → X done, 도움 행동」 이동 한 번으로 센다. 사람이 나중에 직접 마무리했으면 로봇이 할 수 있었던 일이다.
 * 지난 windowDays일 동안 minCount번 이상인 이동만 화살표로 둔다. 근거(evidence)는 그 이동이 일어난 줄 id
 * (1·3은 활동 줄, 2는 신호 줄)다. 앞 판본에 있다가 빠진 화살표는 dropped에 key와 남은 근거 줄 id를 넣는다.
 */
import { CATALOG } from "../catalog";
import { arrowKey, DAY_MS, type Arrow, type Dropped, type Line } from "../records";

export const NIGHT_RULE = { windowDays: 14, minCount: 3 } as const; // 지난 14일에 3번 이상인 이동만 화살표로 둔다(제 판단, decisions.md에 적음)
/** 활동 줄 앞 몇 초 안의 신호를 그 이동의 신호로 세나(제 판단) */
export const CREDIT_SEC = 10;
/** 1번 이동: 그 출발 상태에서 그 신호가 온 횟수 중 이동이 일어난 비율의 하한(제 판단). 앉을 때마다 울리는 화살표 수십 개를 막는다 */
export const MIN_SHARE = 0.1;
/** 밤 판본을 고르는 창(밀리초) */
export const NIGHT_WINDOW_MS = NIGHT_RULE.windowDays * DAY_MS;

type Night = Extract<Line, { kind: "night" }>;
type Draft = Omit<Arrow, "evidence" | "key">;

const HELP = new Map(CATALOG.activities.filter((a) => a.help).map((a) => [a.name, a.help!]));
const SEAT = new Set(["left seat", "sat down", "person appeared"]);

/**
 * version 판본의 밤 줄을 만든다. recent는 그 밤 앞 windowDays일의 기록 줄(시각순), prev는 앞 판본의 화살표.
 * 돌려주는 줄의 id와 t는 0이다. 기록에 넣는 쪽(year.ts)이 채운다.
 */
export function buildNight(version: number, day: string, recent: Line[], prev: Arrow[]): Night {
  const seen = new Map<string, { draft: Draft; ids: number[] }>();
  const add = (draft: Draft, id: number): void => {
    const key = arrowKey(draft);
    const x = seen.get(key) ?? { draft, ids: [] };
    x.ids.push(id);
    seen.set(key, x);
  };

  // 창이 시작될 때 이미 켜져 있던 활동은 창 안 첫 줄이 끝 줄인 것이다.
  const startOpen = new Set<string>();
  const first = new Set<string>();
  for (const l of recent) {
    if (l.kind !== "activity" || first.has(l.activity)) continue;
    first.add(l.activity);
    if (l.edge === "end") startOpen.add(l.activity);
  }

  // 1. 상태가 바뀐 이동. 신호가 올 때마다 그때 켜진 활동을 세어 둔다(비율의 분모).
  const sigTotal = new Map<string, number>(), sigOngoing = new Map<string, number>();
  const on = new Set(startOpen);
  let sigs: Extract<Line, { kind: "signal" }>[] = [];
  for (const l of recent) {
    if (l.kind === "signal") {
      sigs.push(l);
      sigTotal.set(l.name, (sigTotal.get(l.name) ?? 0) + 1);
      for (const a of on) sigOngoing.set(`${a} ongoing|${l.name}`, (sigOngoing.get(`${a} ongoing|${l.name}`) ?? 0) + 1);
      continue;
    }
    if (l.kind !== "activity") continue;
    if (l.edge === "start") on.add(l.activity); else on.delete(l.activity);
    const to = `${l.activity} ${l.edge === "start" ? "ongoing" : "done"}`;
    const from = `${l.activity} ${l.edge === "start" ? "done" : "ongoing"}`;
    const names = new Set<string>();
    for (const s of sigs) {
      if (s.name === "Timeout" || l.t - s.t > CREDIT_SEC * 1000 || names.has(s.name)) continue;
      names.add(s.name);
      add({ from, signal: s.name, to }, l.id);
    }
    sigs = [];
  }

  // 2·3. 도움 활동의 타이머와 도움
  const open = new Set([...startOpen].filter((a) => HELP.has(a)));
  const leftAt = new Map<string, number>(); // 타이머가 돌고 있을 활동 → 자리 떠난 시각
  const due = new Set<string>(); // 타이머가 다 됐을 실행
  for (const l of recent) {
    if (l.kind === "signal" && SEAT.has(l.name)) {
      for (const act of open) {
        const sec = HELP.get(act)!.timerSec;
        const left = leftAt.get(act);
        if (left !== undefined && l.t >= left + sec * 1000) due.add(act);
        const on = `${act} ongoing`;
        if (l.name === "left seat") {
          add({ from: on, signal: l.name, to: on, action: "Start_Timer", timerSec: sec }, l.id);
          leftAt.set(act, l.t);
        } else if (left !== undefined) {
          add({ from: on, signal: l.name, to: on, action: "Stop_Timer" }, l.id);
          leftAt.delete(act);
        }
      }
    }
    if (l.kind !== "activity" || !HELP.has(l.activity)) continue;
    const act = l.activity;
    if (l.edge === "start") { open.add(act); continue; }
    const help = HELP.get(act)!;
    const left = leftAt.get(act);
    if (due.has(act) || (left !== undefined && l.t >= left + help.timerSec * 1000)) {
      add({ from: `${act} ongoing`, signal: "Timeout", to: `${act} done`, action: help.action, timerSec: help.timerSec }, l.id);
    }
    open.delete(act);
    due.delete(act);
    leftAt.delete(act);
  }

  /** 1번 이동의 비율: 이동 횟수 ÷ 그 출발 상태에서 그 신호가 온 횟수 */
  const share = (d: Draft, n: number): number => {
    const act = d.from.slice(0, d.from.lastIndexOf(" "));
    const ongoing = sigOngoing.get(`${act} ongoing|${d.signal}`) ?? 0;
    const tries = d.from.endsWith(" ongoing") ? ongoing : (sigTotal.get(d.signal) ?? 0) - ongoing;
    return tries > 0 ? n / tries : 1;
  };
  const arrows: Arrow[] = [...seen]
    .filter(([, x]) => x.ids.length >= NIGHT_RULE.minCount && (x.draft.action !== undefined || share(x.draft, x.ids.length) >= MIN_SHARE))
    .map(([key, x]) => ({ key, ...x.draft, evidence: [...x.ids].sort((a, b) => a - b) }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const now = new Set(arrows.map((a) => a.key));
  const dropped: Dropped[] = prev
    .filter((a) => !now.has(a.key))
    .map((a) => ({ key: a.key, evidence: [...(seen.get(a.key)?.ids ?? [])].sort((x, y) => x - y) }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { id: 0, t: 0, kind: "night", version, day, arrows, dropped };
}
