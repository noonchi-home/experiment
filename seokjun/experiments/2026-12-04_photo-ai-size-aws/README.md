# Can Qwen3.5-35B-A3B replace Qwen3.5-9B as the photo model? (2026-12-04)

**Short report: [report.pdf](report.pdf)** (3 pages, LaTeX source `report.tex`) · Photo stage of the [judge-size study](../2026-12-03_judge-model-size-aws/)

The robot's photo model answers one numbered scene graph per photo. With Qwen3.5-9B it needed 7.2 s per photo, far more than the 2-second photo interval. We ran the same five home videos three times with Qwen3.5-35B-A3B (FP8) as the photo model on one AWS L40S GPU and compared speed and keyword accuracy with the 9B runs of 12-03.

## Why I ran this experiment

With Qwen3.5-9B the photo model needed 7.2 s per photo, far longer than the 2-second photo interval. Does the larger Qwen3.5-35B-A3B, which also served as a judge, make the photo stage faster or more accurate, so that one model could serve both stages?

## What I did

### Setup

- **Same for both:** five home videos slowed 1.5×, a photo every 2 s, thinking off, YOLO26s-seg and YOLO26n-pose on the server CPU, same code (`noonchi` branch `exp/kw-numbered`, commit `8d7f73e6`, now in this repository as `5648694` under [`2026-12-03_video-to-fsm-end-to-end/code/app/`](../2026-12-03_video-to-fsm-end-to-end/code/app/)), three runs per video.
- **Different:** the photo model and its GPU memory share. 9B (BF16) used 55% of the GPU while Qwen3.5-4B sat idle; 35B-A3B (FP8) ran alone with 92%. 9B ran on 12-03, 35B-A3B on 12-04, so the speed ratio is not a pure model comparison.
- **Scoring:** [plan.md](notes/plan.md), written before the 35B-A3B run. For four kinds of line, the time span the line was present is compared with the author-checked answer timeline (±3 s margin).

## Results

**35B-A3B answers 1.8× faster. Keyword accuracy is similar, with small differences in its favour that could be chance.**

| Photo model | Time per photo, median | 95% | Slowest | Photos dropped (malformed answer twice) | Retries |
|---|---|---|---|---|---|
| Qwen3.5-9B | 7.18 s | 14.05 s | 17.17 s | 22 of 828 (2.7%) | 117 |
| **Qwen3.5-35B-A3B** | **4.02 s** | **8.21 s** | **11.81 s** | **10 of 871 (1.1%)** | **57** |

*Retries* are photos asked again after a malformed answer. Calls cut off when a run ended (78 for 9B, 40 for 35B-A3B) are not counted. An earlier version of this table counted them (195 and 97) by mistake.

| Line | Episodes | 9B caught (runs 1 / 2 / 3) | 35B-A3B caught |
|---|---|---|---|
| Sitting | 6 | 6 / 6 / 6 | 6 / 6 / 6 |
| Drinking | 5 | 3 / 2 / 4 | **4 / 3 / 5** |
| Cup in sink | 4 | 0 / 0 / 2 | **2 / 1 / 3** |
| Person out of view | 10 | 7 / 7 / 7 | 7 / 7 / 7 |

- **Speed is the clear result.** Every video was faster; YOLO on the CPU stays at 0.33 s.
- **Accuracy differences are small.** With 4–10 episodes per line, 35B-A3B's lead on *drinking* and *cup in sink* cannot be told from chance.
- **Cup in sink is decided at the very end.** Both models set the cup's place to `in_sink` only at the last photos, because the cup is in the sink for only the last 4 seconds of the original video.
- **One scoring rule was changed after the first results.** *Cup in sink* was first scored from the judgment text and gave 0 for both models, because the judgment-text code never writes an object's place except "in hand". It is now scored from the recorded place value. The change and the earlier numbers are in [plan.md](notes/plan.md).

### Time and cost

| | Time | Estimated cost |
|---|---|---|
| Warm-up run and three runs of the 35B-A3B photo stage (16:55–17:29 UTC) | 34 min | $1.5 |
| Model server on, from its start to the results download (16:52–17:37 UTC) | 44 min | $2.0 |

Cost = hours × $2.7565 per hour (AWS on-demand price list for `g6e.2xlarge`, Seoul, checked 2026-12-04). It is an estimate, not read from the bill, and leaves out disk and data transfer.

### Limitations

- Few episodes, one person, five videos.
- GPU share and run day differ between the two models.
- The judge was not re-run on 35B-A3B's own judgment text, so "one model for both stages" is untested.

## How to rerun

Rebuild the tables: `python code/scripts/score_photo.py <output folder> 9B=../2026-12-03_judge-model-size-aws/runs/kw 35B-A3B=runs/kw35`.

## Files

| File | Contents |
|---|---|
| `report.pdf`, `report.tex` | Short report |
| `notes/plan.md` | Scoring rules fixed before the run, and the two changes made afterwards (Korean) |
| `runs/tables/` | Table 1 (speed) and Table 2 (accuracy) as CSV |
| `runs/kw35/r<1-3>/<video>/` | Every YOLO and photo-model call with timing (`raw.jsonl`), keyword lines, world-state record, GPU log |
| `runs/warmup35/` | The discarded warm-up run |
| `code/scripts/` | `score_photo.py` (scoring and tables), `server/` (run scripts) |
| `runs/run.json` | Models, settings, code commit |
| `README.ko.md` | Korean summary |

No video frames or photos are included: the videos show a team member's face. Model keys were read from files on the server and appear in no file here.
