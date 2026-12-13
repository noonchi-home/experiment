# Graph DB comparison: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** put 12 months of synthetic daily-life records into three stores (A SQLite events table / B SQLite node and edge tables / C Neo4j). Ask the same 8 questions, check that the answers are the same, and report speed, query length, resources and the accuracy of AI-written queries as numbers.

**Architecture:** the life simulator writes record lines (JSONL) and a truth record. Each store loads the same lines in its own shape. Each question has one query text per store (SQL or Cypher) and a shared function that turns rows into an answer. A store-free answer calculator (plain TypeScript) gives the reference answers. Measuring, the AI test and the report run on top of this.

**Tech Stack:** Node 22 (`node:sqlite`), TypeScript (run with tsx), vitest, `neo4j-driver` (newly installed), Neo4j 5.26 Community (Docker), `openai` (already present, gpt-5.4-mini).

**Spec:** `docs/experiments/graphdb-bench-2026-12-03/design.md` (not committed; only in that working folder). Decision log: `docs/experiments/graphdb-bench-2026-12-03/decisions.md` (copied here as `notes/decisions.md`).

## Global Constraints

- Working folder `noonchi-graphdb` (a second working folder of the `noonchi-fsm` repository), branch `feat/graphdb-bench`. No push.
- Code goes in `scripts/graphdb-bench/`, tests in `tests/graphdb-bench-*.test.ts` (proposed: the design's `bench/graphdb/` is outside the `include` of `tsconfig.json`, so type checking would not run).
- Run results go into a new folder per run, `runs/graphdb/<YYYY-MM-DD_HHMM>-<name>/`. Not committed (`runs/graphdb/` in `.git/info/exclude`).
- `design.md` is not committed (already in `.git/info/exclude`). Decisions and errors found are added to `decisions.md` and committed right away. Committed files contain no company names, inside details of the experiment or computer paths.
- Code comments and documents are written in Korean. Commit messages are in English, following the repository's convention (`feat(graphdb-bench): …`).
- Tests never call a real AI (`tests/setup/no-real-ai.ts` blocks it). The key is used only through the `OPENAI_API_KEY` environment variable and never printed.
- The same seed gives the same records. No `Math.random`; only a seeded random function.
- All three stores get only the same original records. No summaries computed from them. B and C load the output of the same conversion function (`toGraph`).
- 40 activities (80 states), 25 activities the robot can help with, 1,000–3,000 lines a day, 12 months = 365 days, cut periods of 91, 182, 273 and 365 days.
- Time budget: day questions (A, B, H) 50 ms, night questions (C–G) 60,000 ms.
- Measuring: each question cycles through 20 start points. The first 20 runs are discarded and 200 are timed. Repeated 3 times, closing and reopening the store each time (for Neo4j, restarting the container).
- AI test: model `gpt-5.4-mini`, `reasoning_effort: "medium"`, `max_completion_tokens: 16384` (the same as the robot's night AI), 10 times per question, 3 stores → 240 calls. **Before any real call, show the unit price and estimated cost and get approval.**
- The top of the report states "ideal conditions, one-person household", the line count, the computer specs and the Neo4j memory settings.
- Check commands: `npx vitest run tests/graphdb-bench-` / `npx tsc --noEmit`. Tests that need Neo4j run only when `GRAPHDB_BENCH_NEO4J=bolt://127.0.0.1:7687` is set.

## Review Focus

1. **Open intervals at the end of a cut period:** cut at 3 months, activities, placements and container relations stay open with no end line. All three stores and the answer calculator must treat them as "not ended yet" (end = null). → the `open interval at cut` test of Task 4, and open intervals in the same-answer tests of Tasks 5–7.
2. **Objects never placed, unknown names:** all three stores must answer `null` for A and B and `[]` for H. → Task 4 `unknown object` test.
3. **Order among equal values:** in H's top 3 and the E and F lists, equal values must follow a fixed order (object name, time, arrow key ascending) to give the same answer. → Task 4 `tie order` test.
4. **Activities crossing midnight:** some activities span days, such as sleeping (23:30–07:00). "The last 30 days" is cut in milliseconds, not by date text. → Task 4 `crosses midnight` test.
5. **Neo4j integers:** times (ms) are larger than 2^31. Leaving them as `neo4j-driver` Integers breaks answer comparison. They are converted to `number` both when loading and when reading. → Task 7 `large ms round-trip` test.

---

### Task 1: setup, record shapes and fixed catalog

**Files:**
- Create: `scripts/graphdb-bench/records.ts`, `scripts/graphdb-bench/catalog.ts`, `scripts/graphdb-bench/rng.ts`
- Modify: `package.json`, `package-lock.json` (add `neo4j-driver`)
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
export const PLACED = "placed_at"; // an object is placed in a container: the relation of a scene line
export const ROOM_PREFIX = "room:"; // prefix when the outer of a container line is a room
export const DAY_MS = 86_400_000; export const WINDOW_MS = 30 * DAY_MS;
```
- Produces (`catalog.ts`):
```ts
export interface ActivityDef { name: string; startSignal: string; stopSignal: string; help?: { action: string; finishSignal: string; timerSec: number } }
export interface Catalog { activities: ActivityDef[]; actions: string[]; finishing: { signal: string; activity: string; action: string }[]; rooms: string[]; containers: { id: string; kind: string }[]; objects: { id: string; kind: string }[] }
export const CATALOG: Catalog;
```
- Produces (`rng.ts`): `export function rng(seed: number): { next(): number; int(lo: number, hi: number): number; pick<T>(xs: readonly T[]): T; chance(p: number): boolean }`

- [ ] **Step 1:** in this working folder, `npm ci`, then `npm install neo4j-driver`. Add the line `runs/graphdb/` to `.git/info/exclude` (the one in the common git folder, found with `git rev-parse --git-common-dir`).
- [ ] **Step 2: write the failing tests** `tests/graphdb-bench-catalog.test.ts`
```ts
it("has 40 activities, 25 with help", () => { expect(CATALOG.activities).toHaveLength(40); expect(CATALOG.activities.filter(a => a.help)).toHaveLength(25); });
it("starts from the robot's 10 activities", () => { for (const n of ["drinking","eating","cooking","washing_dishes","watching_tv","using_phone","using_laptop","reading","grooming","resting"]) expect(CATALOG.activities.map(a => a.name)).toContain(n); });
it("signal names are unique across activities", () => { const s = CATALOG.activities.flatMap(a => [a.startSignal, a.stopSignal, ...(a.help ? [a.help.finishSignal] : [])]); expect(new Set(s).size).toBe(s.length); });
it("finishing map covers every help activity", () => { expect(CATALOG.finishing).toHaveLength(25); });
it("rng is deterministic", () => { const a = rng(7), b = rng(7); expect([a.next(), a.next()]).toEqual([b.next(), b.next()]); });
it("arrowKey joins four parts", () => { expect(arrowKey({ from: "x ongoing", signal: "Timeout", to: "x done", action: "clear cup" })).toBe("x ongoing|Timeout|x done|clear cup"); });
```
- [ ] **Step 3:** `npx vitest run tests/graphdb-bench-catalog.test.ts` → FAIL (no module)
- [ ] **Step 4:** implement the three files. Activity names follow the English word style of `src/brain/keyword/lists.ts`; states are `<activity> ongoing` / `<activity> done`. Drinking is split into water, coffee, beer and tea, and finishing signals include the object kind in the name (e.g. `put glass in sink`, `put mug in sink`, `threw beer can away`). Plenty of boxes, drawers, living-room cabinets etc. so containers can nest 1–6 deep, and 5 rooms (living_room, kitchen, bedroom, bathroom, small_room). `rng` is mulberry32.
- [ ] **Step 5:** same command → PASS, `npx tsc --noEmit` 0 errors
- [ ] **Step 6:** add two things to `decisions.md`.
  - `signal` lines (signals chosen by the day AI) were added to the original records. Questions E and D need them to find the person's finishing signals and leaving the seat in the store.
  - The code location is `scripts/graphdb-bench/`.

  Also add signal lines to the original-record list in section 3 of `design.md`.
- [ ] **Step 7: commit** `feat(graphdb-bench): add record shapes, 40-activity catalog and seeded rng`

### Task 2: simulate one day (overlapping activities, the list of active activities, robot actions)

**Files:**
- Create: `scripts/graphdb-bench/life/day.ts`
- Test: `tests/graphdb-bench-day.test.ts`

**Interfaces:**
- Consumes: all of Task 1
- Produces:
```ts
export type DayKind = "workday" | "remote" | "weekend" | "away" | "sick" | "late";
export interface Habits { /* expected daily count per activity, distribution of time away (s), pairs of following activities and their probabilities */ }
export interface World { placed: Map<string, string>; inside: Map<string, string>; nextLineId: number; version: number; robotFsm: Arrow[] }
export interface TruthRun { activity: string; start: Ms; end: Ms | null; how: "finished" | "left" | "switched" | null }
export interface DayOut { lines: Line[]; truth: { runs: TruthRun[] } }
export function simulateDay(dayStart: Ms, kind: DayKind, habits: Habits, world: World, r: ReturnType<typeof rng>): DayOut;
```

- [ ] **Step 1: write the failing tests**
```ts
it("emits 1,000–3,000 lines on a normal day", ...)            // workday, remote and weekend, seeds 1–5 each
it("is deterministic for the same seed", ...)
it("an activity is never active twice at once", ...)          // after an activity start line, no second start before that activity's end
it("stopping always passes through done", ...)               // if TruthRun.how is "switched", there is an end line at that time
it("ongoing→ongoing keeps the first activity on", ...)      // TV start → beer start → TV end may come before beer end, and both are open in between
it("left-behind help activity gets a robot action after its timer", ...) // how "left" + has help + the arrow is in the robot's version → a robot line (action, arrow, object) after timerSec
it("robot does nothing while the person sits", ...)          // after sat down and before left seat, no Timeout robot line for that activity
it("fire lines point at an existing arrow and a cause line", ...)
```
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-day.test.ts` → FAIL
- [ ] **Step 3:** implement `simulateDay`, following the rules of design section 6.3 exactly.
  - "ongoing → another ongoing" means doing both. Stopping emits an end line. Only one instance of an activity is on at a time.
  - "ongoing" lasts until finished.
  - Leaving the seat, sitting down and the person appearing are emitted as `signal` lines. Each active activity times its own wait.
  - The robot moves only according to `world.robotFsm` (the arrows of that day's version) and leaves the arrows it took as `fire` and `robot` lines.
  - Scene-graph lines emit the person's place and posture (`{person}{sitting_on}{sofa}`), holding (`holding`), object placement (`placed_at`) and states (`empty` etc.) as start/end. No `[ongoing]` lines.
  - Line counts are tuned to 17–47 lines a minute while moving, and almost 0 when still or empty.
- [ ] **Step 4:** same command → PASS
- [ ] **Step 5: commit** `feat(graphdb-bench): simulate one day with overlapping activities and robot actions`

### Task 3: simulate 12 months, nightly versions, export to files

**Files:**
- Create: `scripts/graphdb-bench/life/year.ts`, `scripts/graphdb-bench/life/nights.ts`, `scripts/graphdb-bench/generate.ts`
- Test: `tests/graphdb-bench-year.test.ts`

**Interfaces:**
- Consumes: `simulateDay`, `World`, `TruthRun`
- Produces:
```ts
// nights.ts
export const NIGHT_RULE = { windowDays: 14, minCount: 3 } as const; // only moves seen 3+ times in the last 14 days become arrows (proposed, in decisions.md)
export function buildNight(version: number, day: string, recent: Line[], prev: Arrow[]): Extract<Line, { kind: "night" }>;
// year.ts
export interface YearOut { lines: Line[]; truth: { runs: TruthRun[] } }
export const DEFAULT_START: Ms; // 2026-01-01 00:00 Seoul time
export function simulateYear(seed: number, days: number, start?: Ms): YearOut; // start defaults to DEFAULT_START
// generate.ts (CLI) — npx tsx scripts/graphdb-bench/generate.ts --seed 1 --days 365 --out runs/graphdb/<folder>
//   writes: lines.jsonl (one Line per line, id ascending), truth.json, catalog.json, meta.json ({seed, days, start, lineCount})
```

- [ ] **Step 1: write the failing tests** (build the result of `simulateYear(1, 365, Date.UTC(2026,0,1) - 9*3600_000)` once and share it)
```ts
it("averages 1,000–3,000 lines per day", ...)
it("night version increases by one each day and keeps a dropped list", ...)
it("habit drift drops and adds arrows across versions", ...)   // less TV in month 4, no coffee in month 6, exercise from month 8 show in the version arrows
it("has ≥30 objects at each nesting depth 1..6", ...)          // objects per container-chain length at some time
it("has ≥30 missed helps for each drop distance 2..6", ...)     // G start-point candidates: version at the missed help − version that dropped that arrow
it("moves the sofa in month 7 and has paired objects", ...)     // the room container line of the sofa changes; remote and glasses are often in the same container
it("has away, sick and robot-charging days", ...)
```
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-year.test.ts` → FAIL
- [ ] **Step 3:** implement, including all the variety in the table of design section 6.4.
  - weekdays and routines, seasons and weather, habit changes over months (months 4, 6, 8)
  - rare days: a three-day trip, sick days, sleeping in, working late
  - days the robot could not help because it was charging
  - the object world: buying or breaking cups, containers 1–6 deep, paired objects, moving the sofa in month 7
  - Every night `buildNight` makes a version. An arrow's evidence (`evidence`) is the ids of the lines where that move happened. Dropped arrows go into `dropped` with their key and the remaining evidence line ids.
  - `generate.ts` writes the files above.
- [ ] **Step 4:** same command → PASS. Then run `npx tsx scripts/graphdb-bench/generate.ts --seed 1 --days 365 --out runs/graphdb/<now>-gen-check` and check that `lineCount` in `meta.json` is between 365,000 and 1,095,000.
- [ ] **Step 5:** add the night version rule values (14 days, 3 times) and the real line count to `decisions.md`.
- [ ] **Step 6: commit** `feat(graphdb-bench): simulate a year with habit drift and nightly map versions`

### Task 4: question definitions, rows→answer conversion, answer calculator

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
  B: { chain: string[]; room: string | null } | null;          // chain: inner container → outer container (rooms excluded), room: room name without prefix
  C: number;
  D: { n: number; meanSec: number | null; medianSec: number | null };
  E: { t: Ms; activity: string; action: string; object: string | null }[];   // t, activity ascending
  F: { version: number; arrow: string; fires: number; falseFires: number }[]; // version, arrow ascending
  G: { dropVersion: number; hops: number; evidence: number[] } | null;        // evidence ascending
  H: { object: string; overlapSec: number; container: string | null }[];      // overlapSec descending, object ascending, at most 3
}
export type Row = Record<string, unknown>;
export const COLUMNS: { [Q in QName]: string[] };       // column names a query must return (table below)
export const toAnswer: { [Q in QName]: (rows: Row[]) => Answers[Q] };
export function sameAnswer<Q extends QName>(q: Q, a: Answers[Q], b: Answers[Q]): boolean; // second values equal within 1e-6
export const DAY_QUESTIONS: readonly QName[] = ["A", "B", "H"];
```
  Columns a query must return (same for every store):

  | Question | Columns | Rows |
  |---|---|---|
  | A | container | 0 or 1 row |
  | B | depth, container, room | one row per container (depth 1 = innermost). room only on the last row, null if none |
  | C | n | 1 row |
  | D | n, mean_sec, median_sec | 1 row |
  | E | t, activity, action, object | one per missed help |
  | F | version, arrow, fires, false_fires | one per version and arrow |
  | G | drop_version, hops, evidence | one row per evidence line (same drop_version, hops), 0 rows if none |
  | H | object, overlap_sec, container | at most 3 rows |

  The exact meaning of each question follows design section 4 (including the definitions of E, F and G). Details set by this plan:
  - **Intervals:** placement, container-relation and activity intervals are [start, end). With no end line the interval is open.
  - **A:** the container of the object's last `placed_at` start line at or before `p.t`.
  - **B:** start from A's container and go outwards along the container intervals open at `p.t`.
  - **C:** the number of `from` end lines in `[t−30 days, t]` followed by a `to` start line within `withinSec`.
  - **D:** the seconds from a `left seat` signal inside an activity interval to the next `sat down` or `person appeared`. Excluded if none before the interval ends. With an even count, the median is the mean of the two middle values.
  - **F:** count only arrows with from ≠ to among the versions in `[t−30 days, t]`.
  - **G:** in the version of `p.t`'s day, null if key = `${activity} ongoing|Timeout|${activity} done|${action}` is in that version. Otherwise find the most recent version whose `dropped` has that key. hops = today's version − that version.
  - **H:** the last time seen is the largest t of scene lines whose subject or target is that object. Overlap time is the sum of seconds where placement intervals in the same container overlap, cut to `[t−30 days, t]`. container is that object's A answer.
- Produces (`oracle.ts`): `export function oracle(lines: Line[], catalog: Catalog): { ask<Q extends QName>(q: Q, p: Params[Q]): Answers[Q] }` — plain TypeScript, uses no store.

- [ ] **Step 1: write the failing tests.** Write the expected answer per question on small hand-made sets of lines (fixtures). Include the 4 Review Focus tests.
```ts
it("A: last placed container", ...)            it("B: walks 3 levels to the room", ...)
it("C: counts end→start within N sec", ...)    it("D: mean and even-count median", ...)
it("E: finishing signal without robot action is a miss", ...)
it("F: false fire when next change ≠ arrow.to", ...)
it("G: hops back to the dropping version; null when arrow still present", ...)
it("H: top 3 by overlap, ties by name", ...)
it("open interval at cut", ...)   it("unknown object", ...)   it("tie order", ...)   it("crosses midnight", ...)
it("toAnswer turns COLUMNS rows into Answers", ...)
it("oracle E agrees with truth runs on seed 1, 60 days", ...) // how "left" + no robot action + the person later gives the finishing signal = the same as the E list
```
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-oracle.test.ts` → FAIL
- [ ] **Step 3:** implement the two files
- [ ] **Step 4:** same command → PASS
- [ ] **Step 5:** add the details set by this plan (A answers only the container, D's median, F counts only from ≠ to, the shape of G's key) to `decisions.md`, and change A's description in section 4 of `design.md` to "container".
- [ ] **Step 6: commit** `feat(graphdb-bench): define the eight questions and a store-free oracle`

### Task 5: A — as it is now (SQLite events table)

**Files:**
- Create: `scripts/graphdb-bench/stores/store.ts`, `scripts/graphdb-bench/stores/events.ts`, `scripts/graphdb-bench/stores/events-queries.ts`, `scripts/graphdb-bench/stores/sqlite-worker.ts`
- Test: `tests/graphdb-bench-events.test.ts`, `tests/graphdb-bench-helpers.ts` (shared function for same-answer tests)

**Interfaces:**
- Produces (`store.ts`):
```ts
export type StoreName = "events" | "graph-sqlite" | "neo4j";
export interface Store {
  readonly name: StoreName;
  load(lines: Line[], catalog: Catalog): Promise<{ ms: number }>;   // empties, then loads
  queryText(q: QName): string;                                    // the human-written query (what code length measures)
  runRaw(text: string, params: Record<string, unknown>, timeoutMs: number): Promise<{ rows: Row[]; innerMs?: number }>;
  reopen(): Promise<void>; close(): Promise<void>;
  size(): Promise<{ diskBytes: number }>;
}
export async function ask<Q extends QName>(s: Store, q: Q, p: Params[Q]): Promise<{ answer: Answers[Q]; innerMs?: number }>; // runRaw(queryText(q)) → toAnswer[q]
export function paramsOf(p: object): Record<string, unknown>; // parameter names in queries: $object, $t, $from, $to, $withinSec, $activity, $action, $unseenMin, $windowMs
```
- Produces (`events.ts`): `export function eventsStore(file: string): Store`
  - Table: the same columns as `events` in the robot's `src/brain/history/db.ts`. `(id INTEGER PRIMARY KEY, at_ms, day, kind, subject, text, data)`.
  - `kind` is Line.kind. `subject` is the subject for scene lines, activity for activity lines, name for signal lines, inner for container lines, action for robot lines, arrow for fire lines, and the version text for night lines. `text` is a human-readable line and `data` the whole line as JSON. The fixed catalog goes in as one row with `kind='catalog'`.
  - Indexes: `(at_ms)`, `(day, kind)`, `(kind, subject, at_ms)`. Expression indexes on the `json_extract` values the questions filter on (as the robot already does).
- Produces (`sqlite-worker.ts`): so that `runRaw` stops past `timeoutMs`, SQLite queries run in `worker_threads` and the worker is ended when time runs out. The measuring `ask` runs on the same thread without a worker (as the robot does). The two are told apart by whether `timeoutMs === Infinity` in `runRaw(text, params, timeoutMs)`.
- Produces (`tests/graphdb-bench-helpers.ts`): `export async function expectSameAsOracle(store: Store, seed: number, days: number): Promise<void>` — loads `simulateYear(seed, days)` and checks `sameAnswer(oracle, store)` at 5 start points per question (including the Review Focus cases: open interval, unknown object, equal values, crossing midnight).

- [ ] **Step 1: write the failing tests** `it("events store answers all 8 questions like the oracle (seed 2, 45 days)", () => expectSameAsOracle(eventsStore(tmp), 2, 45))`, `it("runRaw stops a runaway query at timeoutMs", ...)` (an endless `WITH RECURSIVE` query, 500 ms)
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-events.test.ts` → FAIL
- [ ] **Step 3:** implement. Queries are SQL that extracts values with `json_extract`. B uses `WITH RECURSIVE`; D's median uses window functions (`ROW_NUMBER`, `COUNT OVER`). No pairing at load time; intervals are built at query time by pairing start/end lines.
- [ ] **Step 4:** same command → PASS
- [ ] **Step 5: commit** `feat(graphdb-bench): store A — the robot's events table as is`

### Task 6: graph-shape conversion and B — SQLite node and edge tables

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
  Mapping to the table in design section 3:
  - record = `Record` (id `rec:<n>`, props t, kind, edge, name etc.)
  - activity run = `Run` (props activity, start, end), built by pairing the start/end of activity lines.
  - placement = `PLACED` (Object→Container, from/to), built by pairing placed_at start/end.
  - inside = `INSIDE`, room it is in = `IN_ROOM` (from/to)
  - version = `Version` (props version, day). A version's arrows are `Arrow` (id `arr:<version>:<key>`, props key)
  - dropped arrow = `Drop` (id `drop:<version>:<key>`, props key). Version -`DROPPED`→ Drop -`EVIDENCE`→ Record
  - robot action = `Robot` (-`TOOK`→ Arrow, -`ACTS_ON`→ Object), trigger firing = `Fire` (-`FIRED`→ Arrow, -`CAUSE`→ Record)
  - signal lines are `Record` (kind signal) -`ABOUT`→ Object
- Produces: `export function graphSqliteStore(file: string): Store` — tables `nodes(id TEXT PRIMARY KEY, type, props JSON)`, `edges(src, dst, type, from_ms, to_ms, props JSON)`, indexes `(src, type)`, `(dst, type)`, `(type, from_ms)`, `nodes(type)`. Loads only the output of `toGraph`.

- [ ] **Step 1: write the failing tests**
  - `toGraph` unit tests: an open placement has `to: null`. The start/end of one activity pair into one Run. The NEXT chain length is the line count − 1.
  - `it("graph-sqlite store answers like the oracle (seed 2, 45 days)", () => expectSameAsOracle(...))`
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-graph-sqlite.test.ts` → FAIL
- [ ] **Step 3:** implement. Queries are SQL using only the nodes and edges tables. B and G follow INSIDE and NEXT_NIGHT with `WITH RECURSIVE`.
- [ ] **Step 4:** same command → PASS
- [ ] **Step 5: commit** `feat(graphdb-bench): store B — graph shape in SQLite node/edge tables`

### Task 7: C — Neo4j

**Files:**
- Create: `scripts/graphdb-bench/stores/neo4j.ts`, `scripts/graphdb-bench/stores/neo4j-queries.ts`
- Test: `tests/graphdb-bench-neo4j.test.ts` (`describe.skipIf(!process.env.GRAPHDB_BENCH_NEO4J)`)

**Interfaces:**
- Consumes: `toGraph`, `Store`
- Produces: `export function neo4jStore(url: string, container: string): Store`
  - Load: delete everything, create constraints and indexes (`Record.id`, `Object.id`, `Container.id`, `Version.version`, `Arrow.key`, `Run.activity`, `Record.t`). Load in `UNWIND` batches of 5,000. Node label = NodeType, relationship type = EdgeType, from/to are relationship properties.
  - `runRaw`: `session.run(text, params, { timeout: timeoutMs })`. `innerMs` is `summary.resultAvailableAfter + resultConsumedAfter`; Integers are converted with `toNumber()`.
  - `reopen`: after `docker restart <container>`, reopen the connection and wait until it connects.
  - `size`: `docker exec <container> du -sb /data`

- [ ] **Step 1:** start it with `MSYS_NO_PATHCONV=1 docker start noonchi-neo4j-bench` and write the result of `CALL dbms.listConfig() YIELD name, value WHERE name STARTS WITH 'server.memory' RETURN name, value` into `decisions.md` (settings fixed at their defaults, proposed).
- [ ] **Step 2: write the failing tests**
  - `it("large ms round-trip", ...)`: t = 1,780,000,000,000 loads and reads back as the same `number`.
  - `it("neo4j store answers like the oracle (seed 2, 45 days)", ...)`
  - `it("runRaw stops a runaway query at timeoutMs", ...)`
- [ ] **Step 3:** `GRAPHDB_BENCH_NEO4J=bolt://127.0.0.1:7687 npx vitest run tests/graphdb-bench-neo4j.test.ts` → FAIL
- [ ] **Step 4:** implement. Queries are Cypher. B uses `-[:INSIDE*0..]->` and G `-[:NEXT_NIGHT*]->`, traversals of unspecified length.
- [ ] **Step 5:** same command → PASS
- [ ] **Step 6: commit** `feat(graphdb-bench): store C — Neo4j`

### Task 8: picking start points, measuring, report

**Files:**
- Create: `scripts/graphdb-bench/params.ts`, `scripts/graphdb-bench/measure.ts`, `scripts/graphdb-bench/report.ts`, `scripts/graphdb-bench/run.ts`
- Test: `tests/graphdb-bench-measure.test.ts`

**Interfaces:**
- Consumes: every Store, `oracle`, the `simulateYear` output files
- Produces:
```ts
// params.ts — the same seed gives the same start points
export function pickParams<Q extends QName>(q: Q, lines: Line[], catalog: Catalog, seed: number, count: number, depth?: number): Params[Q][]; // depth: for B the container-chain length 1..6, for G hops 2..6
// measure.ts
export interface Sample { store: StoreName; q: QName; months: 3 | 6 | 9 | 12; depth: number | null; trial: 1 | 2 | 3; ms: number; innerMs: number | null }
export async function timeQuestion<Q extends QName>(s: Store, q: Q, ps: Params[Q][], o: { warmup: 20; n: 200 }): Promise<{ ms: number[]; innerMs: number[] }>;
export function summarize(ms: number[]): { median: number; p95: number; min: number; max: number };
export const BUDGET_MS: Record<QName, number>; // A, B, H 50; the rest 60_000
// report.ts
export function writeReport(dir: string): void; // samples.jsonl, same-answer.json, resources.json, code-length.json, ai.json (if present), meta.json in dir → report.md
// run.ts (CLI) — npx tsx scripts/graphdb-bench/run.ts --gen <generated folder> --out runs/graphdb/<folder> [--stores events,graph-sqlite,neo4j] [--months 3,6,9,12]
```
  For each period, `run.ts` does:
  1. Cut the lines to that period.
  2. Load each store (recording the insert time).
  3. Run the same-answer check: 20 start points per question compared with the oracle. If any differs, that period is not measured and the difference is written to `same-answer.json`.
  4. Time it: 3 rounds, with `reopen` between rounds.
  5. Record disk, memory (for SQLite the rss of a separate process loading only that store, for Neo4j `docker stats --no-stream`) and query length (lines excluding blank ones, characters).
  6. B and G are timed separately per depth.

  The report follows the table shape of design section 7.1. The conditions line goes at the top, with the list of ideal conditions ①–⑧. "×, 3→12 months" is the 12-month median ÷ the 3-month median. "×, depth 2→6" is depth 6 ÷ depth 2 (B and G). "Share within budget" is the share of the 200 runs at or under budget.

- [ ] **Step 1: write the failing tests**
```ts
it("pickParams is deterministic and hits each depth", ...)
it("summarize: median and p95 of 1..100 are 50.5 and 95.05", ...)  // linear interpolation
it("timeQuestion drops warmup and returns n samples", ...)        // fake Store
it("run.ts smoke: events+graph-sqlite, seed 3, 20 days, months=1 → report.md has the condition line", ...) // --months also accepts days, for tests
it("same-answer mismatch stops measuring that period", ...)       // a fake Store that answers wrong on purpose
```
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-measure.test.ts` → FAIL
- [ ] **Step 3:** implement
- [ ] **Step 4:** same command → PASS
- [ ] **Step 5: commit** `feat(graphdb-bench): pick params, measure, and write the one-page report`

### Task 9: AI query-writing test

**Files:**
- Create: `scripts/graphdb-bench/ai/ai-test.ts`, `scripts/graphdb-bench/ai/schema-events.md`, `scripts/graphdb-bench/ai/schema-graph-sqlite.md`, `scripts/graphdb-bench/ai/schema-neo4j.md`, `scripts/graphdb-bench/ai/questions-ko.ts`
- Test: `tests/graphdb-bench-ai.test.ts`

**Interfaces:**
- Consumes: `Store.runRaw`, `toAnswer`, `sameAnswer`, `oracle`, `pickParams`, `COLUMNS`
- Produces:
```ts
export interface ChatClient { complete(messages: { role: "system" | "user"; content: string }[]): Promise<{ text: string; usage: { prompt: number; completion: number } }> }
export function openaiClient(): ChatClient; // openai SDK chat.completions, model "gpt-5.4-mini", reasoning_effort "medium", max_completion_tokens 16384, key from OPENAI_API_KEY
export function buildPrompt<Q extends QName>(store: StoreName, q: Q, p: Params[Q]): { role: "system" | "user"; content: string }[]; // schema description + question sentence (with values) + COLUMNS[q] + "one query in one code block only"
export function extractQuery(reply: string): string | null;  // the first code block
export async function runAiTest(o: { stores: Store[]; client: ChatClient; tries: 10; seed: number; out: string }): Promise<void>; // ai.jsonl: store, q, try, ok, reason(no-query|error|timeout|wrong), usage
export function estimateCost(promptTokens: number, completionTokens: number, pricePerM: { input: number; output: number }): number;
```
  - The three schema descriptions say the same thing (what is where) in each store's own terms. No answer hints (per-question solutions).
  - Question sentences are in Korean: the sentences of design section 4 with values filled in.
  - One start point is used for all 10 tries of a question. The run time limit is 60 s.

- [ ] **Step 1: write the failing tests** (fake `ChatClient` only)
```ts
it("extractQuery takes the first fenced block", ...)
it("prompt has no per-question hints and lists COLUMNS", ...)
it("scores ok / wrong / error / timeout / no-query", ...)  // five kinds of fake replies, graph-sqlite store (seed 2, 20 days)
it("estimateCost multiplies tokens by price per million", ...)
```
- [ ] **Step 2:** `npx vitest run tests/graphdb-bench-ai.test.ts` → FAIL
- [ ] **Step 3:** implement
- [ ] **Step 4:** same command → PASS
- [ ] **Step 5: commit** `feat(graphdb-bench): AI query-writing test with an injectable client`

### Task 10: real run (two approvals)

**Files:**
- Modify: `docs/experiments/graphdb-bench-2026-12-03/decisions.md`
- Results: `runs/graphdb/<now>-seed1/` (not committed)

- [ ] **Step 1:** full check. `npx vitest run tests/graphdb-bench-` (with the Neo4j environment variable) → all PASS, `npx tsc --noEmit` 0 errors
- [ ] **Step 2:** run `generate.ts --seed 1 --days 365` → measure with `run.ts --months 3,6,9,12`. **It may take hours, so state the estimated time and get approval before starting.**
- [ ] **Step 3:** open `report.md` in the default app to show it. Note the same-answer check result and any odd numbers separately.
- [ ] **Step 4:** check the AI test cost
  - Estimate the tokens of 240 calls from the real prompt length.
  - Check the gpt-5.4-mini unit price on OpenAI's model page (not a summary table).
  - Compute the estimated cost with `estimateCost`.
  - Show the unit price and estimated cost, ask for the balance to be checked, and get approval.
- [ ] **Step 5:** run `runAiTest` → rewrite the report with `writeReport`.
- [ ] **Step 6:** add the run conditions (seed, line count, specs, time taken, actual cost) to `decisions.md` and commit. `chore(graphdb-bench): log the first full run`
