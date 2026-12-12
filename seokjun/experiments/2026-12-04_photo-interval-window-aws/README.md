# How often should the robot take photos, and how many should the judge read? (2026-12-04)

**Report: [report.pdf](report.pdf)** (6 pages, LaTeX source `report.tex`) · Follows the [judge-size study](../2026-12-03_judge-model-size-aws/) and the [photo-model study](../2026-12-04_photo-ai-size-aws/)

The robot takes a photo every *T* seconds; a photo model turns each photo into keywords; code writes the keywords of the last *N* photos into a judgment text; the judge reads that text every 2 s. Today *T* = 2 s and *N* = 5. With Qwen3.5-35B-A3B (FP8) as both photo model and judge on one L40S GPU, we tried 4 intervals × 5 numbers of photos (20 cells) on five home videos at original speed.

## Why I ran this experiment

The photo interval *T* and the number of photos *N* the judge reads were chosen by hand (2 s and 5 photos). Which values give the most correct answers at a speed the hardware can keep up with? Too long an interval may miss a short act; too short an interval may overload the photo model. Too few photos may drop evidence; too many make the text long.

## What I did

### Setup

- **Pipeline:** video → YOLO26s-seg + YOLO26n-pose (CPU) → photo model (one photo per call, no re-ask when the answer is malformed, answers later than 10 s dropped) → World State (a value must appear twice in a row) → judgment text of the last *N* photos → judge every 2 s.
- **Cells:** interval 2, 1.5, 1, 0.5 s (real interval about 0.07 s longer) × *N* = 3, 5, 8, 12, 20. The photo stage ran once per interval and run; the text was rebuilt for each *N* from the same records. Round 1 solved all 20 cells once; the five best by episodes caught were solved in runs 2 and 3.
- **Exam:** 134 decision points with 12 episodes (10 drinking, 2 TV). TV on/off comes from the appliance signal. After a drinking episode, "unknown" is also correct.
- **Choice rule:** fixed before the run in [plan.md](notes/plan.md) (Korean). One limit was changed after round 1 (all dropped photos → timeouts only), with the before and after numbers at the end of `notes/plan.md` and in the report. The result is the same under both.

## Results

**No cell was better than the current setting (2 s, 5 photos), and we cannot show that it is the best either.**

| Real interval | Photos timed out (no answer in 10 s) | Photo model time per photo, median |
|---|---|---|
| 2.07 s | 1.2% | 3.91 s |
| 1.57 s | 5.0% | 4.40 s |
| 1.07 s | **19.6%** | 6.09 s |
| 0.57 s | **52.8%** | 8.04 s |

- **Intervals of 1 s or shorter do not work on one GPU with this model.** The photo model needs about 4 s per photo, so photos queue up and are dropped.
- **The number of photos (3–20) made no clear difference.** For the five cells repeated three times, the mean number of episodes caught (of 12) was 6.7–8.0 and every run-to-run range overlaps (5–10).
- **A longer text slows the judge only a little:** 1.42 s (median) for 6 lines, 1.61 s for 16.5 lines, alone on the GPU, about 0.02 s per line.
- **Both stages on one GPU is too much:** with the photo model running, the judge needed 2.2–2.4 s per question (the call interval is 2 s) and 7–14% of the photos timed out instead of 1.2%. (The judge answered back to back here, so the robot's real load is lower.)
- **Always answering "unknown" gets 117 of 134 decision points right.** The cells got 98–118, so we rank by episodes caught and false alarms instead.

![The 20 cells](figures/fig1-grid.png)

| Cell (3 runs) | Episodes caught (of 12) | False alarms | Judge median / 95% (alone) |
|---|---|---|---|
| 2.07 s × 5 (current) | 7.3 (6–9) | 14.3 (11–16) | 1.49 / 1.92 s |
| 2.07 s × 8 | 8.0 (7–9) | 13.0 (10–17) | 1.55 / 2.12 s |
| 2.07 s × 20 | 8.0 (7–10) | 14.7 (11–19) | 1.61 / 2.18 s |
| 1.57 s × 3 | 8.0 (7–9) | 19.3 (17–21) | 1.42 / 1.96 s |
| 1.57 s × 12 | 6.7 (5–8) | 10.0 (9–11) | 1.57 / 2.08 s |

### Time and cost

| | Time | Estimated cost |
|---|---|---|
| Photo stage: 4 intervals × 3 runs × 5 videos (19:56–21:08 UTC) | 73 min | $3.3 |
| Judge, 20 cells, four at a time (21:10–21:42) | 32 min | $1.5 |
| Judge, 10 cell-runs one at a time (21:44–22:22) | 38 min | $1.7 |
| Photo model and judge together, 2 cells (22:22–22:35) | 12 min | $0.6 |
| **Test run in total** | **2.65 h** | **$7.3** |
| Server on for this study (19:45–22:36) | 2.85 h | $7.9 |

Cost = hours × $2.7565 per hour (AWS on-demand price list for `g6e.2xlarge`, Seoul, checked 2026-12-04). It is an estimate, not read from the bill, and leaves out disk and data transfer. The server had been on for 10.9 h since its launch (about $30); the rest was setup and idle time between the three studies.

### Follow-up: whitespace-free photo answers (4 December, UTC)

The model server was restarted with whitespace forbidden in JSON answers (`--structured-outputs-config '{"backend":"xgrammar","disable_any_whitespace":true}'`). Photo model and judge ran together, the judge on a 2-second clock as on the robot; one run per setting. Plan: [plan-compact.md](notes/plan-compact.md) (Korean).

| Interval | Whitespace | Photo median | Photo tokens | Photos timed out | Judge median | Judge over 2 s |
|---|---|---|---|---|---|---|
| 2 s | off | 5.05 s | 252 | 10.0% | 2.19 s | 73% |
| 2 s | **on** | **4.07 s** | 223 | **5.3%** | 2.19 s | 68% |
| 1.5 s | off | 6.12 s | 270 | 16.3% | 2.48 s | 74% |
| 1.5 s | **on** | **4.56 s** | 223 | **11.9%** | 2.25 s | 68% |

Photos got 19–25% faster and timeouts fell, but the judge stayed at 2.19 s and fell 47–114 s behind its clock by the end of a run. Answers shrank less than the 161 tokens expected. No malformed answers. Measured runs 31 min (≈ $1.4); the server was stopped at 03:12 UTC after 15.5 h on in total (≈ $42.6).

### Limitations

- 12 episodes, one person, five videos; one run varies by about ±2 episodes.
- Only five cells were repeated; the other 15 are single runs.
- The judge read fixed exams built from the photo-stage records. The two stages shared the GPU only in two checks (one run each).
- Photo model times are cut at 10 s, so they are underestimated at 1 s and 0.5 s.
- One rule was changed after round 1 (see Setup).

## How to rerun

Code: the photo stage ran on branch `exp/kw-numbered` (commit `e23aa86a`) and the judge on `exp/judge-model-size` (commit `bf3d922a`) of the `noonchi` repository. The photo-stage commit is now in this repository as `8f68474` under [`2026-12-03_video-to-fsm-end-to-end/code/app/`](../2026-12-03_video-to-fsm-end-to-end/code/app/). The judge commit is now in this repository as `a764fa7`; the history of the scripts in [`code/scripts/`](code/scripts/) comes with it.

Rebuild the tables and figures: `python code/scripts/score_cells.py runs <output folder>` (the experiment folder holds `kw/` and `cells/`; here `runs/`), then `python code/scripts/make_figures_interval.py <output folder> <figure folder>`.

## Files

| File | Contents |
|---|---|
| `report.pdf`, `report.tex` | The report |
| `notes/plan.md` | Plan, scoring and choice rules fixed before the run, and the change made afterwards (Korean) |
| `notes/plan-compact.md` | Plan of the whitespace follow-up, fixed before its run (Korean) |
| `runs/tables/` | Table 1 (photo stage by interval), Table 2 (all 20 cells), Table 4 (photo model and judge together), Table 5 (whitespace follow-up) as CSV; the choice results (`selection-*.md`) |
| `figures/` | Cell grid, photo stage, judge time against text length, three-run ranges |
| `runs/kw/i<interval>/r<1-3>/<video>/` | Photo stage: `raw.jsonl` (every YOLO and photo-model call with timing), keyword lines, World State, GPU log |
| `runs/cells/i<interval>/n<N>/r<run>/` | The exam (`exam.json`), every judge answer with time (`judge.jsonl`), log; `sequential.flag` marks runs measured with one cell at a time |
| `runs/live/` | The two checks with photo model and judge at the same time |
| `runs/compact/` | Follow-up: photo stage (`photo/<off|on|on2>/i<interval>/`), judge answers on the 2-second clock (`judge/…/judge.jsonl`, with `lagMs`), warm-up, logs; `on/i2000` is the warm-up-affected run, `on2/i2000` its repeat |
| `code/scripts/` | Cell maker, exam maker, judge runner, scoring, figures, table maker, server run scripts |
| `runs/run.json` | Models, settings, code commits, time and cost |
| `README.ko.md` | Korean summary |

No video frames or photos are included: the videos show a team member's face. Model keys were read from files on the server and appear in no file here.
