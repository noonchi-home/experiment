# 그래프 DB 비교 2판 — 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 1판 측정 코드를 고쳐, 세 저장소를 같은 리눅스 Docker 안에서 빈 질문·YOLO 부하·같은 메모리 자로 잴 수 있게 한다.

**Architecture:** 측정 코드(`run.ts`)는 그대로 쓰되 측정 컨테이너 안에서 돈다. Neo4j 컨테이너와 부하 컨테이너는 같은 Docker 네트워크에 있다. 측정 컨테이너는 Docker 소켓으로 다른 컨테이너를 다시 켜고 메모리를 읽는다. 조건(씨앗·부하·Neo4j 설정)마다 실행 폴더가 따로 생기고, 종합 보고서가 여러 실행 폴더를 모아 한 장으로 만든다.

**Tech Stack:** TypeScript, Node 22, vitest, node:sqlite, neo4j-driver, onnxruntime-node, Docker Compose

**Spec:** `docs/experiments/graphdb-bench-2026-12-03/plan-v2.md` (사용자 확인함). 1판 계획 `plan.md`, 결정 기록 `decisions.md`.

## Global Constraints

- 작업 폴더 `noonchi-graphdb`, 가지 `feat/graphdb-bench`. push하지 않는다.
- 코드는 `scripts/graphdb-bench/`, 시험은 `tests/graphdb-bench-*.test.ts`. Docker 파일은 `scripts/graphdb-bench/docker/`.
- 실행 결과는 `runs/graphdb/` 아래(커밋하지 않음). `design.md`는 커밋하지 않는다. 결정·찾은 오류는 `decisions.md`에 더하고 커밋한다.
- 커밋하는 파일에 회사 이름, 실험의 속사정, 컴퓨터 경로를 넣지 않는다. 컴퓨터마다 다른 경로(모델 파일 폴더 등)는 환경변수로 받는다.
- 코드 주석과 문서는 한국어, 커밋 메시지는 영어(`feat(graphdb-bench): …`).
- 측정 컨테이너 바탕 이미지 `node:22.15.0-bookworm-slim`(로봇 서버 이미지와 같음). Neo4j 이미지 `neo4j:5.26`.
- 측정 방법은 1판과 같다: 시작점 20개, 연습 20번, 200번, 3회(회마다 다시 열기). 시간 예산 낮(A·B·H) 50밀리초, 밤(C~G) 60,000밀리초.
- 빈 질문: SQLite 저장소 둘은 `SELECT 1`, Neo4j는 `RETURN 1`. 질문과 같은 방법(같은 연습·횟수·회)으로 잰다.
- YOLO 부하: 로봇 코드의 `OnnxDetector`를 그대로 쓴다. 감지 `yolo26s-seg.onnx`, 관절 `yolo26n-pose.onnx`(sha256은 `src/observe/detector.ts`의 표), 장치 cpu, 스레드 8, 0.1초마다 한 장, 관절은 3장마다(`poseEvery` 3). 사진은 저장소의 트윈 화면 고정 자료로 만든 JPEG(`tests/helpers/jpeg.ts`). 실제 집 사진은 쓰지 않는다.
- Neo4j 메모리(힙·페이지 캐시): 본 측정 2GiB·1GiB, 내려 보기 (2GiB·1GiB) → (1GiB·512MiB) → (512MiB·256MiB). 힙은 처음 크기와 최대 크기를 같게 준다.
- Neo4j 컨테이너를 끌 때(다시 켜기 포함) 120초까지 기다린다(`docker restart -t 120`, `docker stop -t 120`).
- 메모리 자: 컨테이너의 cgroup `memory.stat`의 `anon`(프로그램이 잡은 것)과 `file`(파일 캐시). MiB = 2^20바이트.
- 시험에서 실제 AI를 부르지 않는다. 검사 명령: `npx vitest run tests/graphdb-bench-` / `npx tsc --noEmit`(기준 오류 22개, 늘지 않아야 한다).

## Review Focus

1. **Docker 밖에서 돌릴 때:** 컨테이너 환경변수가 없으면 1판처럼 돌아야 한다(이름 기본값 `noonchi-neo4j-bench`, 메모리는 잴 수 없으면 「—」). → Task 2 시험.
2. **부하 컨테이너가 실제로 돌지 않는데 「부하 조건」으로 적히는 것:** 시간을 재기 전에 부하 프로그램이 첫 장을 끝냈는지 확인하고, 재는 동안의 초당 장 수를 실행 폴더에 남긴다. 첫 장이 안 오면 멈춘다. → Task 4 시험.
3. **파일 캐시를 누구 몫으로 세는가:** 리눅스는 파일 캐시를 처음 읽은 컨테이너 몫으로 센다. SQLite 파일은 측정 컨테이너가 썼으므로, 메모리를 재기 전에 그 파일의 캐시를 비운다(`dd iflag=nocache count=0`). → Task 2 시험(명령 모양).
4. **빈 질문을 뺀 값이 0보다 작아지는 것:** 가운데 값끼리 빼서 음수면 0으로 적지 않고 그대로 적는다(재는 흔들림이 보이게). → Task 1 시험.
5. **씨앗마다 시작점이 다르다:** 씨앗별 비교는 같은 질문의 12달 가운데 값끼리만 한다(시작점은 씨앗마다 그 씨앗으로 고른다). → Task 5 시험.

---

### Task 1: 빈 질문, 조건 이름, 고를 질문, 120초 끄기, AI 중간 기록 읽기

**Files:**
- Modify: `scripts/graphdb-bench/measure.ts`, `scripts/graphdb-bench/run.ts`, `scripts/graphdb-bench/report.ts`, `scripts/graphdb-bench/stores/neo4j.ts`, `scripts/graphdb-bench/ai/ai-test.ts`
- Test: `tests/graphdb-bench-measure.test.ts`, `tests/graphdb-bench-neo4j.test.ts`

**Interfaces:**
- Produces:
  - `measure.ts`: `PING: Record<StoreName, string>` = `{ events: "SELECT 1", "graph-sqlite": "SELECT 1", neo4j: "RETURN 1" }`; `timePing(s: Store, o: { warmup: number; n: number }): Promise<{ ms: number[]; innerMs: number[] }>`(시작점 없이 `s.runRaw(PING[s.name], {}, Infinity)`).
  - `Sample.q`의 타입을 `QName | "ping"`으로 넓힌다. 빈 질문 줄은 `q: "ping", depth: null`.
  - `RunOptions`에 `cond?: string`(기본 `"idle"`), `qs?: QName[]`(기본 8개 모두. B·G 깊이 묶음은 그 질문이 들어 있을 때만), `beforeTiming?: () => Promise<void>`, `afterTiming?: () => Promise<void>`(시간 재기 전후. Task 4가 부하를 켜고 끄는 데 쓴다)를 더한다. `Meta`에 `cond: string`, `qs: QName[]`.
  - CLI: `--cond <이름>`, `--qs A,B,H`.
  - `report.ts`: `aiResults(file: string): AiResult[]`를 ai-test.ts에서 report.ts로 옮긴다(ai-test.ts는 report.ts에서 가져다 쓴다). 보고서는 `ai.json`이 없고 `ai.jsonl`이 있으면 `aiResults`로 읽는다.
- `neo4j.ts`: `reopen`은 `docker restart -t 120 <컨테이너>`, `freshCommands`의 멈춤은 `["stop", "-t", "120", container]`.

- [ ] **Step 1: 실패하는 시험을 쓴다** (`tests/graphdb-bench-measure.test.ts`)
  - `timePing on a fake store sends PING text with no params, drops warmup`: 가짜 저장소(`runRaw`가 받은 글·매개변수를 적어 둠)로 `timePing(s, { warmup: 2, n: 3 })` → 받은 글 5번 모두 `"SELECT 1"`, 매개변수 `{}`, `ms.length === 3`.
  - `report shows a ping row and minus-ping medians`: 가짜 실행 폴더(samples에 `q: "ping"` 200줄 값 1, `q: "A"` 200줄 값 3, `q: "B"` 200줄 값 0.5)로 `writeReport` → `report.md`에 `| 빈 질문 (SELECT 1 / RETURN 1): 가운데 값 / 느린 쪽 5% (밀리초, …)` 행이 있고, A 칸에 `빈 질문 빼면 2.00`, B 칸에 `빈 질문 빼면 -0.500`이 있다.
  - `report reads ai.jsonl when ai.json is missing`: 실행 폴더에 `ai.jsonl`만 두면 AI 행이 「아직 안 함」이 아니라 맞힌 비율이다.
  - `report title line shows cond`: `Meta.cond = "yolo"`면 보고서 둘째 줄 앞에 `조건: yolo`가 있다.
- [ ] **Step 2: 시험이 실패하는지 본다** — `npx vitest run tests/graphdb-bench-measure.test.ts` → 새 시험 4개 FAIL.
- [ ] **Step 3: 구현한다**
  - `run.ts`: 회마다 `reopen` 뒤, 질문보다 먼저 `timePing`을 재서 samples에 쓴다. `beforeTiming`은 첫 저장소의 첫 회 전에, `afterTiming`은 마지막 저장소의 마지막 회 뒤에 한 번씩 부른다(시간 재는 동안만 부하가 걸리게. 메모리는 그 뒤에 잰다). `finally`에서도 `afterTiming`을 부른다(이미 불렀으면 다시 부르지 않음).
  - `report.ts`: 빈 질문 행을 질문 시간 행들 바로 앞에 둔다. 질문 칸에 `, 빈 질문 빼면 <가운데 값 − 빈 질문 가운데 값>`을 붙인다(같은 저장소·기간. 음수도 그대로). 조건 줄 설명(notes)에 빈 질문 설명 한 줄을 더한다.
  - `neo4j.ts`: 120초 끄기.
- [ ] **Step 4: 시험을 통과하는지 본다** — `npx vitest run tests/graphdb-bench-` PASS, `npx tsc --noEmit` 오류 22개 그대로.
- [ ] **Step 5: 커밋** — `feat(graphdb-bench): empty-query baseline, condition label, question subset, 120 s Neo4j stop, report reads ai.jsonl`

### Task 2: 같은 자로 재는 메모리(컨테이너 memory.stat)

**Files:**
- Modify: `scripts/graphdb-bench/measure.ts`, `scripts/graphdb-bench/run.ts`, `scripts/graphdb-bench/report.ts`
- Test: `tests/graphdb-bench-measure.test.ts`

**Interfaces:**
- Consumes: Task 1의 `RunOptions`, `Meta`.
- Produces:
  - `parseMemoryStat(text: string): { anonBytes: number; fileBytes: number }` — cgroup v2 `memory.stat` 글에서 `anon`과 `file` 줄. 둘 중 하나라도 없으면 던진다.
  - `containerMem(container: string, exec?: Exec): Promise<{ anonBytes: number; fileBytes: number }>` — `docker exec <c> cat /sys/fs/cgroup/memory.stat`.
  - `evictCacheArgs(file: string): string[]` = `["if=" + file, "iflag=nocache", "count=0"]`(`dd`에 준다. 그 파일의 깨끗한 캐시를 버린다).
  - `sqliteMemContainer(o: { image: string; volume: string; mountAt: string; file: string | null; jobs: { text: string; params: Record<string, unknown>[] }[] }, exec?: Exec): Promise<{ anonBytes: number; fileBytes: number }>` — 측정 이미지로 새 컨테이너를 띄워(`docker run -d --rm -v <volume>:<mountAt>`), `file`이 있으면 읽기 전용으로 열고 질문마다 시작점을 한 번씩 돌린 뒤(1판 `MEM_CHILD`와 같은 일), `file`이 null이면 아무것도 열지 않고, 표준 출력에 `ready`를 찍고 기다린다. `docker logs`에 `ready`가 나오면(60초 넘으면 던짐) `containerMem`으로 읽고 `docker rm -f`로 지운다. 실패해도 지운다. 질문 목록은 환경변수나 인자가 아니라 볼륨 안 임시 파일로 넘긴다.
  - `Resource`: `rssBytes`·`baseRssBytes`를 `mem: { anonBytes: number; fileBytes: number } | null`, `baseMem: { anonBytes: number; fileBytes: number } | null`로 바꾼다. SQLite는 `mem` = 그 파일을 연 컨테이너, `baseMem` = 아무것도 열지 않은 같은 이미지 컨테이너. Neo4j는 `mem` = Neo4j 컨테이너, `baseMem` = null.
  - 환경변수: `GRAPHDB_BENCH_IMAGE`(측정 이미지), `GRAPHDB_BENCH_VOLUME`(실행 폴더가 든 볼륨 이름), `GRAPHDB_BENCH_MOUNT`(그 볼륨을 붙인 경로). 셋 중 하나라도 없으면 SQLite 메모리는 `null`(보고서 「—」). Neo4j 컨테이너 이름은 `GRAPHDB_BENCH_NEO4J_CONTAINER`(없으면 `noonchi-neo4j-bench`).
- `Exec`는 `stores/neo4j.ts`의 것을 쓴다.

- [ ] **Step 1: 실패하는 시험을 쓴다**
  - `parseMemoryStat reads anon and file`: `"anon 1048576\nfile 2097152\nkernel 5\n"` → `{ anonBytes: 1048576, fileBytes: 2097152 }`. `"file 1\n"` → 던진다.
  - `containerMem runs docker exec cat memory.stat`: 가짜 exec가 받은 인자가 `["exec", "c1", "cat", "/sys/fs/cgroup/memory.stat"]`.
  - `evictCacheArgs`: `evictCacheArgs("/work/x.db")` = `["if=/work/x.db", "iflag=nocache", "count=0"]`.
  - `sqliteMemContainer removes the container even when reading fails`: 가짜 exec에서 `exec … cat`이 던지면 함수가 던지고, 받은 명령 중에 `["rm", "-f", <이름>]`이 있다.
  - `report memory row`: `mem` {anon 100MiB, file 50MiB}, `baseMem` {anon 30MiB, file 1MiB} → 칸에 `프로그램 100.0 · 파일 캐시 50.0 (빈 컨테이너 빼면 70.0 · 49.0)`. `mem: null`이면 `—`.
- [ ] **Step 2: 시험이 실패하는지 본다.**
- [ ] **Step 3: 구현한다** — `run.ts`의 메모리 단계: SQLite 저장소는 `close` 하지 않은 채로라도 측정 프로세스 쪽 핸들을 닫고(`store.close()` 뒤 다음 기간에 다시 연다. 1판 `reopen`·`load`가 다시 여는지 확인하고 맞춘다), `dd` + `evictCacheArgs`로 캐시를 버린 뒤 `sqliteMemContainer`. 빈 컨테이너(`file: null`)는 기간마다 한 번 재서 SQLite 두 저장소의 `baseMem`에 같은 값을 넣는다. Neo4j는 `containerMem`. 보고서 메모리 설명 줄을 새 자에 맞게 바꾼다(SQLite는 OS 파일 캐시, Neo4j는 자기 페이지 캐시(프로그램 쪽)에 기댄다는 말 포함).
- [ ] **Step 4: 시험 통과** — `npx vitest run tests/graphdb-bench-` PASS, tsc 22개.
- [ ] **Step 5: 커밋** — `feat(graphdb-bench): measure memory with the same container ruler (anon and file cache)`

### Task 3: Docker 꾸러미(측정·Neo4j·부하 컨테이너)

**Files:**
- Create: `scripts/graphdb-bench/docker/Dockerfile`, `scripts/graphdb-bench/docker/compose.yaml`, `scripts/graphdb-bench/docker/README.md`
- Modify: `scripts/graphdb-bench/run.ts`(Neo4j 주소·컨테이너 이름을 환경변수로, 조건 줄에 Docker 정보)
- Test: `tests/graphdb-bench-measure.test.ts`

**Interfaces:**
- Produces:
  - 이미지 `graphdb-bench:v2`: `FROM node:22.15.0-bookworm-slim`, Docker 명령 하나만 복사(`COPY --from=docker:27-cli /usr/local/bin/docker /usr/local/bin/docker`), `npm ci`(리눅스에서 다시 설치한다. 윈도우 `node_modules`를 복사하지 않는다), `src/ scripts/ tests/ tsconfig.json package*.json` 복사, 작업 폴더 `/app`. 저장소 맨 위에 `.dockerignore`가 있으면 그것을 따르고, 측정 꾸러미 빌드에 `node_modules`·`runs`·`.git`이 들어가지 않게 한다.
  - compose 서비스(프로젝트 이름 `graphdb-bench`, 네트워크 하나):
    - `neo4j`: `neo4j:5.26`, `NEO4J_AUTH=none`, 힙 처음·최대 `${NEO4J_HEAP:-2g}`, 페이지 캐시 `${NEO4J_PAGECACHE:-1g}`, 볼륨 `gb-neo4j-data:/data`, 컨테이너 이름 `gb-neo4j`, `stop_grace_period: 120s`.
    - `bench`: 이미지 `graphdb-bench:v2`, 볼륨 `gb-work:/work`, Docker 소켓 `/var/run/docker.sock`, 환경 `GRAPHDB_BENCH_NEO4J=bolt://gb-neo4j:7687`, `GRAPHDB_BENCH_NEO4J_CONTAINER=gb-neo4j`, `GRAPHDB_BENCH_IMAGE=graphdb-bench:v2`, `GRAPHDB_BENCH_VOLUME=graphdb-bench_gb-work`, `GRAPHDB_BENCH_MOUNT=/work`, `GRAPHDB_BENCH_LOAD_CONTAINER=gb-load`, 명령은 `sleep infinity`(측정은 `docker compose exec bench npx tsx …`로 돌린다).
    - `load`: 이미지 `graphdb-bench:v2`, 컨테이너 이름 `gb-load`, 모델 폴더를 `${GRAPHDB_BENCH_MODELS:?모델 폴더}:/models:ro`로 붙이고 `BRAIN_YOLO_PATH=/models/yolo26s-seg.onnx`, `BRAIN_POSE_PATH=/models/yolo26n-pose.onnx`, 명령 `npx tsx scripts/graphdb-bench/load/yolo-load.ts`, `profiles: [load]`(같이 켜지지 않는다. 측정 코드가 `docker start`/`stop`으로 켜고 끈다).
  - `run.ts`: Neo4j 컨테이너 이름은 `GRAPHDB_BENCH_NEO4J_CONTAINER ?? "noonchi-neo4j-bench"`. `Meta.docker: { cpus: number; memBytes: number; serverVersion: string } | null`(`docker info --format '{{json .}}'`의 `NCPU`·`MemTotal`·`ServerVersion`, 못 읽으면 null)과 `Meta.inContainer: boolean`(`/.dockerenv`가 있으면 참). 보고서 조건 줄에 `Docker: CPU n개, 메모리 x.xGiB, 측정 컨테이너 안에서` 또는 `컨테이너 밖에서`를 적는다.
  - `README.md`: 켜는 법·순서(빌드 → `docker compose up -d neo4j bench` → `docker compose create load` → 생성 → 측정), 모델 폴더 환경변수, 「이 노트북 숫자는 실제 서버 숫자가 아니다」 한 줄.
- [ ] **Step 1: 실패하는 시험** — `docker info parse`: `parseDockerInfo('{"NCPU":8,"MemTotal":8164233216,"ServerVersion":"27.0.1"}')` → `{ cpus: 8, memBytes: 8164233216, serverVersion: "27.0.1" }`; 깨진 글 → null. 보고서 조건 줄 시험(Docker 정보 있음/없음).
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현** — 위 파일들. `docker compose -f scripts/graphdb-bench/docker/compose.yaml config`가 오류 없이 끝나는지 본다(`GRAPHDB_BENCH_MODELS`는 임시 값).
- [ ] **Step 4: 시험 통과 + 빌드 확인** — `docker build -f scripts/graphdb-bench/docker/Dockerfile -t graphdb-bench:v2 .` 성공, `docker run --rm graphdb-bench:v2 node -e "require('onnxruntime-node'); require('node:sqlite'); console.log('ok')"` → `ok`, `docker run --rm graphdb-bench:v2 docker --version` 성공.
- [ ] **Step 5: 커밋** — `feat(graphdb-bench): Docker images and compose for bench, Neo4j and YOLO load containers`

### Task 4: YOLO 부하 프로그램과 측정 중 켜고 끄기

**Files:**
- Create: `scripts/graphdb-bench/load/yolo-load.ts`, `scripts/graphdb-bench/load/control.ts`
- Modify: `scripts/graphdb-bench/run.ts`(CLI `--load`)
- Test: `tests/graphdb-bench-load.test.ts`

**Interfaces:**
- Consumes: `OnnxDetector.create(spec)`, `DetectorSpec`(`src/observe/detector.ts`), `fixtureJpeg`(`tests/helpers/jpeg.ts`), Task 1의 `beforeTiming`/`afterTiming`.
- Produces:
  - `yolo-load.ts`의 `loadLoop(det: { detect(b: Buffer): Promise<{ poses?: unknown[] }> }, jpegs: Buffer[], o: { frameMs: number; now: () => number; sleep: (ms: number) => Promise<void>; report: (line: LoadLine) => void; stop: () => boolean }): Promise<void>` — 한 장을 분석하고, 걸린 시간이 `frameMs`보다 짧으면 남은 만큼 쉬고, 길면 쉬지 않고 바로 다음 장(밀린 장은 버린다. 로봇 엔진처럼). 1초마다 `LoadLine { t: number; frames: number; poses: number; medianMs: number }`를 낸다. 첫 장이 끝나면 `{ ready: true }` 한 줄을 먼저 낸다.
  - 실행하면: `OnnxDetector.create({ modelPath: env.BRAIN_YOLO_PATH, posePath: env.BRAIN_POSE_PATH, provider: "cpu", threads: 8, poseEvery: 3 })`, 사진은 트윈 고정 자료 중 감지기가 사람을 찾는 것이 있으면 그것, 없으면 `fixtureJpeg()`(이 경우 관절이 돌지 않는다는 줄을 시작할 때 찍는다). 표준 출력에 JSON 줄.
  - `control.ts`: `loadControl(container: string, out: string, exec?: Exec): { start(): Promise<void>; stop(): Promise<void> }` — `start`는 `docker start <c>` 뒤 `docker logs --since <시작 시각> <c>`에 `"ready":true`가 나올 때까지 기다린다(120초 넘으면 던짐). `stop`은 `docker logs --since <시작 시각>`을 실행 폴더의 `load.jsonl`에 쓰고 `docker stop -t 10 <c>`.
  - `run.ts --load`: `GRAPHDB_BENCH_LOAD_CONTAINER`(없으면 오류)로 `loadControl`을 만들어 `beforeTiming`·`afterTiming`에 건다. `--load`를 주면 `cond` 기본값은 `"yolo"`. 보고서 조건 줄에 `load.jsonl`의 초당 장 수 가운데 값, 관절 돈 장 수 합, 장당 시간 가운데 값을 적는다.
- [ ] **Step 1: 실패하는 시험** (`tests/graphdb-bench-load.test.ts`, 가짜 시계·가짜 감지기)
  - `loadLoop sleeps the rest of the frame`: 감지 30밀리초, frameMs 100 → 장 사이 쉼이 70.
  - `loadLoop does not sleep when a frame is slow`: 감지 150밀리초 → 쉼 0, 1초에 장 6~7장.
  - `loadLoop reports ready after the first frame and per-second lines`.
  - `loadControl writes load.jsonl and stops the container even if logs fail`.
  - `report shows load line when load.jsonl exists`.
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현.**
- [ ] **Step 4: 시험 통과** + 실제 확인: Task 3 이미지로 `docker compose … up -d load` 후 30초 `docker logs gb-load`에 초당 줄이 나오고, `docker stats --no-stream gb-load`의 CPU가 0%가 아니다. 결과(초당 장 수, 장당 시간, 관절 장 수, CPU)를 보고서 파일에 적는다.
- [ ] **Step 5: 커밋** — `feat(graphdb-bench): YOLO load container program and start/stop around timing`

### Task 5: 실행 계획 보기, 종합 보고서, 실행 순서

**Files:**
- Create: `scripts/graphdb-bench/explain.ts`, `scripts/graphdb-bench/summary.ts`, `scripts/graphdb-bench/docker/run-v2.sh`
- Test: `tests/graphdb-bench-summary.test.ts`

**Interfaces:**
- Consumes: 실행 폴더 파일(`samples.jsonl`, `run-meta.json`, `resources.json`, `same-answer.json`, `load.jsonl`), `summarize`, 저장소 `queryText`, `pickParams`.
- Produces:
  - `explain.ts`: `--gen <생성 폴더> --out <실행 폴더> [--months 12]` — 이미 넣어 둔 저장소(SQLite 파일은 실행 폴더, Neo4j는 지금 든 것)에 질문마다 첫 시작점으로 SQLite는 `EXPLAIN QUERY PLAN <질문 글>`, Neo4j는 `PROFILE <질문 글>`(연산자 이름·행 수·db hits 표)을 돌려 `plans.md`에 쓴다. 다시 넣지 않는다.
  - `summary.ts`: `buildSummary(runs: { name: string; dir: string }[]): string`, CLI `--runs 이름=폴더,… --out <파일>` — 한 장에:
    1. 조건(Docker CPU·메모리, 이미지, 「이 노트북 숫자는 실제 서버 숫자가 아니다」).
    2. 빈 질문 가운데 값(저장소마다, 실행마다).
    3. 씨앗별 12달 가운데 값(질문 × 저장소, 씨앗 1·2·3)과 흔들린 폭(가장 큰 값 ÷ 가장 작은 값).
    4. 낮 질문(A·B·H) 한가할 때 vs YOLO 돌 때(가운데 값, 느린 쪽 5%, 예산 안 비율, 부하의 초당 장 수).
    5. Neo4j 메모리 내려 보기(설정마다 8개 질문 가운데 값, 첫 설정 대비 몇 배).
    6. 메모리(같은 자) 표.
    각 표는 해당 실행이 없으면 「재지 않음」.
  - `run-v2.sh`: 순서대로(각 단계 실행 폴더 이름 `runs/graphdb/<날짜>-v2-<이름>`, 볼륨 안 `/work/...`): 이미지 빌드 → compose up → 씨앗 1·2·3 생성 → 씨앗 1 한가 전체(3·6·9·12달, `--neo4j-fresh`) → explain → 씨앗 2·3 12달 → 씨앗 1 12달 YOLO(`--load --qs A,B,H`) → Neo4j 설정 셋(설정마다 compose로 neo4j를 다시 만들고 `--stores neo4j --months 12 --neo4j-fresh`) → 본 설정으로 되돌리기 → 종합 보고서 → 실행 폴더를 볼륨에서 호스트 `runs/graphdb/`로 복사(`docker cp`). 단계 이름을 인자로 받아 한 단계만 돌릴 수 있다.
- [ ] **Step 1: 실패하는 시험** — 가짜 실행 폴더 넷(씨앗 1 한가, 씨앗 2, 씨앗 3, YOLO)과 Neo4j 설정 셋으로 `buildSummary`: 씨앗 표에 A의 세 값과 `×`폭, 한가/YOLO 표에 A·B·H만, 설정 표에 첫 설정 대비 배수, 빈 실행은 「재지 않음」.
- [ ] **Step 2: 실패 확인.**
- [ ] **Step 3: 구현.** `run-v2.sh`는 `bash -n`으로 문법만 확인한다.
- [ ] **Step 4: 시험 통과**, tsc 22개.
- [ ] **Step 5: 커밋** — `feat(graphdb-bench): query plans, multi-run summary and the v2 run script`

---

## 측정 (작업 1~5와 최종 검사 뒤, 계획서 2판 4~5절)

작업이 아니라 실행이다. 순서는 `run-v2.sh`. 질문 다듬기(5절 3)는 씨앗 1 한가 12달 결과와 `plans.md`를 본 뒤에 하고, 고쳐 쓴 질문은 다시 같은 답 검사를 통과해야 하며 시도는 모두 `decisions.md`에 남긴다. 고쳐 쓴 질문이 있으면 그 질문이 쓰인 측정을 다시 한다.
