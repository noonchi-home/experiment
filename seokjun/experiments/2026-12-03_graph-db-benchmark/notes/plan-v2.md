# Graph DB comparison — remeasuring plan (version 2)

Written: 2026-12-03 · Status: **approved (2026-12-03)**

## 0. Goal in one line

In the same shape as real operation (a NOONCHI container and a Neo4j container side by side on one Linux server), measure **what gets better and what is given up when records move from SQLite, as now, into an extra Neo4j container**.

## 1. Real operation (evidence)

| What | Real | Evidence |
|---|---|---|
| Server | one AWS EC2 g6e.2xlarge: 8 CPUs, 64 GiB memory, L40S 48 GB GPU | implementation spec section 20.6, robot repository `docs/deploy.md` |
| CPU work | the whole NOONCHI server (the object detector YOLO also runs on the CPU inside Docker, PAM decisions, nightly reflection) | implementation spec section 20.6, robot repository `deploy/Dockerfile` |
| When YOLO runs | only while phone frames arrive. Object detection every 0.1 s, pose detection every 3 frames | robot repository `.env.example` (`ENGINE_FRAME_MS` 100, `BRAIN_POSE_EVERY` 3) |
| Nightly reflection | 23:30 every day. No decisions are called without a phone | robot repository `.env.example` (`REFLECT_AT`, `PAM_LIVE_MS`) |
| Records database | SQLite. Neo4j is not in the code yet | robot repository README line 80, search of the whole repository |

So **day questions (A, B, H, within 50 ms) must be answered while YOLO uses the CPU**, and **night questions (C–G, within 1 minute) when the CPU is idle**.

## 2. What changes from version 1

| No. | Problem in version 1 | In version 2 |
|---|---|---|
| ① | SQLite ran directly on Windows, Neo4j inside a Linux virtual machine (different conditions) | all three are measured as containers on the same Linux (Docker) |
| ② | the fixed cost of every call (the round trip) was mixed into the question time | each store's **empty question** (`SELECT 1`, `RETURN 1`) is measured first and shown separately |
| ③ | sharing the CPU with YOLO was not measured | day questions are measured both **idle** and **while the real YOLO runs** |
| ④ | memory was measured with a different ruler per store | both containers are measured with **the same ruler** (the memory Docker counts per container) |
| ⑤ | one seed (one generated year of records) | three seeds (1, 2, 3) |
| ⑥ | the question code may have been tuned to different degrees per store | tuning rules are set (section 5) and every attempt is recorded |
| ⑦ | Neo4j is killed if it takes more than 10 s to stop, which can make the disk numbers wrong | wait up to 120 s when stopping |
| ⑧ | if the AI test stops midway, the report loses its AI column | the report reads the intermediate record file (`ai.jsonl`) directly |

## 3. Where it is measured (this laptop)

- This laptop: 8 logical CPU cores, 15.7 GiB memory. The Linux virtual machine Docker uses: 8 CPUs, about 7.6 GiB memory.
- The three containers run on the same Docker network.

| Container | What | Counterpart in real operation |
|---|---|---|
| measuring container | Node 22 (the same base as the robot server image, `node:22.15.0-bookworm-slim`) + measuring code + SQLite stores A and B | the NOONCHI server container |
| Neo4j container | neo4j:5.26 | Neo4j in the diagram |
| load container | runs the robot repository's YOLO code as is on photos every 0.1 s (pose every 3 frames) | NOONCHI's CPU use while phone frames arrive |

- Neo4j's memory settings are set explicitly, not left at the defaults (section 5 ④).
- Other programs on the laptop are closed while measuring. The laptop's CPU use is recorded during measuring to find disturbed stretches.
- **These laptop numbers are not real server numbers.** The top of the report says so. The final numbers are measured once more later on an EC2 like the real one (with separate approval).

## 4. What is measured

| What | How | Periods and seeds |
|---|---|---|
| empty-question time | each store's `SELECT 1` / `RETURN 1`, the same way as the questions (20 warm-up runs discarded, then 200, 3 rounds) | in every condition |
| question speed (idle) | as in version 1: 8 questions, 20 start points × 200 runs, 20 warm-up runs, 3 rounds reopening every time. Median and slowest-5% value | seed 1: 3, 6, 9, 12 months / seeds 2 and 3: 12 months |
| day question speed (while YOLO runs) | only A, B and H, the same way, with the load container on | seed 1: 12 months |
| same answers | as in version 1. If any answer differs, that period is not measured and the run stops | every condition |
| insert time | as in version 1 (excluding deleting old data, including preparing statistics and indexes) | seed 1: 3, 6, 9, 12 months |
| disk | as in version 1 (data files only; Neo4j starts from an empty store for each period) | seed 1: 3, 6, 9, 12 months |
| memory | for both containers, Docker's count split into "held by the program" and "file cache". An empty measuring container that opens no store is measured too | seed 1: 12 months |
| lowering Neo4j memory | measure 12-month question speed while lowering program memory and cache from (2 GiB, 1 GiB) → (1 GiB, 512 MiB) → (512 MiB, 256 MiB). Find the smallest setting with no slowdown | seed 1: 12 months, Neo4j only |
| question code length | as in version 1 | — |
| AI-written questions | as in version 1 (paid, **separate approval**) | seed 1: 12 months |

How to judge the results (what result would justify using a graph DB) is decided **after seeing the results**, as in version 1.

## 5. Fairness rules

1. All three stores get the same record lines, the same start points and the same times. Nothing is precomputed and stored.
2. Time is measured from "ask" to "answer received". The empty-question time is shown separately, along with values with it subtracted.
3. Tuning the question code:
   - Before measuring, every question is looked at once per store with the plan command (SQLite `EXPLAIN QUERY PLAN`, Neo4j `PROFILE`).
   - A question whose 12-month median exceeds its time budget or is more than 10× the fastest store may be **rewritten up to 3 times** on that store. The same number of tries for every store.
   - Every attempt and its result goes into the decision log. Rewritten questions must still pass the same-answer check.
4. The main measurement uses the largest Neo4j memory setting of "lowering" in section 4, because all three containers must fit together in this laptop's Docker memory (about 7.6 GiB).

## 6. Completion conditions and how to check them

| Condition | How to check |
|---|---|
| all three stores run on the same Docker Linux | the report's conditions line prints the container images, CPUs and memory limits |
| each store has an empty-question time | the "empty question" row of the report table |
| the same-answer check passed in every period and seed | 0 different answers in the same-answer file (`same-answer.json`) |
| the load really applied in the load condition | the load container's photos per second and CPU use are recorded alongside |
| memory was measured with the same ruler | the report has the same items (held by the program, file cache) for both containers |
| 12-month results exist for three seeds | the report's per-seed table and spread |
| the question-tuning record exists | per-question, per-store attempts in the decision log |

## 7. Time (estimate)

| Work | Time |
|---|---|
| code changes and checks (three containers, empty question, load, memory ruler, fixes ⑦⑧) | subscription work, a few hours |
| question tuning | 30 min – 1 hour |
| measuring: all of seed 1 | about 80 min (version 1 estimate) |
| measuring: 12 months of seeds 2 and 3 | about 30 min each |
| measuring: day questions while YOLO runs, lowering Neo4j memory | about 40 min |
| **measuring total** | **about 3 hours** (estimate; depends on the laptop's state) |

## 8. Not yet confirmed

- Whether the robot repository's YOLO code can run on its own without the whole server. If not, write a small script that does the same detection with the same model file.
- Photos for the load: not real home photos; public data or twin screens.
- Whether the Neo4j 2 GiB / 1 GiB setting and the YOLO load fit together in this laptop's Docker memory (about 7.6 GiB).
