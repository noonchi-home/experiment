// 상태 = 사실 목록(EAI의 물건·상태·관계 표현). 사실 하나는 "술어 인자…" 글이다.
//   near X         폰을 든 사람(도우미)이 X 앞에 있다
//   holding O      도우미가 O를 들고 있다 / handempty 손이 비었다
//   on O S         O가 면 S 위에 있다 / inside O C  O가 그릇 C 안에 있다
//   closed C       C의 문이 닫혀 있다 / power_on D  가전 D가 켜져 있다
//   filled O       컵 O가 채워져 있다
//   user_at S      사용자가 S에 있다 / user_reach S  S는 사용자 손이 닿는 면이다 / has_user O  사용자가 O를 받았다
// 계획이 아는 상태(belief)와 실제 상태(truth)는 다를 수 있다. 계획 쪽에서 모르는 사실은 unknown에 둔다(EAI에는 없는, 실제 집을 위한 부분).

export type Fact = string;
export interface Literal { fact: Fact; neg?: boolean }

export interface State {
  facts: Set<Fact>;   // 실제로 참인 사실
  unknown: Set<Fact>; // 계획 쪽에서 참·거짓을 모르는 사실(실제 값은 facts에 있다)
}

export const fact = (...parts: string[]): Fact => parts.join(" ");
export const lit = (f: Fact, neg = false): Literal => ({ fact: f, neg });
export const show = (l: Literal) => (l.neg ? `not ${l.fact}` : l.fact);

export function clone(s: State): State {
  return { facts: new Set(s.facts), unknown: new Set(s.unknown) };
}

/** 사실이 참인가(know=true면 계획 쪽에서 본 값: 모르면 null). 파생 사실 delivered O = 사용자가 받았거나 사용자 손이 닿는 면 위에 있다. */
export function holds(s: State, f: Fact, know = false): boolean | null {
  const [pred, a] = f.split(" ");
  if (pred === "delivered") {
    if (s.facts.has(fact("has_user", a!))) return true;
    for (const x of s.facts) {
      const [p, o, sur] = x.split(" ");
      if (p === "on" && o === a && s.facts.has(fact("user_reach", sur!))) return know && s.unknown.has(x) ? null : true;
    }
    return false;
  }
  if (know && s.unknown.has(f)) return null;
  return s.facts.has(f);
}

export function litHolds(s: State, l: Literal, know = false): boolean | null {
  const v = holds(s, l.fact, know);
  return v === null ? null : l.neg ? !v : v;
}

export function apply(s: State, adds: Fact[], dels: Fact[]): void {
  for (const f of dels) { s.facts.delete(f); s.unknown.delete(f); }
  for (const f of adds) { s.facts.add(f); s.unknown.delete(f); }
}

/** 술어가 pred이고 i번째 인자가 v인 사실들. */
export function find(s: State, pred: string, i: number, v: string): string[][] {
  const out: string[][] = [];
  for (const f of s.facts) {
    const parts = f.split(" ");
    if (parts[0] === pred && parts[i] === v) out.push(parts);
  }
  return out;
}
