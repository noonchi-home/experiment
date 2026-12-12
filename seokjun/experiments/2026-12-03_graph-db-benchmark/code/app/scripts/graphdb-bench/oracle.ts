/**
 * 정답 계산기: 저장소 없이, 저장소에 넣는 원래 기록 줄과 고정 목록만 보고 질문 8개에 답한다(정답 기록은 쓰지 않는다).
 * 빠르기보다 뻔하게 맞는 것을 고른다. 다만 12달(약 73만 줄)에서도 질문마다 몇 초 안에 답하도록 줄을 한 번만 나눠 둔다.
 *
 * 공통 규칙(questions.ts의 답 모양, 계획 Task 4):
 * - 질문 시각 p.t 뒤의 줄은 보지 않는다. 그래서 p.t 뒤에 끝난 구간은 「아직 안 끝남」이다.
 * - 놓임·칸 관계·활동 구간은 [시작, 끝)이다. 끝 줄이 없으면 열린 구간이다.
 * - 「지난 30일」은 밀리초로 [p.t - 30일, p.t]다(양 끝 포함).
 * - 「그 뒤」는 줄 번호(id) 순서로 뒤다. 줄 번호는 시각순이라 같은 시각의 줄도 순서가 정해진다.
 */
import type { Catalog } from "./catalog";
import { PLACED, ROOM_PREFIX, WINDOW_MS, type Line, type Ms } from "./records";
import type { Answers, Params, QName } from "./questions";

type Of<K extends Line["kind"]> = Extract<Line, { kind: K }>;
/** 구간 [s, e). e = null이면 끝 줄이 없다. at은 놓인 칸(놓임) 또는 바깥 칸(칸 관계), who는 놓인 물건 */
interface Iv { who: string; at: string; s: Ms; e: Ms | null }
/** 활동 실행 하나: 시작 줄과 끝 줄 */
interface Run { s: Of<"activity">; e: Of<"activity"> | null }

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** 오름차순 배열에서 key(x) ≤ v인 마지막 위치(없으면 -1) */
function lastLE<T>(arr: T[], key: (x: T) => number, v: number): number {
  let lo = 0, hi = arr.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (key(arr[mid]) <= v) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
const push = <K, V>(m: Map<K, V[]>, k: K, v: V): void => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
/** p.t에서 본 구간 끝: p.t 뒤의 끝 줄은 아직 없는 것이다 */
const endAt = (e: Ms | null, t: Ms): Ms | null => (e !== null && e <= t ? e : null);

export function oracle(lines: Line[], catalog: Catalog): { ask<Q extends QName>(q: Q, p: Params[Q]): Answers[Q] } {
  const all = [...lines].sort((a, b) => a.id - b.id);

  // ── 한 번만 나눠 두기 ──
  const placedByObj = new Map<string, Iv[]>(), placedByCont = new Map<string, Iv[]>();
  const insideByInner = new Map<string, Iv[]>();
  const seenAt = new Map<string, Ms[]>(); // 물건 → 그 물건이 subject나 target인 scene 줄 시각
  const runsByAct = new Map<string, Run[]>();
  const endsByAct = new Map<string, Of<"activity">[]>(), startsByAct = new Map<string, Of<"activity">[]>();
  const activities: Of<"activity">[] = [];
  const leftSeat: Of<"signal">[] = [], back: Of<"signal">[] = []; // 자리 떠남, 돌아옴(앉음·사람 나타남)
  const finishes: Of<"signal">[] = [];
  const robotAt = new Map<string, Ms[]>(); // 「행동|물건」 → 로봇 줄 시각
  const firesByVersion = new Map<number, Of<"fire">[]>();
  const nights: Of<"night">[] = [];
  const finishing = new Map(catalog.finishing.map((f) => [f.signal, f]));

  const openPlaced = new Map<string, Iv>(), openInside = new Map<string, Iv>(), openRun = new Map<string, Run>();
  for (const l of all) {
    switch (l.kind) {
      case "scene": {
        push(seenAt, l.subject, l.t);
        if (l.target !== l.subject) push(seenAt, l.target, l.t);
        if (l.relation !== PLACED) break;
        const k = `${l.subject}|${l.target}`;
        if (l.edge === "start") {
          const iv: Iv = { who: l.subject, at: l.target, s: l.t, e: null };
          openPlaced.set(k, iv);
          push(placedByObj, l.subject, iv);
          push(placedByCont, l.target, iv);
        } else {
          const iv = openPlaced.get(k);
          if (iv) { iv.e = l.t; openPlaced.delete(k); }
        }
        break;
      }
      case "container": {
        const k = `${l.inner}|${l.outer}`;
        if (l.edge === "start") {
          const iv: Iv = { who: l.inner, at: l.outer, s: l.t, e: null };
          openInside.set(k, iv);
          push(insideByInner, l.inner, iv);
        } else {
          const iv = openInside.get(k);
          if (iv) { iv.e = l.t; openInside.delete(k); }
        }
        break;
      }
      case "activity": {
        activities.push(l);
        if (l.edge === "start") {
          const r: Run = { s: l, e: null };
          openRun.set(l.activity, r);
          push(runsByAct, l.activity, r);
          push(startsByAct, l.activity, l);
        } else {
          const r = openRun.get(l.activity);
          if (r) { r.e = l; openRun.delete(l.activity); }
          push(endsByAct, l.activity, l);
        }
        break;
      }
      case "signal":
        if (l.name === "left seat") leftSeat.push(l);
        else if (l.name === "sat down" || l.name === "person appeared") back.push(l);
        if (finishing.has(l.name)) finishes.push(l);
        break;
      case "robot": push(robotAt, `${l.action}|${l.object ?? ""}`, l.t); break;
      case "fire": push(firesByVersion, l.version, l); break;
      case "night": nights.push(l); break;
    }
  }

  const byT = (x: { t: Ms }) => x.t, byS = (x: { s: Ms }) => x.s, byId = (x: { id: number }) => x.id;
  /** 첫 줄이 id보다 뒤인 위치 */
  const after = <T extends { id: number }>(arr: T[], id: number): T | undefined => arr[lastLE(arr, byId, id) + 1];
  /** t에 그 활동이 켜져 있던 실행: 시작 ≤ t < 끝 */
  const runAt = (act: string, t: Ms, now: Ms): Run | null => {
    const runs = runsByAct.get(act) ?? [];
    const i = lastLE(runs, (r) => r.s.t, t);
    if (i < 0) return null;
    const end = endAt(runs[i].e?.t ?? null, now);
    return end === null || t < end ? runs[i] : null;
  };

  // ── 질문 ──
  const A = ({ object, t }: Params["A"]): Answers["A"] => {
    const ivs = placedByObj.get(object) ?? [];
    const i = lastLE(ivs, byS, t);
    return i < 0 ? null : { container: ivs[i].at };
  };

  const B = ({ object, t }: Params["B"]): Answers["B"] => {
    const a = A({ object, t });
    if (!a) return null;
    const chain = [a.container];
    for (let guard = 0; guard < 100; guard++) {
      const ivs = insideByInner.get(chain[chain.length - 1]) ?? [];
      // t에 열려 있는 칸 관계(가장 늦게 시작한 것)
      let out: string | null = null;
      for (let i = lastLE(ivs, byS, t); i >= 0; i--) {
        const end = endAt(ivs[i].e, t);
        if (end === null || t < end) { out = ivs[i].at; break; }
      }
      if (out === null) return { chain, room: null };
      if (out.startsWith(ROOM_PREFIX)) return { chain, room: out.slice(ROOM_PREFIX.length) };
      chain.push(out);
    }
    throw new Error(`칸 관계가 돈다: ${chain.join(" → ")}`);
  };

  const C = ({ from, to, withinSec, t }: Params["C"]): Answers["C"] => {
    const starts = startsByAct.get(to) ?? [];
    let n = 0;
    for (const e of endsByAct.get(from) ?? []) {
      if (e.t < t - WINDOW_MS || e.t > t) continue;
      const s = after(starts, e.id);
      if (s && s.t <= t && s.t - e.t <= withinSec * 1000) n++;
    }
    return n;
  };

  const D = ({ activity, t }: Params["D"]): Answers["D"] => {
    const secs: number[] = [];
    for (const l of leftSeat) {
      if (l.t < t - WINDOW_MS || l.t > t) continue;
      const run = runAt(activity, l.t, t);
      if (!run) continue;
      const r = after(back, l.id);
      const end = endAt(run.e?.t ?? null, t);
      if (!r || r.t > t || (end !== null && r.t >= end)) continue; // 구간 끝 전에 돌아오지 않음
      secs.push((r.t - l.t) / 1000);
    }
    if (!secs.length) return { n: 0, meanSec: null, medianSec: null };
    secs.sort((a, b) => a - b);
    const mid = secs.length >> 1;
    const median = secs.length % 2 ? secs[mid] : (secs[mid - 1] + secs[mid]) / 2;
    return { n: secs.length, meanSec: secs.reduce((a, b) => a + b, 0) / secs.length, medianSec: median };
  };

  const E = ({ t }: Params["E"]): Answers["E"] => {
    const out: Answers["E"] = [];
    for (const l of finishes) {
      if (l.t < t - WINDOW_MS || l.t > t) continue;
      const f = finishing.get(l.name)!;
      const run = runAt(f.activity, l.t, t);
      if (!run) continue; // 그 활동 실행 밖의 신호
      const helped = (robotAt.get(`${f.action}|${l.object ?? ""}`) ?? []).some((rt) => rt >= run.s.t && rt <= l.t);
      if (!helped) out.push({ t: l.t, activity: f.activity, action: f.action, object: l.object ?? null });
    }
    return out.sort((a, b) => a.t - b.t || cmp(a.activity, b.activity) || cmp(a.object ?? "", b.object ?? ""));
  };

  const F = ({ t }: Params["F"]): Answers["F"] => {
    const out: Answers["F"] = [];
    for (const n of nights) {
      if (n.t < t - WINDOW_MS || n.t > t) continue;
      const by = new Map<string, { fires: number; falseFires: number }>();
      for (const f of firesByVersion.get(n.version) ?? []) {
        if (f.t > t) continue;
        const [from, , to] = f.arrow.split("|");
        if (from === to) continue;
        const x = by.get(f.arrow) ?? { fires: 0, falseFires: 0 };
        x.fires++;
        // 울림 뒤 처음 나오는 활동 줄(어느 활동이든)이 만드는 상태
        const next = after(activities, f.id);
        if (next && next.t <= t && `${next.activity} ${next.edge === "start" ? "ongoing" : "done"}` !== to) x.falseFires++;
        by.set(f.arrow, x);
      }
      for (const [arrow, x] of by) out.push({ version: n.version, arrow, ...x });
    }
    return out.sort((a, b) => a.version - b.version || cmp(a.arrow, b.arrow));
  };

  const G = ({ activity, action, t }: Params["G"]): Answers["G"] => {
    const key = `${activity} ongoing|Timeout|${activity} done|${action}`;
    const i = lastLE(nights, byT, t);
    if (i < 0 || nights[i].arrows.some((a) => a.key === key)) return null;
    for (let j = i; j >= 0; j--) {
      const d = nights[j].dropped.find((x) => x.key === key);
      if (d) return { dropVersion: nights[j].version, hops: nights[i].version - nights[j].version, evidence: [...d.evidence].sort((a, b) => a - b) };
    }
    return null;
  };

  const H = ({ object, t, unseenMin }: Params["H"]): Answers["H"] => {
    const seen = seenAt.get(object) ?? [];
    const i = lastLE(seen, (x) => x, t);
    if (i < 0 || t - seen[i] <= unseenMin * 60_000) return [];
    const lo = t - WINDOW_MS;
    const sum = new Map<string, number>();
    for (const x of placedByObj.get(object) ?? []) {
      if (x.s > t) break;
      const xs = Math.max(x.s, lo), xe = endAt(x.e, t) ?? t;
      if (xe <= xs) continue;
      for (const y of placedByCont.get(x.at) ?? []) {
        if (y.who === object || y.s > t) continue;
        const ms = Math.min(xe, endAt(y.e, t) ?? t) - Math.max(xs, y.s);
        if (ms > 0) sum.set(y.who, (sum.get(y.who) ?? 0) + ms);
      }
    }
    return [...sum]
      .map(([o, ms]) => ({ object: o, overlapSec: ms / 1000, container: A({ object: o, t })?.container ?? null }))
      .sort((a, b) => b.overlapSec - a.overlapSec || cmp(a.object, b.object))
      .slice(0, 3);
  };

  const Q: { [K in QName]: (p: Params[K]) => Answers[K] } = { A, B, C, D, E, F, G, H };
  return { ask: <K extends QName>(q: K, p: Params[K]): Answers[K] => Q[q](p) };
}
