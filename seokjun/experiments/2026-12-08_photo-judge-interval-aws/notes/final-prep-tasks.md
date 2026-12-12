# Preparation before the final interval experiment: task list

Goal: an experiment to find the best photo interval and decision interval when the photo AI (objects YOLO, body points RTMW, gaze Gaze-LLE) and the judge AI (Qwen3.5-35B-A3B, given the person-state FSM) share one GPU. Tasks 1–17 run automatically to the end, task 18 after approval. Order (changed 12-08): task 17, uploading, comes before tasks 14–16.

| No. | Task | Status |
|---|---|---|
| 1 | Rewrite the 506 earlier commits (messages as "type: what — why", private remarks in content as neutral sentences, same count) | done — test video names and times also removed from 37 titles (decisions.md) |
| 2 | Target score document (keyword lines and false lines, judge AI signals and fakes, same result 3 times) | done (`target-scores.md`) |
| 3 | Fix the 4 videos (kw-water2, kw-tv, kw-reenter, kw-s3) | done (`target-scores.md`) |
| 4 | Fix kw-s3 keyword errors (false TV line at 101 s, broken sofa sitting, camera field-of-view rule) | done — two fixes to looking at; sofa sitting and the remote left as limits of the camera path and YOLO (decisions.md) |
| 5 | Switch the line on/off rule from "5 photos" to "seconds" | done |
| 6 | Remake and score the four videos | done (runtime/pilot-out/prep-r5) |
| 7 | (If needed) rerun only the photo AI on the GPU | not done — no fix changes the photo AI results |
| 8 | Let the judge AI name several changes at once | done — set to several (decisions.md), one signal answer corrected |
| 9 | Reduce the judge AI's format mistakes (empty reason field) | done — copying basis lines gives 0 format failures |
| 10 | Repeat the judge AI test (answer lines and our keywords × 4 videos × 3 runs) until the targets | done — answer keywords beat the targets in all 3 runs; our keywords "fall short" with 2.2 fakes per minute (three keyword fixes + kw-tv camera path corrected, 58/64 and 11 fakes in all 3 runs, decisions.md) |
| 11 | Turn the fixed judge AI into a patch for the app | done (pilot/judge-app.patch) |
| 12 | Make the interval experiment code also measure accuracy | done (pilot/accuracy.py), GPU check in task 15 |
| 13 | Set the condition table, repeats, time and cost (stop above $25) | done (interval-conditions.md: 19 conditions, 1 GPU run + 2 repeat checks, 3 re-asks, about 3 hours and $15) |
| 14 | Runbook and how to watch | done (interval-run/RUNBOOK.md: upload, server prep, running conditions, watching, accuracy, GPU answer comparison) |
| 15 | Short GPU trial (about 15 min, $1): does it run to the end, are the GPU judge AI's answers the same | waiting |
| 16 | Accuracy columns in the results tables and figures | done (speed_report.py: keyword catches and false lines, signals, fakes, format failures and lateness for our and answer keywords, time for one extra YOLO pass) |
| 17 | Upload to the experiment folder first (noonchi-home/experiment, seokjun/) | done (seokjun/2026-12-08_photo-judge-interval-aws, 163 files) |
| 18 | The final interval experiment (after approval, watched throughout, server stopped at the end) | waiting for approval |
| 19 | Upload the organised results to the same folder | waiting |
