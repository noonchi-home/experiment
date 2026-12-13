# Graph DB Benchmark — Where Should the Robot Keep a Year of Records? (2026-12-03)

**Report: [report.pdf](report.pdf)** (3 pages)

I stored the same one-year record (365 days, 729,622 lines) in three ways and timed eight questions the robot asks about its records. On 12 months of data, the robot's current SQLite events table (store A) was the fastest on 6 of the 8 questions in the cleanest run, and it answered all three day-time questions within 50 ms every time even while YOLO was running. Neo4j (store C) held about 2.7 GiB of program memory against 15–20 MiB for the two SQLite stores, but its question code was the shortest (111 lines against 188 and 158).

All numbers come from one laptop and are meant only for comparing the three stores with each other, not as real server numbers.

## Why I ran this experiment

- The robot keeps its records (scene-graph lines, activity lines, robot actions, nightly map versions) in one SQLite table.
- I wanted to know whether moving them into a graph shape, either inside SQLite or in a separate Neo4j container, makes the robot's questions faster or easier to write, and what it costs.

## What I did

### What I compared

| Store | How the records are kept |
|---|---|
| A — events table | The robot's current SQLite table, as is |
| B — SQLite graph | The same SQLite, with a node table and an edge table |
| C — Neo4j | A Neo4j 5.26 container next to the robot container |

#### The eight questions

| Question | What it asks | Budget |
|---|---|---|
| A one cell | Where is this object right now | 50 ms (day) |
| B nested cells | Which box, drawer and room is this object in | 50 ms (day) |
| C count linked activities | How often did these activities follow each other | 1 min (night) |
| D time away | How long was the person away from their seat | 1 min (night) |
| E missed help | Which finishing steps did the person do that the robot could have done | 1 min (night) |
| F trigger check | Which map arrows fired but were followed by a different state | 1 min (night) |
| G trace "why" | Which evidence lines made this map arrow | 1 min (night) |
| H objects together | Which objects were with this object | 50 ms (day) |

Day questions must be answered while YOLO uses the CPU; night questions run when the CPU is idle.

### How I measured (version 2)

- **Records:** generated, not filmed. A simulated person with 40 activities lives one year from a correct habit map: overlapping activities, robot help, work-from-home days, trips, seasons, rain, and habits that drift over months (TV less from April, no coffee from June 10, exercise from August). A nightly rule builds the robot's map from the last 14 days. Three seeds (1, 2, 3) give three different years.
- **Same machine for all stores:** the measuring code with stores A and B, Neo4j, and a YOLO load all ran as Linux containers in one Docker network (8 CPUs, 7.6 GiB). The measuring container uses the same base image as the robot server (`node:22.15.0-bookworm-slim`).
- **Timing:** 20 start points, 20 warm-up runs, then 200 runs, repeated 3 times with the store reopened each time. An empty question (`SELECT 1` / `RETURN 1`) was timed the same way to show the fixed cost per call.
- **Same answers:** every store's answer was checked against an answer calculator that uses no store. A single different answer would stop the period.
- **Fair tuning:** before measuring, every question's plan was checked on every store. A question that was over budget or more than 10× slower than the fastest store could be rewritten up to 3 times on that store. All attempts are in `notes/decisions.md`.
- **YOLO load:** day questions A, B and H were timed again while a container ran the robot's YOLO code on photos (about 2 photos per second, 430 ms each, 684% CPU).
- **Memory:** both containers were read with the same ruler (the container's cgroup memory: program memory and file cache).

## Results

### Results (12 months)

#### Empty question (median, ms)

| Run | A — events table | B — SQLite graph | C — Neo4j |
|---|---|---|---|
| Seed 1 | 0.003 | 0.004 | 2.53 |
| Seed 2 | 0.002 | 0.002 | 2.10 |
| Seed 3 | 0.001 | 0.002 | 1.35 |

Neo4j pays about 1–3 ms per call before doing any work.

#### Question speed, seed 3 (median, ms)

Seed 3 is the cleanest run: the laptop ran short of memory during seeds 1 and 2 (see below).

| Question | A — events table | B — SQLite graph | C — Neo4j |
|---|---|---|---|
| A one cell | 0.009 | 0.012 | 5.43 |
| B nested cells | 0.025 | 0.062 | 5.12 |
| C count linked activities | 0.221 | 0.385 | 7.87 |
| D time away | 3.12 | 4.84 | 10.9 |
| E missed help | 4.41 | 19.5 | 21.6 |
| F trigger check | 138 | 96.2 | 99.7 |
| G trace "why" | 3.98 | 4.58 | 4.41 |
| H objects together | 3.03 | 2.98 | 7.50 |

Across the three seeds, the largest value divided by the smallest was 1.1–2.1 for store A, 1.9–6.1 for store B and 1.2–2.7 for Neo4j. All seeds are in `notes/result-v2.md`.

#### Day questions while YOLO runs (seed 1, median / slowest 5%, share within 50 ms)

| Question | A — events table | B — SQLite graph | C — Neo4j |
|---|---|---|---|
| A one cell | 0.017 / 0.030, 100% | 0.021 / 0.032, 100% | 10.3 / 36.4, 99.0% |
| B nested cells | 0.040 / 0.080, 100% | 0.066 / 0.246, 100% | 7.99 / 25.1, 99.8% |
| H objects together | 5.86 / 18.7, 100% | 4.51 / 245, 74.3% | 17.4 / 47.5, 95.7% |

#### Memory (seed 1, MiB)

| Store | Program | File cache |
|---|---|---|
| A — events table | 19.7 | 201.5 |
| B — SQLite graph | 15.2 | 334.4 |
| C — Neo4j | 2,748.5 | 56.2 |

#### Question code length (all eight questions)

| Store | Lines | Characters |
|---|---|---|
| A — events table | 188 | 8,062 |
| B — SQLite graph | 158 | 7,442 |
| C — Neo4j | 111 | 4,325 |

### Reading the numbers

- These are laptop numbers for comparing the stores with each other, not real server numbers.
- Seeds 1 and 2 were measured while the laptop was short of memory (pages swapped in: seed 1 128, seed 2 8,924, seed 3 41, YOLO run 29). That is likely why seeds 1 and 2 are slower than seed 3.
- The per-run timing logs (one line per timed question) were not kept from the start; `notes/result-v2.md` is the summary report the measuring code wrote.
- Not run: the Neo4j memory step-down (2 GiB → 1 GiB → 512 MiB) and the paid AI query-writing test. The code for both is included.
- The rule for "what result would justify a graph DB" was left to be decided after seeing the results.

## How to rerun

- [`code/app/`](code/app/) holds the measuring code and its tests, with their history. The first commit adds the three noonchi files this work changed (`package.json`, `package-lock.json`, `tests/helpers/jpeg.ts`) as they were at noonchi commit `86274790`; the following 41 commits (all 12-03) are the original work, moved here with their original dates.
- To rerun: check out noonchi at `86274790`, copy `code/app/` over it, then follow `scripts/graphdb-bench/docker/README.md`. The whole version-2 sequence is `bash scripts/graphdb-bench/docker/run-v2.sh all`. It needs the YOLO model folder in the `GRAPHDB_BENCH_MODELS` environment variable.

## Files

| Folder / file | Contents |
|---|---|
| `report.tex`, `report.pdf` | Report source and PDF |
| `code/make_report_figures.py`, `figures/report_medians.pdf` | Draws the report figure from `notes/result-v2.md` |
| `notes/result-v2.md` | Version-2 summary report (conditions, empty question, all seeds, YOLO load, memory, code length) |
| `notes/decisions.md` | Every design decision, query-tuning attempt and fix, in order |
| `notes/plan.md`, `notes/plan-v2.md`, `notes/plan-v2-impl.md` | The first plan, the version-2 plan and its build order |
| `code/app/scripts/graphdb-bench/` | Record generator, the three stores, questions, answer calculator, measuring, report, Docker files |
| `code/app/tests/` | Tests for the generator, stores, answers, measuring and report |

The notes are translations of the working notes; Korean report strings produced by the code are quoted with their meaning.
