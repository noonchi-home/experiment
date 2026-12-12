/**
 * 측정용 시작점 고르기. 같은 기록·같은 시드면 같은 시작점이 나오고, 세 저장소에 똑같이 준다.
 * - 시각은 시드 난수로 [기록 시작 + 30일, 기록 끝]에서 고른다(「지난 30일」 창이 기록 안에 꽉 찬다).
 *   기록이 60일보다 짧으면 뒤쪽 절반에서 고른다.
 * - 답이 빈 시작점(null, 0, 빈 목록)은 질문이 일을 덜 하므로 피한다. 50번 뽑아도 못 찾으면 빈 답도 쓴다.
 * - B의 깊이는 칸 사슬 길이(1~6), G의 깊이는 거슬러 간 판본 수(hops, 2~6)다. 깊이를 주면 그 깊이의 답만 고른다(없으면 빈 목록).
 * - G는 근거가 있는 답을 먼저 고른다. 깊이를 안 주면 거리 2~6인 답 → 다른 거리의 답 → 답 없음 순서로 고른다.
 */
import type { Catalog } from "./catalog";
import { oracle } from "./oracle";
import type { Answers, Params, QName } from "./questions";
import { PLACED, WINDOW_MS, type Line } from "./records";
import { rng } from "./rng";

type Oracle = ReturnType<typeof oracle>;
type Rng = ReturnType<typeof rng>;

/** 같은 기록 배열의 정답 계산기는 한 번만 만든다(질문·깊이마다 pickParams를 부른다) */
const oracles = new WeakMap<Line[], Oracle>();
export function oracleOf(lines: Line[], catalog: Catalog): Oracle {
  let o = oracles.get(lines);
  if (!o) oracles.set(lines, (o = oracle(lines, catalog)));
  return o;
}

/** 빈 답이 아닌가(답 없음, 0, 빈 목록, D의 n = 0이면 빈 답) */
export function filled(q: QName, a: Answers[QName]): boolean {
  if (a === null) return false;
  if (Array.isArray(a)) return a.length > 0;
  if (typeof a === "number") return a > 0;
  if (q === "D") return (a as Answers["D"]).n > 0;
  return true;
}

/** gen으로 tries번까지 뽑아 good인 것을 count개 모은다. must가 아니면 모자란 만큼 good이 아닌 것으로 채운다 */
function collect<T>(count: number, tries: number, gen: () => T, good: (x: T) => boolean, must: boolean): T[] {
  const out: T[] = [], spare: T[] = [];
  for (let i = 0; i < tries && out.length < count; i++) {
    const x = gen();
    if (good(x)) out.push(x);
    else if (spare.length < count) spare.push(x);
  }
  return must ? out : [...out, ...spare].slice(0, count);
}

/** 시드 난수로 섞는다(Fisher–Yates) */
function shuffle<T>(xs: T[], r: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = r.int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pickParams<Q extends QName>(q: Q, lines: Line[], catalog: Catalog, seed: number, count: number, depth?: number): Params[Q][] {
  if (!lines.length || count < 1) return [];
  const o = oracleOf(lines, catalog);
  const r = rng((seed * 1_000_003 + "ABCDEFGH".indexOf(q) * 7_919 + (depth ?? 0) * 101) >>> 0);
  const start = lines[0].t, end = lines[lines.length - 1].t;
  const lo = start + Math.min(WINDOW_MS, Math.floor((end - start) / 2));
  const time = (): number => r.int(lo, end);

  // 한 번이라도 놓인 물건(놓인 적 없는 물건은 A·B·H가 언제나 빈 답이다)
  const placed = [...new Set(lines.flatMap((l) => (l.kind === "scene" && l.relation === PLACED ? [l.subject] : [])))].sort();
  const objects = placed.length ? placed : catalog.objects.map((x) => x.id);
  const ask = <K extends QName>(k: K, p: Params[K]): Answers[K] => o.ask(k, p);
  const pick = <K extends QName>(k: K, gen: () => Params[K]): Params[K][] =>
    collect(count, count * 50, gen, (p) => filled(k, ask(k, p) as Answers[QName]), false);

  const out = ((): Params[QName][] => {
    switch (q) {
      case "A": return pick("A", () => ({ object: r.pick(objects), t: time() }));
      case "B": {
        const gen = (): Params["B"] => ({ object: r.pick(objects), t: time() });
        if (depth === undefined) return pick("B", gen);
        // 깊은 사슬은 드물다(3~6겹은 물건 2~3개): 넉넉히 뽑는다
        return collect(count, 20_000, gen, (p) => ask("B", p)?.chain.length === depth, true);
      }
      case "C": {
        // 「P 끝 뒤 60초 안에 Q 시작」이 실제로 있었던 짝에서 고른다
        const acts = lines.filter((l): l is Extract<Line, { kind: "activity" }> => l.kind === "activity");
        const pairs: [string, string][] = [];
        for (let i = 1; i < acts.length; i++) {
          const a = acts[i - 1], b = acts[i];
          if (a.edge === "end" && b.edge === "start" && b.t - a.t <= 60_000) pairs.push([a.activity, b.activity]);
        }
        const names = catalog.activities.map((a) => a.name);
        return pick("C", () => {
          const [from, to] = pairs.length ? r.pick(pairs) : [r.pick(names), r.pick(names)];
          return { from, to, withinSec: 60, t: time() };
        });
      }
      case "D": {
        const names = catalog.activities.map((a) => a.name);
        return pick("D", () => ({ activity: r.pick(names), t: time() }));
      }
      case "E": return pick("E", () => ({ t: time() }));
      case "F": return pick("F", () => ({ t: time() }));
      case "G": {
        // 밤 줄 시각마다 도움 화살표를 모두 묻는다(질문은 밤에 던진다)
        const helps = catalog.activities.filter((a) => a.help).map((a) => ({ activity: a.name, action: a.help!.action }));
        const cands: { p: Params["G"]; a: Answers["G"] }[] = [];
        for (const l of lines) {
          if (l.kind !== "night") continue;
          for (const h of helps) cands.push({ p: { ...h, t: l.t }, a: ask("G", { ...h, t: l.t }) });
        }
        // 고르는 순서(작을수록 먼저): 거리 2~6이고 근거 있음 0, 거리 2~6이고 근거 없음 1, 다른 거리 2·3, 답 없음 4
        const tier = (a: Answers["G"]): number =>
          a === null ? 4 : (a.hops >= 2 && a.hops <= 6 ? 0 : 2) + (a.evidence.length ? 0 : 1);
        const pool = depth === undefined ? cands : cands.filter((c) => c.a?.hops === depth);
        // 섞은 뒤 순서대로 안정 정렬: 같은 순위 안에서는 시드 난수 순서
        return shuffle(pool, r).sort((x, y) => tier(x.a) - tier(y.a)).slice(0, count).map((c) => c.p);
      }
      case "H": return pick("H", () => ({ object: r.pick(objects), t: time(), unseenMin: 30 }));
    }
    throw new Error(`모르는 질문: ${q}`);
  })();
  return out as Params[Q][];
}
