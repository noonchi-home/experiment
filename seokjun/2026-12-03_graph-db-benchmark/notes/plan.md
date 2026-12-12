# 그래프 DB 비교 실험 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 12달치 합성 생활 기록을 세 저장소(가 SQLite 기록 표 / 나 SQLite 점·선 표 / 다 Neo4j)에 넣는다. 같은 질문 8개를 던져 같은 답이 나오는지 확인하고, 속도·질문 길이·자원·AI 질문 짜기 정답률을 숫자로 낸다.

**Architecture:** 생활 흉내 코드가 기록 줄(JSONL)과 정답 기록을 만든다. 같은 줄을 세 저장소가 각자 모양으로 넣는다. 질문마다 저장소별 질문 글(SQL 또는 Cypher) 하나와, 행을 답으로 바꾸는 공통 함수를 둔다. 저장소와 무관한 정답 계산기(순수 TypeScript)가 기준 답을 낸다. 측정·AI 시험·보고서는 이 위에서 돈다.

**Tech Stack:** Node 22(`node:sqlite`), TypeScript(tsx로 실행), vitest, `neo4j-driver`(새로 설치), Neo4j 5.26 Community(Docker), `openai`(이미 있음, gpt-5.4-mini).

**Spec:** `docs/experiments/graphdb-bench-2026-12-03/design.md` (커밋하지 않는 파일, 이 작업 폴더에만 있음). 결정 기록: `docs/experiments/graphdb-bench-2026-12-03/decisions.md`.

## Global Constraints

- 작업 폴더 `noonchi-graphdb`(`noonchi-fsm` 저장소의 두 번째 작업 폴더), 가지 `feat/graphdb-bench`. push하지 않는다.
- 코드는 `scripts/graphdb-bench/`, 시험은 `tests/graphdb-bench-*.test.ts`에 둔다(제 판단: 설계 문서의 `bench/graphdb/`는 `tsconfig.json`의 include 밖이라 타입 검사가 안 돈다).
- 실행 결과는 `runs/graphdb/<YYYY-MM-DD_HHMM>-<이름>/`에 실행마다 새 폴더로 둔다. 커밋하지 않는다(`.git/info/exclude`에 `runs/graphdb/`).
- `design.md`는 커밋하지 않는다(이미 `.git/info/exclude`에 있음). 결정이나 찾은 오류가 생기면 `decisions.md`에 더하고 바로 커밋한다. 커밋하는 파일에 회사 이름, 실험의 속사정, 내 컴퓨터 경로를 넣지 않는다.
- 코드 주석과 문서는 한국어로 쓴다. 커밋 메시지는 저장소 관례대로 영어로 쓴다(`feat(graphdb-bench): …`).
- 시험에서 실제 AI를 부르지 않는다(`tests/setup/no-real-ai.ts`가 막는다). 열쇠는 `OPENAI_API_KEY` 환경변수로만 쓰고, 출력하지 않는다.
- 같은 시드는 같은 기록을 낸다. `Math.random`을 쓰지 않고 시드를 받는 난수 함수만 쓴다.
- 세 저장소에는 같은 원래 기록만 넣는다. 원래 기록에서 계산한 요약을 넣지 않는다. 나와 다는 같은 변환 함수(`toGraph`)의 결과를 넣는다.
- 활동 40개(상태 80개), 로봇이 도울 수 있는 활동 25개, 하루 1,000~3,000줄, 12달 = 365일, 자르는 기간 91·182·273·365일.
- 시간 예산: 낮 질문(A, B, H) 50밀리초, 밤 질문(C~G) 60,000밀리초.
- 측정: 질문마다 시작점 20개를 돌려 쓴다. 처음 20번은 버리고 200번 잰다. 저장소를 닫았다 다시 열고(Neo4j는 컨테이너 재시작) 3번 반복한다.
- AI 시험: 모델 `gpt-5.4-mini`, `reasoning_effort: "medium"`, `max_completion_tokens: 16384`(로봇 밤 AI 설정과 같음), 질문마다 10번, 저장소 3개 → 240번. **실제 호출 전에 단가·예상 비용을 사용자에게 보여 주고 「해」를 받는다.**
- 결과 보고서 맨 위에 「이상적 조건에서, 1인 가정」과 줄 수, 컴퓨터 사양, Neo4j 메모리 설정을 적는다.
- 검사 명령: `npx vitest run tests/graphdb-bench-` / `npx tsc --noEmit`. Neo4j가 필요한 시험은 `GRAPHDB_BENCH_NEO4J=bolt://127.0.0.1:7687`가 있을 때만 돈다.

## Review Focus

1. **잘린 기간 끝에서 열린 구간:** 3달로 자르면 활동, 놓임, 칸 관계가 끝 줄 없이 열린 채로 남는다. 세 저장소와 정답 계산기 모두 「아직 안 끝남」(끝 = null)으로 다뤄야 한다. → Task 4의 `open interval at cut` 시험, Task 5~7의 같은 답 시험에 열린 구간을 넣는다.
2. **한 번도 놓인 적 없는 물건, 없는 이름:** A·B는 `null`, H는 `[]`로 세 저장소가 똑같이 답해야 한다. → Task 4 `unknown object` 시험.
3. **같은 값끼리의 순서:** H의 상위 3개, E·F 목록에서 값이 같으면 정해진 순서(물건 이름, 시각, 화살표 key 오름차순)를 따라야 같은 답이 된다. → Task 4 `tie order` 시험.
4. **자정을 넘는 활동:** 잠들기(23:30~07:00)처럼 날을 넘는 활동이 있다. 「지난 30일」은 날짜 글이 아니라 밀리초로 자른다. → Task 4 `crosses midnight` 시험.
5. **Neo4j 정수:** 시각(밀리초)은 2^31보다 크다. `neo4j-driver`의 Integer를 그대로 두면 답 비교가 깨진다. 넣을 때와 읽을 때 모두 `number`로 바꾼다. → Task 7 `large ms round-trip` 시험.

---

### Task 1: 준비와 기록 모양, 고정 목록

**Files:**
- Create: `scripts/graphdb-bench/records.ts`, `scripts/graphdb-bench/catalog.ts`, `scripts/graphdb-bench/rng.ts`
- Modify: `package.json`, `package-lock.json` (`neo4j-driver` 추가)
- Test: `tests/graphdb-bench-catalog.test.ts`

**Interfaces:**
- Produces (`records.ts`):
```ts
export type Ms = number;
export type Line =
  | { id: number; t: Ms; kind: "scene"; edge: "start" | "end"; subject: string; relation: string; target: string }
  | { id: number; t: Ms; kind: "activity"; edge: "start" | "end"; activity: string }
  | { id: number; t: Ms; kind: "signal"; name: string; object?: string }
  | { id: number; t: Ms; kind: "container"; edge: "start" | "end"; inner: string; outer: string }
  | { id: number; t: Ms; kind: "robot"; action: string; arrow: string; object?: string }
  | { id: number; t: Ms; kind: "fire"; signal: string; arrow: string; version: number; cause: number }
  | { id: number; t: Ms; kind: "night"; version: number; day: string; arrows: Arrow[]; dropped: Dropped[] };
export interface Arrow { key: string; from: string; signal: string; to: string; action?: string; timerSec?: number; evidence: number[] }
export interface Dropped { key: string; evidence: number[] }
export function arrowKey(a: { from: string; signal: string; to: string; action?: string }): string; // `${from}|${signal}|${to}|${action ?? ""}`
export const PLACED = "placed_at"; // 물건이 칸에 놓임: scene 줄의 relation
export const ROOM_PREFIX = "room:"; // container 줄의 outer가 방이면 이 앞말
export const DAY_MS = 86_400_000; export const WINDOW_MS = 30 * DAY_MS;
```
- Produces (`catalog.ts`):
```ts
export interface ActivityDef { name: string; startSignal: string; stopSignal: string; help?: { action: string; finishSignal: string; timerSec: number } }
export interface Catalog { activities: ActivityDef[]; actions: string[]; finishing: { signal: string; activity: string; action: string }[]; rooms: string[]; containers: { id: string; kind: string }[]; objects: { id: string; kind: string }[] }
export const CATALOG: Catalog;
```
- Produces (`rng.ts`): `export function rng(seed: number): { next(): number; int(lo: number, hi: number): number; pick<T>(xs: readonly T[]): T; chance(p: number): boolean }`

- [ ] **Step 1:** 이 작업 폴더에서 `npm ci`, 이어서 `npm install neo4j-driver`. `.git/info/exclude`(공통 git 폴더의 것, `git rev-parse --git-common-dir`로 찾음)에 `runs/graphdb/` 한 줄을 더한다.
- [ ] **Step 2: 실패하는 시험 쓰기** `tests/graphdb-bench-catalog.test.ts`
```ts
it("has 40 activities, 25 with help", () => { expect(CATALOG.activities).toHaveLength(40); expect(CATALOG.activities.filter(a => a.help)).toHaveLength(25); });
it("starts from the robot's 10 activities", () => { for (const n of ["drinking","eating","cooking","washing_dishes","watching_tv","using_phone","using_laptop","reading","grooming","resting"]) expect(CATALOG.activities.map(a => a.name)).toContain(n); });
it("signal names are unique across activities", () => { const s = CATALOG.activities.flatMap(a => [a.startSignal, a.stopSignal, ...(a.help ? [a.help.finishSignal] : [])]); expect(new Set(s).size).toBe(s.length); });
it("finishing map covers every help activity", () => { expect(CATALOG.finishing).toHaveLength(25); });
it("rng is deterministic", () => { const a = rng(7), b = rng(7); expect([a.next(), a.next()]).toEqual([b.next(), b.next()]); });
it("arrowKey joins four parts", () => { expect(arrowKey({ from: "x ongoing", signal: "Timeout", to: "x done", action: "clear cup" })).toBe("x ongoing|Timeout|x done|clear cup"); });
```
- [ ] **Step 3:** `npx vitest run tests/graphdb-bench-catalog.test.ts` → FAIL (모듈 없음)
- [ ] **Step 4:** 세 파일 구현. 활동 이름은 `src/brain/keyword/lists.ts`의 영어 낱말 모양을 따르고, 상태는 `<활동> ongoing` / `<활동> done`이다. 마시기는 물·커피·맥주·차로 나누고, 마무리 신호는 물건 종류까지 이름에 넣는다(예: `put glass in sink`, `put mug in sink`, `threw beer can away`). 칸은 1~6겹을 만들 수 있게 상자·서랍·거실장 등을 넉넉히 두고, 방 5개(living_room, kitchen, bedroom, bathroom, small_room)를 둔다. `rng`는 mulberry32.
- [ ] **Step 5:** 같은 명령 → PASS, `npx tsc --noEmit` 오류 0
- [ ] **Step 6:** `decisions.md`에 두 가지를 더한다.
  - 원래 기록에 `signal` 줄(낮 AI가 고른 신호)을 더했다. E·D 질문이 사람의 마무리 신호와 자리 떠남을 저장소에서 찾으려면 필요하다.
  - 코드 위치를 `scripts/graphdb-bench/`로 했다.

  `design.md` 3절 원래 기록 목록에도 signal 줄을 더한다.
- [ ] **Step 7: 커밋** `feat(graphdb-bench): add record shapes, 40-activity catalog and seeded rng`

### Task 2: 하루 흉내 (겹치는 활동, 켜진 활동 목록, 로봇 행동)

**Files:**
- Create: `scripts/graphdb-bench/life/day.ts`
- Test: `tests/graphdb-bench-day.test.ts`

**Interfaces:**
- Consumes: Task 1 전부
- Produces:
```ts
export type DayKind = "workday" | "remote" | "weekend" | "away" | "sick" | "late";
export interface Habits { /* 활동별 하루 횟수 기대값, 자리 비움 시간 분포(초), 이어지는 활동 짝과 확률 */ }
export interface World { placed: Map<string, string>; inside: Map<string, string>; nextLineId: number; version: number; robotFsm: Arrow[] }
export interface TruthRun { activity: string; start: Ms; end: Ms | null; how: "finished" | "left" | "switched" | null }
export interface DayOut { lines: Line[]; truth: { runs: TruthRun[] } }
export function simulateDay(dayStart: Ms, kind: DayKind, habits: Habits, world: World, r: ReturnType<typeof rng>): DayOut;
```

- [ ] **Step 1: 실패하는 시험 쓰기**
```ts
it("emits 1,000–3,000 lines on a normal day", ...)            // workday·remote·weekend 각각 seed 1~5
it("is deterministic for the same seed", ...)
it("an activity is never active twice at once", ...)          // activity start 줄 뒤 같은 활동의 end 전에 start가 또 없다
it("stopping always passes through done", ...)               // TruthRun.how가 "switched"이면 그 시각에 end 줄이 있다
it("ongoing→ongoing keeps the first activity on", ...)      // TV start → beer start → TV end가 beer end보다 먼저 올 수 있고, 그사이 둘 다 열려 있다
it("left-behind help activity gets a robot action after its timer", ...) // how "left" + help 있음 + 로봇 판본에 그 화살표 있음 → 로봇 줄(action, arrow, object)이 timerSec 뒤에 있다
it("robot does nothing while the person sits", ...)          // sat down 뒤 left seat 전에는 그 활동의 Timeout 로봇 줄이 없다
it("fire lines point at an existing arrow and a cause line", ...)
```
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-day.test.ts` → FAIL
- [ ] **Step 3:** `simulateDay` 구현. 설계 문서 6.3절의 규칙을 그대로 따른다.
  - 「하는 중 → 다른 하는 중」은 같이 하는 것이다. 멈출 때는 끝 줄을 낸다. 같은 활동은 하나만 켜진다.
  - 「하는 중」은 마무리 전까지 이어진다.
  - 자리 떠남·앉음·사람 나타남은 `signal` 줄로 낸다. 켜진 활동들이 각자 기다리는 시간을 잰다.
  - 로봇은 `world.robotFsm`(그날 판본의 화살표)대로만 움직이고, 탄 화살표를 `fire`·`robot` 줄로 남긴다.
  - 장면그래프 줄은 사람의 자리·자세(`{person}{sitting_on}{sofa}`), 들기(`holding`), 물건의 놓임(`placed_at`), 상태(`empty` 등)를 start/end로 낸다. `[ongoing]` 줄은 만들지 않는다.
  - 줄 수는 움직이는 동안 1분에 17~47줄이 되게 맞추고, 가만히 있거나 비어 있으면 거의 0이다.
- [ ] **Step 4:** 같은 명령 → PASS
- [ ] **Step 5: 커밋** `feat(graphdb-bench): simulate one day with overlapping activities and robot actions`

### Task 3: 12달 흉내, 밤 판본, 파일로 내보내기

**Files:**
- Create: `scripts/graphdb-bench/life/year.ts`, `scripts/graphdb-bench/life/nights.ts`, `scripts/graphdb-bench/generate.ts`
- Test: `tests/graphdb-bench-year.test.ts`

**Interfaces:**
- Consumes: `simulateDay`, `World`, `TruthRun`
- Produces:
```ts
// nights.ts
export const NIGHT_RULE = { windowDays: 14, minCount: 3 } as const; // 지난 14일에 3번 이상인 이동만 화살표로 둔다(제 판단, decisions.md에 적음)
export function buildNight(version: number, day: string, recent: Line[], prev: Arrow[]): Extract<Line, { kind: "night" }>;
// year.ts
export interface YearOut { lines: Line[]; truth: { runs: TruthRun[] } }
export const DEFAULT_START: Ms; // 2026-01-01 00:00 서울 시각
export function simulateYear(seed: number, days: number, start?: Ms): YearOut; // start 기본값 DEFAULT_START
// generate.ts (CLI) — npx tsx scripts/graphdb-bench/generate.ts --seed 1 --days 365 --out runs/graphdb/<폴더>
//   쓰는 파일: lines.jsonl(한 줄에 Line 하나, id 오름차순), truth.json, catalog.json, meta.json({seed, days, start, lineCount})
```

- [ ] **Step 1: 실패하는 시험 쓰기** (`simulateYear(1, 365, Date.UTC(2026,0,1) - 9*3600_000)` 결과를 한 번 만들어 공유)
```ts
it("averages 1,000–3,000 lines per day", ...)
it("night version increases by one each day and keeps a dropped list", ...)
it("habit drift drops and adds arrows across versions", ...)   // 4달째 TV 감소, 6달째 커피 중단, 8달째 운동 시작이 판본 화살표에 보인다
it("has ≥30 objects at each nesting depth 1..6", ...)          // 어느 시각의 칸 사슬 길이별 물건 수
it("has ≥30 missed helps for each drop distance 2..6", ...)     // G 시작점 후보: 놓친 도움 시각의 판본 - 그 화살표를 뺀 판본
it("moves the sofa in month 7 and has paired objects", ...)     // 소파 칸의 방 container 줄이 바뀜, 리모컨·안경이 같은 칸에 자주 있음
it("has away, sick and robot-charging days", ...)
```
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-year.test.ts` → FAIL
- [ ] **Step 3:** 구현. 설계 6.4절 표의 다양함을 다 넣는다.
  - 요일과 일과, 계절과 날씨, 몇 달에 걸친 습관 변화(4·6·8달째)
  - 드문 날: 여행 사흘, 아픈 날, 늦잠, 야근
  - 로봇 충전으로 못 도운 날
  - 물건 세계: 컵을 새로 사거나 깨뜨림, 1~6겹 칸, 짝 물건, 7달째 소파 이동
  - 밤마다 `buildNight`로 판본을 만든다. 화살표 근거(`evidence`)는 그 이동이 일어난 줄 id들이다. 빠진 화살표는 `dropped`에 key와 남은 근거 줄 id를 넣는다.
  - `generate.ts`는 위 파일들을 쓴다.
- [ ] **Step 4:** 같은 명령 → PASS. 이어서 `npx tsx scripts/graphdb-bench/generate.ts --seed 1 --days 365 --out runs/graphdb/<지금>-gen-check`를 돌리고 `meta.json`의 `lineCount`가 365,000~1,095,000 사이인지 본다.
- [ ] **Step 5:** 밤 판본 규칙 값(14일, 3번)과 실제 줄 수를 `decisions.md`에 더한다.
- [ ] **Step 6: 커밋** `feat(graphdb-bench): simulate a year with habit drift and nightly map versions`

### Task 4: 질문 정의, 행→답 변환, 정답 계산기

**Files:**
- Create: `scripts/graphdb-bench/questions.ts`, `scripts/graphdb-bench/oracle.ts`
- Test: `tests/graphdb-bench-oracle.test.ts`

**Interfaces:**
- Consumes: `Line`, `Catalog`, `WINDOW_MS`, `PLACED`, `ROOM_PREFIX`
- Produces (`questions.ts`):
```ts
export type QName = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";
export interface Params {
  A: { object: string; t: Ms }; B: { object: string; t: Ms };
  C: { from: string; to: string; withinSec: number; t: Ms }; D: { activity: string; t: Ms };
  E: { t: Ms }; F: { t: Ms }; G: { activity: string; action: string; t: Ms };
  H: { object: string; t: Ms; unseenMin: number };
}
export interface Answers {
  A: { container: string } | null;
  B: { chain: string[]; room: string | null } | null;          // chain: 안쪽 칸 → 바깥 칸(방 제외), room: 앞말 없는 방 이름
  C: number;
  D: { n: number; meanSec: number | null; medianSec: number | null };
  E: { t: Ms; activity: string; action: string; object: string | null }[];   // t, activity 오름차순
  F: { version: number; arrow: string; fires: number; falseFires: number }[]; // version, arrow 오름차순
  G: { dropVersion: number; hops: number; evidence: number[] } | null;        // evidence 오름차순
  H: { object: string; overlapSec: number; container: string | null }[];      // overlapSec 내림차순, object 오름차순, 최대 3개
}
export type Row = Record<string, unknown>;
export const COLUMNS: { [Q in QName]: string[] };       // 질문 글이 내야 하는 열 이름(아래 표)
export const toAnswer: { [Q in QName]: (rows: Row[]) => Answers[Q] };
export function sameAnswer<Q extends QName>(q: Q, a: Answers[Q], b: Answers[Q]): boolean; // 초 값은 1e-6 차이까지 같음
export const DAY_QUESTIONS: readonly QName[] = ["A", "B", "H"];
```
  질문 글이 내야 하는 열(모든 저장소 공통):

  | 질문 | 열 | 행 |
  |---|---|---|
  | A | container | 0행 또는 1행 |
  | B | depth, container, room | 칸마다 한 행(depth 1 = 가장 안쪽). room은 마지막 행에만, 없으면 null |
  | C | n | 1행 |
  | D | n, mean_sec, median_sec | 1행 |
  | E | t, activity, action, object | 놓친 도움마다 |
  | F | version, arrow, fires, false_fires | 판본·화살표마다 |
  | G | drop_version, hops, evidence | 근거 줄마다 한 행(같은 drop_version, hops), 없으면 0행 |
  | H | object, overlap_sec, container | 최대 3행 |

  질문의 정확한 뜻은 설계 문서 4절(E·F·G 정의 포함)을 따른다. 이 계획이 정하는 세부:
  - **구간:** 놓임·칸 관계·활동 구간은 [시작, 끝)이다. 끝 줄이 없으면 열린 구간이다.
  - **A:** `p.t` 이하에서 그 물건의 마지막 `placed_at` start 줄의 칸이다.
  - **B:** A의 칸에서 시작해, `p.t`에 열려 있는 container 구간을 따라 바깥으로 간다.
  - **C:** `[t-30일, t]`의 `from` 끝 줄 중, 그 뒤 `withinSec` 안에 `to` 시작 줄이 있는 끝 줄의 수다.
  - **D:** 활동 구간 안의 `left seat` 신호에서 그 뒤 첫 `sat down`·`person appeared`까지의 초다. 구간 끝 전에 없으면 뺀다. 가운데 값은 개수가 짝수면 가운데 두 값의 평균이다.
  - **F:** `[t-30일, t]` 판본의 화살표 중 from ≠ to인 것만 센다.
  - **G:** `p.t`의 날 판본에서, key = `${activity} ongoing|Timeout|${activity} done|${action}`가 그 판본에 있으면 null이다. 없으면 그 key가 `dropped`에 있는 가장 최근 판본을 찾는다. hops = 오늘 판본 - 그 판본이다.
  - **H:** 마지막으로 보인 때는 subject나 target이 그 물건인 scene 줄의 최대 t다. 겹친 시간은 `[t-30일, t]`로 잘라 같은 칸 놓임 구간이 겹친 초의 합이다. container는 그 물건의 A 답이다.
- Produces (`oracle.ts`): `export function oracle(lines: Line[], catalog: Catalog): { ask<Q extends QName>(q: Q, p: Params[Q]): Answers[Q] }` — 순수 TypeScript, 저장소를 쓰지 않는다.

- [ ] **Step 1: 실패하는 시험 쓰기.** 손으로 만든 작은 줄 묶음(fixture)으로 질문마다 기대 답을 적는다. Review Focus 시험 4개도 포함한다.
```ts
it("A: last placed container", ...)            it("B: walks 3 levels to the room", ...)
it("C: counts end→start within N sec", ...)    it("D: mean and even-count median", ...)
it("E: finishing signal without robot action is a miss", ...)
it("F: false fire when next change ≠ arrow.to", ...)
it("G: hops back to the dropping version; null when arrow still present", ...)
it("H: top 3 by overlap, ties by name", ...)
it("open interval at cut", ...)   it("unknown object", ...)   it("tie order", ...)   it("crosses midnight", ...)
it("toAnswer turns COLUMNS rows into Answers", ...)
it("oracle E agrees with truth runs on seed 1, 60 days", ...) // how "left" + 로봇 행동 없음 + 사람이 나중에 마무리 신호 = E 목록과 같다
```
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-oracle.test.ts` → FAIL
- [ ] **Step 3:** 두 파일 구현
- [ ] **Step 4:** 같은 명령 → PASS
- [ ] **Step 5:** 이 계획이 정한 세부(A는 칸만 답한다, D 가운데 값, F는 from ≠ to만 센다, G의 key 모양)를 `decisions.md`에 더하고, `design.md` 4절의 A 설명을 「칸」으로 고친다.
- [ ] **Step 6: 커밋** `feat(graphdb-bench): define the eight questions and a store-free oracle`

### Task 5: 가 — 지금 그대로 (SQLite 기록 표)

**Files:**
- Create: `scripts/graphdb-bench/stores/store.ts`, `scripts/graphdb-bench/stores/events.ts`, `scripts/graphdb-bench/stores/events-queries.ts`, `scripts/graphdb-bench/stores/sqlite-worker.ts`
- Test: `tests/graphdb-bench-events.test.ts`, `tests/graphdb-bench-helpers.ts`(같은 답 시험 공통 함수)

**Interfaces:**
- Produces (`store.ts`):
```ts
export type StoreName = "events" | "graph-sqlite" | "neo4j";
export interface Store {
  readonly name: StoreName;
  load(lines: Line[], catalog: Catalog): Promise<{ ms: number }>;   // 비운 뒤 넣는다
  queryText(q: QName): string;                                    // 사람이 쓴 질문 글(코드 길이를 재는 대상)
  runRaw(text: string, params: Record<string, unknown>, timeoutMs: number): Promise<{ rows: Row[]; innerMs?: number }>;
  reopen(): Promise<void>; close(): Promise<void>;
  size(): Promise<{ diskBytes: number }>;
}
export async function ask<Q extends QName>(s: Store, q: Q, p: Params[Q]): Promise<{ answer: Answers[Q]; innerMs?: number }>; // runRaw(queryText(q)) → toAnswer[q]
export function paramsOf(p: object): Record<string, unknown>; // 매개변수 이름은 질문 글에서 $object, $t, $from, $to, $withinSec, $activity, $action, $unseenMin, $windowMs
```
- Produces (`events.ts`): `export function eventsStore(file: string): Store`
  - 표: 로봇 `src/brain/history/db.ts`의 `events`와 같은 칸이다. `(id INTEGER PRIMARY KEY, at_ms, day, kind, subject, text, data)`.
  - `kind`는 Line.kind다. `subject`는 scene 줄은 subject, activity 줄은 activity, signal 줄은 name, container 줄은 inner, robot 줄은 action, fire 줄은 arrow, night 줄은 version 글이다. `text`는 사람이 읽는 한 줄이고, `data`는 줄 전체 JSON이다. 고정 목록은 `kind='catalog'` 한 행으로 넣는다.
  - 색인: `(at_ms)`, `(day, kind)`, `(kind, subject, at_ms)`. 질문이 거르는 `json_extract` 값에는 식 색인을 붙인다(로봇이 이미 쓰는 방식).
- Produces (`sqlite-worker.ts`): `runRaw`이 `timeoutMs`를 넘기면 멈추게, SQLite 질문을 `worker_threads`에서 돌리고 시간이 지나면 worker를 끝낸다. 측정용 `ask`는 worker 없이 같은 스레드에서 돈다(로봇과 같은 방식). 이 둘을 `runRaw(text, params, timeoutMs)`의 `timeoutMs === Infinity` 여부로 가른다.
- Produces (`tests/graphdb-bench-helpers.ts`): `export async function expectSameAsOracle(store: Store, seed: number, days: number): Promise<void>` — `simulateYear(seed, days)`를 넣고, 질문마다 시작점 5개(Review Focus 경우 포함: 열린 구간, 없는 물건, 같은 값, 자정 넘김)에서 `sameAnswer(oracle, store)`.

- [ ] **Step 1: 실패하는 시험 쓰기** `it("events store answers all 8 questions like the oracle (seed 2, 45 days)", () => expectSameAsOracle(eventsStore(tmp), 2, 45))`, `it("runRaw stops a runaway query at timeoutMs", ...)`(`WITH RECURSIVE` 무한 반복 글, 500밀리초)
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-events.test.ts` → FAIL
- [ ] **Step 3:** 구현. 질문 글은 `json_extract`로 값을 꺼내는 SQL이다. B는 `WITH RECURSIVE`를 쓰고, D의 가운데 값은 창 함수(`ROW_NUMBER`, `COUNT OVER`)를 쓴다. 넣을 때 짝짓기는 하지 않는다. 구간은 질문할 때 start/end 줄을 짝지어 만든다.
- [ ] **Step 4:** 같은 명령 → PASS
- [ ] **Step 5: 커밋** `feat(graphdb-bench): store A — the robot's events table as is`

### Task 6: 그래프 모양 변환과 나 — SQLite 점·선 표

**Files:**
- Create: `scripts/graphdb-bench/graph-shape.ts`, `scripts/graphdb-bench/stores/graph-sqlite.ts`, `scripts/graphdb-bench/stores/graph-sqlite-queries.ts`
- Test: `tests/graphdb-bench-graph-sqlite.test.ts`

**Interfaces:**
- Produces (`graph-shape.ts`):
```ts
export interface GNode { id: string; type: NodeType; props: Record<string, string | number | null> }
export interface GEdge { src: string; dst: string; type: EdgeType; from: Ms | null; to: Ms | null; props: Record<string, string | number | null> }
export type NodeType = "Record" | "Person" | "Object" | "Container" | "Room" | "Run" | "Version" | "Arrow" | "Drop" | "Robot" | "Fire";
export type EdgeType = "NEXT" | "ABOUT" | "PLACED" | "INSIDE" | "IN_ROOM" | "RUN_START" | "RUN_END" | "NEXT_NIGHT" | "HAS" | "EVIDENCE" | "DROPPED" | "FIRED" | "CAUSE" | "TOOK" | "ACTS_ON";
export function toGraph(lines: Line[], catalog: Catalog): { nodes: GNode[]; edges: GEdge[] };
```
  설계 문서 3절 표와의 대응:
  - 기록 = `Record`(id `rec:<n>`, props t·kind·edge·name 등)
  - 활동 실행 = `Run`(props activity, start, end). activity 줄의 start/end를 짝지어 만든다.
  - 놓임 = `PLACED`(Object→Container, from/to). placed_at start/end를 짝지어 만든다.
  - 안에 있음 = `INSIDE`, 있는 방 = `IN_ROOM`(from/to)
  - 판본 = `Version`(props version, day). 판본의 화살표는 `Arrow`(id `arr:<version>:<key>`, props key)
  - 뺀 화살표 = `Drop`(id `drop:<version>:<key>`, props key). Version -`DROPPED`→ Drop -`EVIDENCE`→ Record
  - 로봇 행동 = `Robot`(-`TOOK`→ Arrow, -`ACTS_ON`→ Object), 트리거 울림 = `Fire`(-`FIRED`→ Arrow, -`CAUSE`→ Record)
  - signal 줄은 `Record`(kind signal) -`ABOUT`→ Object
- Produces: `export function graphSqliteStore(file: string): Store` — 표 `nodes(id TEXT PRIMARY KEY, type, props JSON)`, `edges(src, dst, type, from_ms, to_ms, props JSON)`, 색인 `(src, type)`, `(dst, type)`, `(type, from_ms)`, `nodes(type)`. `toGraph` 결과만 넣는다.

- [ ] **Step 1: 실패하는 시험 쓰기**
  - `toGraph` 단위 시험: 열린 놓임은 `to: null`이다. 같은 활동의 start/end가 Run 하나로 짝지어진다. NEXT 사슬 길이는 줄 수 - 1이다.
  - `it("graph-sqlite store answers like the oracle (seed 2, 45 days)", () => expectSameAsOracle(...))`
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-graph-sqlite.test.ts` → FAIL
- [ ] **Step 3:** 구현. 질문 글은 nodes/edges 두 표만 쓰는 SQL이다. B와 G는 `WITH RECURSIVE`로 INSIDE와 NEXT_NIGHT를 따라간다.
- [ ] **Step 4:** 같은 명령 → PASS
- [ ] **Step 5: 커밋** `feat(graphdb-bench): store B — graph shape in SQLite node/edge tables`

### Task 7: 다 — Neo4j

**Files:**
- Create: `scripts/graphdb-bench/stores/neo4j.ts`, `scripts/graphdb-bench/stores/neo4j-queries.ts`
- Test: `tests/graphdb-bench-neo4j.test.ts` (`describe.skipIf(!process.env.GRAPHDB_BENCH_NEO4J)`)

**Interfaces:**
- Consumes: `toGraph`, `Store`
- Produces: `export function neo4jStore(url: string, container: string): Store`
  - 넣기: 전부 지우고, 제약·색인(`Record.id`, `Object.id`, `Container.id`, `Version.version`, `Arrow.key`, `Run.activity`, `Record.t`)을 만든다. `UNWIND` 묶음 5,000개씩 넣는다. 노드 이름표 = NodeType, 관계 종류 = EdgeType, from/to는 관계 속성이다.
  - `runRaw`: `session.run(text, params, { timeout: timeoutMs })`. `innerMs`는 `summary.resultAvailableAfter + resultConsumedAfter`이고, Integer는 `toNumber()`로 바꾼다.
  - `reopen`: `docker restart <container>` 뒤 연결을 다시 열고 접속될 때까지 기다린다.
  - `size`: `docker exec <container> du -sb /data`

- [ ] **Step 1:** `MSYS_NO_PATHCONV=1 docker start noonchi-neo4j-bench`로 켜고, `CALL dbms.listConfig() YIELD name, value WHERE name STARTS WITH 'server.memory' RETURN name, value`의 결과를 `decisions.md`에 적는다(설정은 기본값 그대로 고정, 제 판단).
- [ ] **Step 2: 실패하는 시험 쓰기**
  - `it("large ms round-trip", ...)`: t = 1,780,000,000,000을 넣고 읽으면 같은 `number`다.
  - `it("neo4j store answers like the oracle (seed 2, 45 days)", ...)`
  - `it("runRaw stops a runaway query at timeoutMs", ...)`
- [ ] **Step 3:** `GRAPHDB_BENCH_NEO4J=bolt://127.0.0.1:7687 npx vitest run tests/graphdb-bench-neo4j.test.ts` → FAIL
- [ ] **Step 4:** 구현. 질문 글은 Cypher다. B는 `-[:INSIDE*0..]->`, G는 `-[:NEXT_NIGHT*]->` 같은 길이를 정하지 않는 건너기를 쓴다.
- [ ] **Step 5:** 같은 명령 → PASS
- [ ] **Step 6: 커밋** `feat(graphdb-bench): store C — Neo4j`

### Task 8: 시작점 고르기, 측정, 보고서

**Files:**
- Create: `scripts/graphdb-bench/params.ts`, `scripts/graphdb-bench/measure.ts`, `scripts/graphdb-bench/report.ts`, `scripts/graphdb-bench/run.ts`
- Test: `tests/graphdb-bench-measure.test.ts`

**Interfaces:**
- Consumes: 모든 Store, `oracle`, `simulateYear` 결과 파일
- Produces:
```ts
// params.ts — 같은 시드면 같은 시작점
export function pickParams<Q extends QName>(q: Q, lines: Line[], catalog: Catalog, seed: number, count: number, depth?: number): Params[Q][]; // depth: B는 칸 사슬 길이 1..6, G는 hops 2..6
// measure.ts
export interface Sample { store: StoreName; q: QName; months: 3 | 6 | 9 | 12; depth: number | null; trial: 1 | 2 | 3; ms: number; innerMs: number | null }
export async function timeQuestion<Q extends QName>(s: Store, q: Q, ps: Params[Q][], o: { warmup: 20; n: 200 }): Promise<{ ms: number[]; innerMs: number[] }>;
export function summarize(ms: number[]): { median: number; p95: number; min: number; max: number };
export const BUDGET_MS: Record<QName, number>; // A·B·H 50, 나머지 60_000
// report.ts
export function writeReport(dir: string): void; // dir의 samples.jsonl, same-answer.json, resources.json, code-length.json, ai.json(있으면), meta.json → report.md
// run.ts (CLI) — npx tsx scripts/graphdb-bench/run.ts --gen <생성 폴더> --out runs/graphdb/<폴더> [--stores events,graph-sqlite,neo4j] [--months 3,6,9,12]
```
  `run.ts`의 순서는 기간마다 이렇다.
  1. 그 기간으로 줄을 자른다.
  2. 저장소마다 넣는다(넣는 시간 기록).
  3. 같은 답 검사를 한다. 질문마다 시작점 20개, 오라클과 비교해 하나라도 다르면 그 기간은 측정하지 않고 `same-answer.json`에 다른 곳을 적는다.
  4. 시간을 잰다. 3번 반복하고, 반복 사이에 `reopen`한다.
  5. 디스크, 메모리(SQLite는 그 저장소만 넣은 별도 프로세스의 rss, Neo4j는 `docker stats --no-stream`), 질문 글 길이(빈 줄 뺀 줄 수, 글자 수)를 적는다.
  6. B와 G는 깊이별로 따로 잰다.

  보고서는 설계 문서 7.1절 표 모양으로 쓴다. 맨 위에는 조건 줄을 넣고, 이상적 조건 ①~⑧ 목록을 붙인다. 「3→12달 몇 배」는 12달 가운데 값 ÷ 3달 가운데 값이다. 「겹 2→6 몇 배」는 깊이 6 ÷ 깊이 2(B와 G)다. 「예산 안 비율」은 200번 중 예산 이하의 비율이다.

- [ ] **Step 1: 실패하는 시험 쓰기**
```ts
it("pickParams is deterministic and hits each depth", ...)
it("summarize: median and p95 of 1..100 are 50.5 and 95.05", ...)  // 선형 보간
it("timeQuestion drops warmup and returns n samples", ...)        // 가짜 Store
it("run.ts smoke: events+graph-sqlite, seed 3, 20 days, months=1 → report.md has the condition line", ...) // --months는 시험용으로 일 수도 받음
it("same-answer mismatch stops measuring that period", ...)       // 일부러 틀리는 가짜 Store
```
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-measure.test.ts` → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** 같은 명령 → PASS
- [ ] **Step 5: 커밋** `feat(graphdb-bench): pick params, measure, and write the one-page report`

### Task 9: AI 질문 짜기 시험

**Files:**
- Create: `scripts/graphdb-bench/ai/ai-test.ts`, `scripts/graphdb-bench/ai/schema-events.md`, `scripts/graphdb-bench/ai/schema-graph-sqlite.md`, `scripts/graphdb-bench/ai/schema-neo4j.md`, `scripts/graphdb-bench/ai/questions-ko.ts`
- Test: `tests/graphdb-bench-ai.test.ts`

**Interfaces:**
- Consumes: `Store.runRaw`, `toAnswer`, `sameAnswer`, `oracle`, `pickParams`, `COLUMNS`
- Produces:
```ts
export interface ChatClient { complete(messages: { role: "system" | "user"; content: string }[]): Promise<{ text: string; usage: { prompt: number; completion: number } }> }
export function openaiClient(): ChatClient; // openai SDK chat.completions, model "gpt-5.4-mini", reasoning_effort "medium", max_completion_tokens 16384, 열쇠는 OPENAI_API_KEY
export function buildPrompt<Q extends QName>(store: StoreName, q: Q, p: Params[Q]): { role: "system" | "user"; content: string }[]; // 구조 설명 + 질문 문장(값 포함) + COLUMNS[q] + 「질문 글 하나를 코드 블록 하나로만」
export function extractQuery(reply: string): string | null;  // 첫 코드 블록
export async function runAiTest(o: { stores: Store[]; client: ChatClient; tries: 10; seed: number; out: string }): Promise<void>; // ai.jsonl: store, q, try, ok, reason(no-query|error|timeout|wrong), usage
export function estimateCost(promptTokens: number, completionTokens: number, pricePerM: { input: number; output: number }): number;
```
  - 구조 설명 세 개는 같은 내용(무엇이 어디에 있는지)을 저장소마다 자기 말로 쓴다. 정답 힌트(질문별 풀이)는 넣지 않는다.
  - 질문 문장은 한국어이고, 설계 문서 4절 문장에 값을 넣은 것이다.
  - 같은 질문에서 시작점 하나를 10번 다 쓴다. 실행 제한 시간은 60초다.

- [ ] **Step 1: 실패하는 시험 쓰기** (가짜 `ChatClient`만 쓴다)
```ts
it("extractQuery takes the first fenced block", ...)
it("prompt has no per-question hints and lists COLUMNS", ...)
it("scores ok / wrong / error / timeout / no-query", ...)  // 가짜 답 다섯 가지, graph-sqlite 저장소(seed 2, 20일)
it("estimateCost multiplies tokens by price per million", ...)
```
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-ai.test.ts` → FAIL
- [ ] **Step 3:** 구현
- [ ] **Step 4:** 같은 명령 → PASS
- [ ] **Step 5: 커밋** `feat(graphdb-bench): AI query-writing test with an injectable client`

### Task 10: 실제 실행 (사용자 확인 두 번)

**Files:**
- Modify: `docs/experiments/graphdb-bench-2026-12-03/decisions.md`
- 결과: `runs/graphdb/<지금>-seed1/`(커밋 안 함)

- [ ] **Step 1:** 전체 검사. `npx vitest run tests/graphdb-bench-`(Neo4j 환경변수 켜고) → 모두 PASS, `npx tsc --noEmit` 오류 0
- [ ] **Step 2:** `generate.ts --seed 1 --days 365` → `run.ts --months 3,6,9,12`로 측정을 돌린다. **몇 시간 걸릴 수 있으니 시작 전에 예상 시간을 사용자에게 말하고 「해」를 받는다.**
- [ ] **Step 3:** `report.md`를 기본 앱으로 열어 보여 드린다. 같은 답 검사 결과와 이상한 숫자가 있으면 따로 적는다.
- [ ] **Step 4:** AI 시험 비용 확인
  - 실제 프롬프트 길이로 240번 예상 토큰을 잰다.
  - gpt-5.4-mini 단가를 OpenAI 모델 페이지에서 확인한다(요약표 말고).
  - `estimateCost`로 예상 비용을 낸다.
  - 사용자에게 단가와 예상 비용을 보여 드리고, 잔액 확인을 부탁해 「해」를 받는다.
- [ ] **Step 5:** `runAiTest` 실행 → `writeReport`로 보고서를 다시 쓴다.
- [ ] **Step 6:** 실행 조건(시드, 줄 수, 사양, 걸린 시간, 실제 비용)을 `decisions.md`에 더하고 커밋한다. `chore(graphdb-bench): log the first full run`
