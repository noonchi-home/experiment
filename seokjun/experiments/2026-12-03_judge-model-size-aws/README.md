# Can a smaller judge model replace Qwen3.5-27B? (2026-12-03)

**Report: [report.pdf](report.pdf)** (4 pages, LaTeX source `report.tex`)

The robot's judge reads a short text of scene-graph lines every 2 seconds and decides the person's state (for example *drinking ongoing* or *drinking done*). It runs on Qwen3.5-27B today. We tested three alternatives on one AWS L40S GPU using the same exam: 199 decision points from five home videos, three runs per model.

## Why I ran this experiment

The robot's judge runs on Qwen3.5-27B. Can a smaller or sparser Qwen3.5 model do the same job, and how much time does it save on the GPU the robot will actually use?

## What I did

### Setup

- **Pipeline:** video frame every 2 s → YOLO26s-seg + YOLO26n-pose (CPU) → photo model Qwen3.5-9B (numbered scene-graph answer) → judgment text → judge → state and trigger.
- **Hardware:** AWS `g6e.2xlarge` with an NVIDIA L40S (46 GB), Seoul region. vLLM 0.17.0 ran on the same machine, so no network time is included.
- **Judges:** 27B and 35B-A3B in FP8, each alone on the GPU. 9B and 4B unquantized, loaded together and asked one at a time.
- **Judge settings:** thinking off, temperature 0, 600 s time limit. The first 5 questions after loading are discarded as warm-up.
- **Closed loop:** as on the robot, the judge sees its own previous state, never the reference answer.
- **Videos:** five home videos of one person, slowed 1.5×. The photo stage ran three times; run 1 is the exam.
- **Scoring:** 180 drinking decision points with 10 drinking episodes. An episode counts as caught if the judge names its state at least once before the next episode starts; a late answer is still correct. Judge time is measured separately.

## Results

**Qwen3.5-35B-A3B (FP8) can replace 27B. It judges 4.7× faster and is at least as accurate.**

| Judge | Weights | Episodes caught (/10) | Correct (/180) | False alarms | Answer failures | Judge time median | 95% |
|---|---|---|---|---|---|---|---|
| Qwen3.5-27B | FP8 | 4 | 132 (73.3%) | **24** | **0** | 6.22 s | 8.07 s |
| **Qwen3.5-35B-A3B** | FP8 | 6 | **134 (74.4%)** | 32 | 1 | **1.31 s** | **1.74 s** |
| Qwen3.5-9B | BF16 | **7** | 129 (71.7%) | 34 | 3 | 2.44 s | 3.50 s |
| Qwen3.5-4B | BF16 | 6 | 128 (71.1%) | 43 | 1 | 1.42 s | 1.89 s |
| Always *unknown* | — | 0 | 123 (68.3%) | 0 | 0 | — | — |

- **35B-A3B keeps up with the camera.** Its 95th-percentile judge time is 1.74 s, inside the 2-second photo interval. 27B needs 8.07 s, so its decisions arrive about four photos late.
- **35B-A3B is not less accurate.** It got 2 more decision points right than 27B and caught 2 more drinking episodes.
- **Smaller judges say "drinking" more readily.** They catch more episodes but raise more false alarms: 27B 24, 4B 43.
- **27B never caught a drinking act while it was happening** (0 of 5 *ongoing* episodes). Every smaller judge caught 2–3 of them.
- **The photo stage, not the judge, is now the bottleneck.** Per photo, the photo model Qwen3.5-9B takes 7.2 s (median), the judge 1.3–6.2 s, and YOLO on the CPU 0.33 s.
- **Three episodes were missed by all four judges.** Because every model missed them, the problem lies in the judgment text, which arrives late, and not in the judge.
- **Every run gave identical answers.** All three runs of each model matched (temperature 0), and median times differed by at most 0.01 s.

![Speed and accuracy](figures/fig1-speed-accuracy.png)

### Time and cost

| | Time | Estimated cost |
|---|---|---|
| Photo stage: two warm-up runs (5.8 min) and 15 runs (31.9 min) | 38 min | $1.7 |
| Judge stage: answering the exam, 12 runs (27B 63.8, 35B-A3B 14.4, 9B 28.5, 4B 15.6 min) | 122 min | $5.6 |
| Judge stage on the clock, with model changes and warm-up questions | 139 min | $6.4 |
| **Test run in total** (12:58–15:58 UTC) | **3.0 h** | **$8.2** |
| Server on, from launch to the first results download (11:44–16:16 UTC) | 4.5 h | $12.5 |

Cost = hours × $2.7565 per hour (AWS on-demand price list for `g6e.2xlarge`, Seoul, checked 2026-12-04). It is an estimate, not read from the bill, and leaves out disk and data transfer. In `runs/tables/table3-photo-stage-time.csv` the retry column now counts only photos asked again after a malformed answer (117 for the 15 runs); an earlier version also counted 78 calls cut off when a run ended.

### Limitations

- Differences between models are small: at most 6 of 180 decision points and 3 of 10 episodes.
- Temperature 0 gives one sample per question. The live server uses 0.3.
- One person and five videos.
- Judge time was measured with the judge alone on the GPU. On the robot it shares the GPU with the photo model.

## How to rerun

Code: `judge-closed.ts` runs inside the `noonchi` repository (branch `exp/judge-model-size`, commit `482970aa`). The 128 commits of that branch (12-03 to 12-05) are now in this repository with their original dates, and `482970aa` is `e1152e2`. The app files they changed are in [`code/app/`](code/app/) and the planning notes in [`notes/`](notes/); the later history of `judge-closed.ts`, `build_exam.py` and the server scripts is in [`2026-12-04_photo-interval-window-aws/code/scripts/`](../2026-12-04_photo-interval-window-aws/code/scripts/). The photo stage ran on branch `exp/kw-numbered` (commit `8d7f73e6`); that commit is now in this repository as `5648694` under [`2026-12-03_video-to-fsm-end-to-end/code/app/`](../2026-12-03_video-to-fsm-end-to-end/code/app/).

Rebuild the tables and figures: `python code/scripts/aws_tables.py runs <output folder>`.

## Files

| File | Contents |
|---|---|
| `report.pdf`, `report.tex` | The report |
| `runs/tables/` | Table 1 (judges), Table 2 (each episode), Table 3 (photo-stage time per video) as CSV |
| `figures/` | Speed–accuracy, judge-time distribution, photo-stage time, episodes caught (Korean labels) |
| `runs/judge/` | `exam.json` (199 questions), every judge answer per run (`<model>-r<1-3>.jsonl`, with raw model output and time), warm-up answers, GPU logs |
| `runs/kw/r<1-3>/<video>/` | Photo stage: `raw.jsonl` (every YOLO and photo-model call with timing), keyword lines, World State, GPU log |
| `runs/warmup/` | Two warm-up runs of the photo stage. The first failed while the photo model was still loading and was discarded. |
| `code/scripts/` | `build_exam.py` (exam from the photo-stage output), `judge-closed.ts` (closed-loop judge), `aws_tables.py` (scoring, tables and figures), `server/` (run order and run scripts) |
| `runs/run.json` | Models, settings, code commits and cost |
| `notes/plan.md`, `notes/decisions.md` | The plan reviewed before the run, and every decision with its reason |
| `notes/aws-round1/` | The first write-up of these results, with its own report and tables (`표3-사진AI-YOLO-시간.csv` = table 3, photo model and YOLO time) |
| `notes/answer-fsm.json`, `notes/gt-spans.json` | Answer FSMs and answer state spans used by the exam |

No video frames or photos are included: the videos show a team member's face. Model keys were read from files on the server and appear in no file here.
