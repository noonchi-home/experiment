# Graph DB comparison, version 2: measured results (2026-12-03)

The raw measurement records (one timed line per question) are not in the repository. Below is the summary report written by the measuring code, copied as is, with sections 7 and 8 added.

## 1. Conditions

- Docker: 8 CPUs, 7.6 GiB memory, server 29.4.3. The measuring code ran inside a container.
- Images: measuring container `node:22.15.0-bookworm-slim` (the same as the robot server image), Neo4j `neo4j:5.26`.
- Records: generated records, 365 days, 729,622 lines. 20 start points, 20 warm-up runs, 200 runs, 3 rounds.
- **These laptop numbers are not real server numbers.** They compare the stores on the same laptop and are only for comparing them with each other.

## 2. Empty-question median (ms, 12 months): measured after the questions (in brackets = measured before the questions)

| Run | A (events table) | B (SQLite graph) | C (Neo4j) |
|---|---|---|---|
| seed1 | 0.003 (before 0.002) | 0.004 (before 0.004) | 2.53 (before 13.8) |
| seed2 | 0.002 (before 0.002) | 0.002 (before 0.002) | 2.10 (before 8.17) |
| seed3 | 0.001 (before 0.001) | 0.002 (before 0.002) | 1.35 (before 5.24) |
| yolo | 0.003 (before 0.003) | 0.003 (before 0.003) | 1.83 (before 9.29) |

## 3. 12-month median per seed (ms) — seed 1 / 2 / 3, spread = largest ÷ smallest

| Question | A (events table) | B (SQLite graph) | C (Neo4j) |
|---|---|---|---|
| A one cell | 0.019 / 0.015 / 0.009 (×2.1) | 0.027 / 0.014 / 0.012 (×2.3) | 9.69 / 8.61 / 5.43 (×1.8) |
| B nested cells | 0.044 / 0.037 / 0.025 (×1.7) | 0.106 / 0.045 / 0.062 (×2.4) | 9.97 / 9.31 / 5.12 (×1.9) |
| C count linked activities | 0.337 / 0.279 / 0.221 (×1.5) | 0.519 / 0.280 / 0.385 (×1.9) | 14.2 / 9.77 / 7.87 (×1.8) |
| D time away | 5.14 / 3.57 / 3.12 (×1.6) | 4.49 / 1.64 / 4.84 (×2.9) | 13.6 / 12.1 / 10.9 (×1.2) |
| E missed help | 5.01 / 4.10 / 4.41 (×1.2) | 58.6 / 17.1 / 19.5 (×3.4) | 57.4 / 29.2 / 21.6 (×2.7) |
| F trigger check | 195 / 166 / 138 (×1.4) | 280 / 86.4 / 96.2 (×3.2) | 266 / 125 / 99.7 (×2.7) |
| G trace "why" | 4.08 / 4.21 / 3.98 (×1.1) | 18.5 / 4.76 / 4.58 (×4.0) | 6.80 / 6.59 / 4.41 (×1.5) |
| H objects together | 3.42 / 1.82 / 3.03 (×1.9) | 13.4 / 2.20 / 2.98 (×6.1) | 15.6 / 10.6 / 7.50 (×2.1) |

## 4. Day questions (A, B, H): idle vs while YOLO runs (median / slowest 5%, share within budget)

| Question | Condition | A (events table) | B (SQLite graph) | C (Neo4j) |
|---|---|---|---|---|
| A | idle | 0.019 / 0.048, 100.0% | 0.027 / 0.060, 100.0% | 9.69 / 20.8, 100.0% |
| A | YOLO | 0.017 / 0.030, 100.0% | 0.021 / 0.032, 100.0% | 10.3 / 36.4, 99.0% |
| B | idle | 0.044 / 0.089, 100.0% | 0.106 / 0.477, 100.0% | 9.97 / 22.5, 100.0% |
| B | YOLO | 0.040 / 0.080, 100.0% | 0.066 / 0.246, 100.0% | 7.99 / 25.1, 99.8% |
| H | idle | 3.42 / 14.3, 100.0% | 13.4 / 427, 62.5% | 15.6 / 47.4, 95.7% |
| H | YOLO | 5.86 / 18.7, 100.0% | 4.51 / 245, 74.3% | 17.4 / 47.5, 95.7% |

- Load: 2 photos per second (median), 430 ms per photo (median), CPU 684% (median; 100% = one core).

## 5. Lowering Neo4j memory (median ms of the 8 questions, in brackets = times the first setting)

- Not measured

## 6. Memory (same ruler: program (v2 anon, v1 rss) and file cache (v2 file, v1 cache) from the container's cgroup memory.stat, MiB = 2^20 bytes. Neo4j's file cache counts only what was first read after the container was last restarted)

| Run | Store | Memory |
|---|---|---|
| seed1 | A (events table) | program 19.7 · file cache 201.5 (minus the empty container: 9.0 · 201.2) [cgroup v1] |
| seed1 | B (SQLite graph) | program 15.2 · file cache 334.4 (minus the empty container: 4.5 · 334.1) [cgroup v1] |
| seed1 | C (Neo4j) | program 2748.5 · file cache 56.2 [cgroup v1] |

## 7. Question code length (code-length.json of the seed 1 run, sum of the 8 questions)

| Store | Lines | Characters |
|---|---|---|
| A (events table) | 188 | 8,062 |
| B (SQLite graph) | 158 | 7,442 |
| C (Neo4j) | 111 | 4,325 |

## 8. Cautions when reading

- Seeds 1 and 2 were measured while the laptop was short of memory. Swap-ins during measuring: seed 1 128 pages, seed 2 8,924 pages, seed 3 41 pages, the YOLO run 29 pages. This may be why seeds 1 and 2 are larger than seed 3. Of the three, seed 3 is the cleanest.
- For the same reason, seed 1's insert times were also off. Inserting 12 months into A took 14.8 s in the trial run and 41.1 s in the main run.
- Lowering Neo4j memory was not measured (decided).
- AI-written questions (paid) were not done yet.
- The verdict criteria (what result would justify using a graph DB) were not decided yet.
