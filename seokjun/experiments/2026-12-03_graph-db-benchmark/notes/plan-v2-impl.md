# Graph DB comparison, version 2 — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** fix the version-1 measuring code so the three stores can be measured inside the same Linux Docker, with the empty question, the YOLO load and the same memory ruler.

**Architecture:** the measuring code (`run.ts`) is reused but runs inside the measuring container. The Neo4j container and the load container are on the same Docker network. The measuring container restarts the other containers and reads their memory through the Docker socket. Each condition (seed, load, Neo4j setting) gets its own run folder, and a summary report gathers several run folders onto one page.

**Tech Stack:** TypeScript, Node 22, vitest, node:sqlite, neo4j-driver, onnxruntime-node, Docker Compose

**Spec:** `docs/experiments/graphdb-bench-2026-12-03/plan-v2.md` (approved; here `notes/plan-v2.md`). Version-1 plan `plan.md`, decision log `decisions.md`.

## Global Constraints

- Working folder `noonchi-graphdb`, branch `feat/graphdb-bench`. No push.
- Code in `scripts/graphdb-bench/`, tests in `tests/graphdb-bench-*.test.ts`. Docker files in `scripts/graphdb-bench/docker/`.
- Run results under `runs/graphdb/` (not committed). `design.md` is not committed. Decisions and errors found are added to `decisions.md` and committed.
- Committed files contain no company names, inside details of the experiment or computer paths. Paths that differ per computer (such as the model file folder) come from environment variables.
- Code comments and documents in Korean, commit messages in English (`feat(graphdb-bench): …`).
- Measuring container base image `node:22.15.0-bookworm-slim` (the same as the robot server image). Neo4j image `neo4j:5.26`.
- Measuring is the same as version 1: 20 start points, 20 warm-up runs, 200 runs, 3 rounds (reopening each round). Time budget: day (A, B, H) 50 ms, night (C–G) 60,000 ms.
- Empty question: `SELECT 1` for the two SQLite stores, `RETURN 1` for Neo4j. Measured the same way as the questions (same warm-up, count and rounds).
- YOLO load: the robot code's `OnnxDetector` as is. Detection `yolo26s-seg.onnx`, pose `yolo26n-pose.onnx` (sha256 in the table in `src/observe/detector.ts`), device cpu, 8 threads, one frame every 0.1 s, pose every 3 frames (`poseEvery` 3). Photos are JPEGs made from the repository's fixed twin-screen data (`tests/helpers/jpeg.ts`). No real home photos.
- Neo4j memory (heap, page cache): main measurement 2 GiB / 1 GiB; lowering (2 GiB / 1 GiB) → (1 GiB / 512 MiB) → (512 MiB / 256 MiB). The heap's initial and maximum sizes are set equal.
- When stopping the Neo4j container (including restarts), wait up to 120 s (`docker restart -t 120`, `docker stop -t 120`).
- Memory ruler: `anon` (held by the program) and `file` (file cache) from the container's cgroup `memory.stat`. MiB = 2^20 bytes.
- Tests never call a real AI. Check commands: `npx vitest run tests/graphdb-bench-` / `npx tsc --noEmit` (baseline 22 errors; must not grow).

## Review Focus

1. **Running outside Docker:** without the container environment variables it must run as in version 1 (default name `noonchi-neo4j-bench`; memory "—" if it cannot be measured). → Task 2 tests.
2. **Recording a "load condition" when the load container is not actually running:** before timing, check that the load program finished its first frame, and save the frames per second during timing in the run folder. Stop if the first frame never arrives. → Task 4 tests.
3. **Whose share the file cache counts as:** Linux counts the file cache to the container that first read it. The SQLite files were written by the measuring container, so their cache is dropped before measuring memory (`dd iflag=nocache count=0`). → Task 2 test (command shape).
4. **Values minus the empty question going below 0:** if subtracting medians gives a negative number, it is written as is, not as 0 (so measurement jitter is visible). → Task 1 test.
5. **Start points differ per seed:** per-seed comparison is only between 12-month medians of the same question (each seed picks its own start points). → Task 5 test.

---

### Task 1: empty question, condition name, question subset, 120 s stop, reading the AI intermediate record

**Files:**
- Modify: `scripts/graphdb-bench/measure.ts`, `scripts/graphdb-bench/run.ts`, `scripts/graphdb-bench/report.ts`, `scripts/graphdb-bench/stores/neo4j.ts`, `scripts/graphdb-bench/ai/ai-test.ts`
- Test: `tests/graphdb-bench-measure.test.ts`, `tests/graphdb-bench-neo4j.test.ts`

**Interfaces:**
- Produces:
  - `measure.ts`: `PING: Record<StoreName, string>` = `{ events: "SELECT 1", "graph-sqlite": "SELECT 1", neo4j: "RETURN 1" }`; `timePing(s: Store, o: { warmup: number; n: number }): Promise<{ ms: number[]; innerMs: number[] }>` (no start points: `s.runRaw(PING[s.name], {}, Infinity)`).
  - Widen the type of `Sample.q` to `QName | "ping"`. Empty-question lines are `q: "ping", depth: null`.
  - Add to `RunOptions`: `cond?: string` (default `"idle"`), `qs?: QName[]` (default all 8; the B and G depth sets only when that question is included), `beforeTiming?: () => Promise<void>`, `afterTiming?: () => Promise<void>` (before and after timing; Task 4 uses them to start and stop the load). Add `cond: string`, `qs: QName[]` to `Meta`.
  - CLI: `--cond <name>`, `--qs A,B,H`.
  - `report.ts`: move `aiResults(file: string): AiResult[]` from ai-test.ts to report.ts (ai-test.ts imports it from report.ts). If there is no `ai.json` but there is an `ai.jsonl`, the report reads it with `aiResults`.
- `neo4j.ts`: `reopen` is `docker restart -t 120 <container>`; the stop in `freshCommands` is `["stop", "-t", "120", container]`.

- [ ] **Step 1: write the failing tests** (`tests/graphdb-bench-measure.test.ts`)
  - `timePing on a fake store sends PING text with no params, drops warmup`: with a fake store (its `runRaw` records the text and parameters it receives), `timePing(s, { warmup: 2, n: 3 })` → all 5 texts received are `"SELECT 1"`, parameters `{}`, `ms.length === 3`.
  - `report shows a ping row and minus-ping medians`: `writeReport` on a fake run folder (samples: 200 lines of `q: "ping"` with value 1, 200 of `q: "A"` with value 3, 200 of `q: "B"` with value 0.5) → `report.md` has the row `| 빈 질문 (SELECT 1 / RETURN 1): 가운데 값 / 느린 쪽 5% (밀리초, …)` ("empty question: median / slowest 5% (ms, …)"), the A cell has `빈 질문 빼면 2.00` ("minus empty question 2.00") and the B cell `빈 질문 빼면 -0.500`.
  - `report reads ai.jsonl when ai.json is missing`: with only `ai.jsonl` in the run folder, the AI row shows the share correct instead of "not done yet".
  - `report title line shows cond`: if `Meta.cond = "yolo"`, the second line of the report starts with `조건: yolo` ("condition: yolo").
- [ ] **Step 2: check the tests fail** — `npx vitest run tests/graphdb-bench-measure.test.ts` → the 4 new tests FAIL.
- [ ] **Step 3: implement**
  - `run.ts`: each round, after `reopen` and before the questions, time `timePing` and write it to samples. Call `beforeTiming` once before the first round of the first store and `afterTiming` once after the last round of the last store (so the load applies only during timing; memory is measured afterwards). Also call `afterTiming` in `finally` (not again if already called).
  - `report.ts`: put the empty-question row right before the question time rows. Append `, 빈 질문 빼면 <median − empty-question median>` to question cells (same store and period; negative values as is). Add one line explaining the empty question to the conditions notes.
  - `neo4j.ts`: 120 s stop.
- [ ] **Step 4: check the tests pass** — `npx vitest run tests/graphdb-bench-` PASS, `npx tsc --noEmit` still 22 errors.
- [ ] **Step 5: commit** — `feat(graphdb-bench): empty-query baseline, condition label, question subset, 120 s Neo4j stop, report reads ai.jsonl`

### Task 2: memory with the same ruler (container memory.stat)

**Files:**
- Modify: `scripts/graphdb-bench/measure.ts`, `scripts/graphdb-bench/run.ts`, `scripts/graphdb-bench/report.ts`
- Test: `tests/graphdb-bench-measure.test.ts`

**Interfaces:**
- Consumes: `RunOptions`, `Meta` from Task 1.
- Produces:
  - `parseMemoryStat(text: string): { anonBytes: number; fileBytes: number }` — the `anon` and `file` lines of cgroup v2 `memory.stat` text. Throws if either is missing.
  - `containerMem(container: string, exec?: Exec): Promise<{ anonBytes: number; fileBytes: number }>` — `docker exec <c> cat /sys/fs/cgroup/memory.stat`.
  - `evictCacheArgs(file: string): string[]` = `["if=" + file, "iflag=nocache", "count=0"]` (given to `dd`; drops that file's clean cache).
  - `sqliteMemContainer(o: { image: string; volume: string; mountAt: string; file: string | null; jobs: { text: string; params: Record<string, unknown>[] }[] }, exec?: Exec): Promise<{ anonBytes: number; fileBytes: number }>` — starts a new container from the measuring image (`docker run -d --rm -v <volume>:<mountAt>`). If `file` is given, it opens it read-only and runs each question once per start point (the same work as version 1's `MEM_CHILD`); if `file` is null it opens nothing; then it prints `ready` to standard output and waits. Once `ready` appears in `docker logs` (throws after 60 s), it reads with `containerMem` and removes the container with `docker rm -f`, also on failure. The question list is passed as a temporary file in the volume, not as environment variables or arguments.
  - `Resource`: replace `rssBytes` and `baseRssBytes` with `mem: { anonBytes: number; fileBytes: number } | null` and `baseMem: { anonBytes: number; fileBytes: number } | null`. For SQLite, `mem` = the container that opened the file and `baseMem` = a container of the same image that opened nothing. For Neo4j, `mem` = the Neo4j container and `baseMem` = null.
  - Environment variables: `GRAPHDB_BENCH_IMAGE` (measuring image), `GRAPHDB_BENCH_VOLUME` (name of the volume holding the run folder), `GRAPHDB_BENCH_MOUNT` (where that volume is mounted). If any is missing, SQLite memory is `null` (report "—"). The Neo4j container name is `GRAPHDB_BENCH_NEO4J_CONTAINER` (default `noonchi-neo4j-bench`).
- `Exec` is the one from `stores/neo4j.ts`.

- [ ] **Step 1: write the failing tests**
  - `parseMemoryStat reads anon and file`: `"anon 1048576\nfile 2097152\nkernel 5\n"` → `{ anonBytes: 1048576, fileBytes: 2097152 }`. `"file 1\n"` → throws.
  - `containerMem runs docker exec cat memory.stat`: the fake exec receives `["exec", "c1", "cat", "/sys/fs/cgroup/memory.stat"]`.
  - `evictCacheArgs`: `evictCacheArgs("/work/x.db")` = `["if=/work/x.db", "iflag=nocache", "count=0"]`.
  - `sqliteMemContainer removes the container even when reading fails`: if `exec … cat` throws in the fake exec, the function throws and the received commands include `["rm", "-f", <name>]`.
  - `report memory row`: `mem` {anon 100 MiB, file 50 MiB}, `baseMem` {anon 30 MiB, file 1 MiB} → the cell reads `프로그램 100.0 · 파일 캐시 50.0 (빈 컨테이너 빼면 70.0 · 49.0)` ("program 100.0 · file cache 50.0 (minus the empty container 70.0 · 49.0)"). With `mem: null`, `—`.
- [ ] **Step 2: check the tests fail.**
- [ ] **Step 3: implement** — the memory step of `run.ts`: for SQLite stores, close the measuring process's handle (`store.close()`, then reopen in the next period; check that version 1's `reopen` and `load` reopen it, and align), drop the cache with `dd` + `evictCacheArgs`, then `sqliteMemContainer`. The empty container (`file: null`) is measured once per period and the same value goes into `baseMem` for both SQLite stores. Neo4j uses `containerMem`. Update the report's memory explanation for the new ruler (including that SQLite relies on the OS file cache and Neo4j on its own page cache, on the program side).
- [ ] **Step 4: tests pass** — `npx vitest run tests/graphdb-bench-` PASS, tsc 22.
- [ ] **Step 5: commit** — `feat(graphdb-bench): measure memory with the same container ruler (anon and file cache)`

### Task 3: Docker bundle (measuring, Neo4j and load containers)

**Files:**
- Create: `scripts/graphdb-bench/docker/Dockerfile`, `scripts/graphdb-bench/docker/compose.yaml`, `scripts/graphdb-bench/docker/README.md`
- Modify: `scripts/graphdb-bench/run.ts` (Neo4j address and container name from environment variables, Docker info in the conditions line)
- Test: `tests/graphdb-bench-measure.test.ts`

**Interfaces:**
- Produces:
  - Image `graphdb-bench:v2`: `FROM node:22.15.0-bookworm-slim`, copying only the Docker command (`COPY --from=docker:27-cli /usr/local/bin/docker /usr/local/bin/docker`), `npm ci` (reinstalled on Linux; the Windows `node_modules` is not copied), copying `src/ scripts/ tests/ tsconfig.json package*.json`, working folder `/app`. Follow the repository's top-level `.dockerignore` if there is one, and keep `node_modules`, `runs` and `.git` out of the bench build.
  - Compose services (project name `graphdb-bench`, one network):
    - `neo4j`: `neo4j:5.26`, `NEO4J_AUTH=none`, initial and maximum heap `${NEO4J_HEAP:-2g}`, page cache `${NEO4J_PAGECACHE:-1g}`, volume `gb-neo4j-data:/data`, container name `gb-neo4j`, `stop_grace_period: 120s`.
    - `bench`: image `graphdb-bench:v2`, volume `gb-work:/work`, Docker socket `/var/run/docker.sock`, environment `GRAPHDB_BENCH_NEO4J=bolt://gb-neo4j:7687`, `GRAPHDB_BENCH_NEO4J_CONTAINER=gb-neo4j`, `GRAPHDB_BENCH_IMAGE=graphdb-bench:v2`, `GRAPHDB_BENCH_VOLUME=graphdb-bench_gb-work`, `GRAPHDB_BENCH_MOUNT=/work`, `GRAPHDB_BENCH_LOAD_CONTAINER=gb-load`, command `sleep infinity` (measuring runs with `docker compose exec bench npx tsx …`).
    - `load`: image `graphdb-bench:v2`, container name `gb-load`, model folder mounted as `${GRAPHDB_BENCH_MODELS:?모델 폴더}:/models:ro` ("model folder"), `BRAIN_YOLO_PATH=/models/yolo26s-seg.onnx`, `BRAIN_POSE_PATH=/models/yolo26n-pose.onnx`, command `npx tsx scripts/graphdb-bench/load/yolo-load.ts`, `profiles: [load]` (not started together; the measuring code starts and stops it with `docker start`/`stop`).
  - `run.ts`: the Neo4j container name is `GRAPHDB_BENCH_NEO4J_CONTAINER ?? "noonchi-neo4j-bench"`. `Meta.docker: { cpus: number; memBytes: number; serverVersion: string } | null` (`NCPU`, `MemTotal`, `ServerVersion` from `docker info --format '{{json .}}'`, null if unreadable) and `Meta.inContainer: boolean` (true if `/.dockerenv` exists). The report's conditions line says `Docker: CPU n개, 메모리 x.xGiB, 측정 컨테이너 안에서` ("Docker: n CPUs, x.x GiB memory, inside the measuring container") or `컨테이너 밖에서` ("outside a container").
  - `README.md`: how to start and in what order (build → `docker compose up -d neo4j bench` → `docker compose create load` → generate → measure), the model folder environment variable, and one line: "these laptop numbers are not real server numbers".
- [ ] **Step 1: failing tests** — `docker info parse`: `parseDockerInfo('{"NCPU":8,"MemTotal":8164233216,"ServerVersion":"27.0.1"}')` → `{ cpus: 8, memBytes: 8164233216, serverVersion: "27.0.1" }`; broken text → null. Report conditions-line tests (with and without Docker info).
- [ ] **Step 2: check they fail.**
- [ ] **Step 3: implement** — the files above. Check that `docker compose -f scripts/graphdb-bench/docker/compose.yaml config` finishes without errors (`GRAPHDB_BENCH_MODELS` set to a temporary value).
- [ ] **Step 4: tests pass + build check** — `docker build -f scripts/graphdb-bench/docker/Dockerfile -t graphdb-bench:v2 .` succeeds, `docker run --rm graphdb-bench:v2 node -e "require('onnxruntime-node'); require('node:sqlite'); console.log('ok')"` → `ok`, `docker run --rm graphdb-bench:v2 docker --version` succeeds.
- [ ] **Step 5: commit** — `feat(graphdb-bench): Docker images and compose for bench, Neo4j and YOLO load containers`

### Task 4: the YOLO load program and switching it on and off during measuring

**Files:**
- Create: `scripts/graphdb-bench/load/yolo-load.ts`, `scripts/graphdb-bench/load/control.ts`
- Modify: `scripts/graphdb-bench/run.ts` (CLI `--load`)
- Test: `tests/graphdb-bench-load.test.ts`

**Interfaces:**
- Consumes: `OnnxDetector.create(spec)`, `DetectorSpec` (`src/observe/detector.ts`), `fixtureJpeg` (`tests/helpers/jpeg.ts`), `beforeTiming`/`afterTiming` from Task 1.
- Produces:
  - `loadLoop(det: { detect(b: Buffer): Promise<{ poses?: unknown[] }> }, jpegs: Buffer[], o: { frameMs: number; now: () => number; sleep: (ms: number) => Promise<void>; report: (line: LoadLine) => void; stop: () => boolean }): Promise<void>` in `yolo-load.ts` — analyses one frame; if it took less than `frameMs`, sleeps the rest; if longer, goes straight to the next frame without sleeping (missed frames are dropped, like the robot engine). Emits `LoadLine { t: number; frames: number; poses: number; medianMs: number }` every second. After the first frame it first emits one line `{ ready: true }`.
  - When run: `OnnxDetector.create({ modelPath: env.BRAIN_YOLO_PATH, posePath: env.BRAIN_POSE_PATH, provider: "cpu", threads: 8, poseEvery: 3 })`. Photos: a fixed twin-data photo in which the detector finds a person if there is one, otherwise `fixtureJpeg()` (in that case it prints a line at start saying pose will not run). JSON lines on standard output.
  - `control.ts`: `loadControl(container: string, out: string, exec?: Exec): { start(): Promise<void>; stop(): Promise<void> }` — `start` runs `docker start <c>` and waits until `"ready":true` appears in `docker logs --since <start time> <c>` (throws after 120 s). `stop` writes `docker logs --since <start time>` to `load.jsonl` in the run folder and runs `docker stop -t 10 <c>`.
  - `run.ts --load`: builds `loadControl` from `GRAPHDB_BENCH_LOAD_CONTAINER` (error if missing) and hooks it into `beforeTiming` and `afterTiming`. With `--load`, `cond` defaults to `"yolo"`. The report's conditions line shows the median frames per second from `load.jsonl`, the total frames with pose, and the median time per frame.
- [ ] **Step 1: failing tests** (`tests/graphdb-bench-load.test.ts`, fake clock and fake detector)
  - `loadLoop sleeps the rest of the frame`: detection 30 ms, frameMs 100 → 70 ms sleep between frames.
  - `loadLoop does not sleep when a frame is slow`: detection 150 ms → 0 sleep, 6–7 frames a second.
  - `loadLoop reports ready after the first frame and per-second lines`.
  - `loadControl writes load.jsonl and stops the container even if logs fail`.
  - `report shows load line when load.jsonl exists`.
- [ ] **Step 2: check they fail.**
- [ ] **Step 3: implement.**
- [ ] **Step 4: tests pass** + a real check: after `docker compose … up -d load` with the Task 3 image, per-second lines appear in `docker logs gb-load` within 30 s, and the CPU in `docker stats --no-stream gb-load` is not 0%. Write the results (frames per second, time per frame, frames with pose, CPU) into the report file.
- [ ] **Step 5: commit** — `feat(graphdb-bench): YOLO load container program and start/stop around timing`

### Task 5: query plans, summary report, run order

**Files:**
- Create: `scripts/graphdb-bench/explain.ts`, `scripts/graphdb-bench/summary.ts`, `scripts/graphdb-bench/docker/run-v2.sh`
- Test: `tests/graphdb-bench-summary.test.ts`

**Interfaces:**
- Consumes: run folder files (`samples.jsonl`, `run-meta.json`, `resources.json`, `same-answer.json`, `load.jsonl`), `summarize`, each store's `queryText`, `pickParams`.
- Produces:
  - `explain.ts`: `--gen <generated folder> --out <run folder> [--months 12]` — on the already-loaded stores (SQLite files in the run folder, Neo4j as it is now), runs each question's first start point with `EXPLAIN QUERY PLAN <query>` for SQLite and `PROFILE <query>` for Neo4j (a table of operator names, row counts and db hits) and writes `plans.md`. Does not reload.
  - `summary.ts`: `buildSummary(runs: { name: string; dir: string }[]): string`, CLI `--runs name=folder,… --out <file>` — on one page:
    1. Conditions (Docker CPUs and memory, images, "these laptop numbers are not real server numbers").
    2. Empty-question medians (per store, per run).
    3. 12-month medians per seed (question × store, seeds 1, 2, 3) and the spread (largest ÷ smallest).
    4. Day questions (A, B, H) idle vs while YOLO runs (median, slowest 5%, share within budget, the load's frames per second).
    5. Lowering Neo4j memory (median of the 8 questions per setting, × the first setting).
    6. Memory (same ruler) table.
    Each table says "not measured" if its run is missing.
  - `run-v2.sh`: in order (each step's run folder named `runs/graphdb/<date>-v2-<name>`, `/work/...` in the volume): build the image → compose up → generate seeds 1, 2, 3 → seed 1 idle in full (3, 6, 9, 12 months, `--neo4j-fresh`) → explain → seeds 2 and 3 at 12 months → seed 1 at 12 months with YOLO (`--load --qs A,B,H`) → three Neo4j settings (for each, recreate neo4j with compose and run `--stores neo4j --months 12 --neo4j-fresh`) → back to the main setting → summary report → copy the run folders from the volume to the host `runs/graphdb/` (`docker cp`). A step name can be passed as an argument to run a single step.
- [ ] **Step 1: failing test** — `buildSummary` on four fake run folders (seed 1 idle, seed 2, seed 3, YOLO) and three Neo4j settings: the seed table has A's three values and the `×` spread, the idle/YOLO table has only A, B and H, the settings table has multiples of the first setting, and missing runs say "not measured".
- [ ] **Step 2: check it fails.**
- [ ] **Step 3: implement.** `run-v2.sh` is checked for syntax only, with `bash -n`.
- [ ] **Step 4: tests pass**, tsc 22.
- [ ] **Step 5: commit** — `feat(graphdb-bench): query plans, multi-run summary and the v2 run script`

---

## Measuring (after tasks 1–5 and the final check; plan version 2, sections 4–5)

This is running, not a task. The order is `run-v2.sh`. Question tuning (section 5, item 3) is done after looking at the seed 1 idle 12-month results and `plans.md`; rewritten questions must pass the same-answer check again, and every attempt goes into `decisions.md`. If any question is rewritten, the measurements that used it are redone.
