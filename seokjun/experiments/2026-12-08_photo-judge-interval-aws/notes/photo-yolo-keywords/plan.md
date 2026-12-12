# Keyword extraction with YOLO instead of the photo AI — plan (written 2026-12-04, before review)

Earlier copy of [`../plan.md`](../plan.md), kept with its original commits; the Korean originals differed only in naming who reviewed and decided.

## Summary in one line
Easy lines (visible, posture, holding, drinking) are made with **YOLO + body keypoints + tracking + rules**, and the VLM (photo AI) is asked briefly only about lines YOLO cannot make (what is in the cup, pouring). The judge AI, the FSM and the shape of the decision text stay as they are. **If the results of stage 1 (this PC's CPU, $0) are worse than the VLM, stop here.**

## Why
- One photo with the photo AI (Qwen3.5-35B-A3B): about 2.9 s alone, 4.1–5.1 s when running alongside the judge AI. Almost all the time is answer writing (reading the photo and instructions about 0.16 s + about 1/90 s per answer token, fitted on 29 photos processed alone).
- Running together slows the judge AI from 1.49 s to 2.19 s, missing the 2-second clock (unchanged even with whitespace removed). Table: `runs/aws-2026-12-04/exp4-compact/결과표.md` (results table)
- YOLO (YOLO26s-seg + YOLO26n-pose) takes 0.33 s per photo on the server CPU and uses no GPU.
- Weak point: of the 415 "person–object" relations the photo AI wrote, 132 (32%, at most) were attached to objects YOLO did not find, mostly cups (83) (2-second interval experiment, 440 photo AI answers).

## What changes / what does not
| Line | Now | After | Code |
|---|---|---|---|
| Person visible or not, object visible | photo AI | YOLO detection | detector `src/observe/detector.ts` |
| Sitting, standing, lying | photo AI + keypoints | keypoint rules | `src/world/pose.ts` (already exists) |
| At the sink, at the table | photo AI | body position + home layout | `src/layout` (exists; the connection needs checking) |
| Holding, touching | photo AI | wrist–object distance rule `heldBy` | `src/world/pose.ts` (already exists) |
| **Drinking** | photo AI | **new rule**: the box of a cup or bottle in hand is close to the nose (keypoint 0) | none, newly built |
| Looking at | photo AI | Gaze-LLE (stage 3) | none |
| What is in the cup, pouring, fridge door | photo AI | the photo AI answers **briefly on a photo cropped to that object** (stage 4) | crop code `src/observe/crop.ts` exists |
| Judge AI, FSM, decision text shape | — | unchanged | — |

## Stages (each must pass its bar before the next)

### Stage 0. Decisions
1. Whether the 12-02 decision ("the photo AI answers a single photo's scene graph directly") can be replaced by this plan for testing.
2. Whether the "drinking" rule values of stage 1 (below) can be fixed as they are.

### Stage 1. Lines from the current YOLO alone — this PC's CPU, $0, minutes to tens of minutes
- **Input:** the 5 videos at original speed (`noonchi-keyword/runtime/videos/kw-{water,water2,sink,tv,reenter}.mp4`), the ONNX models in use (`models/yolo26s-seg.onnx`, `yolo26n-pose.onnx`), photos extracted with this PC's ffmpeg.
- **To build:** a script that runs only "YOLO + keypoints → World State → decision text lines" without calling the VLM. The current `keyword-video.ts` has no switch to turn the VLM off (checked). Build a new one.
- **Two intervals:** 2 s (the same condition as now) and 0.5 s (possible since YOLO takes 0.33 s). The models are deterministic, so one run each.
- **"Drinking" rule (fixed before seeing results):** if the distance between the nose and the box of a held (`heldBy`) cup, bottle or glass is within `scale × 0.5`, and this holds for **two photos in a row**, `{person}{drinking_from}{cup}` starts; it ends when that no longer holds for two in a row. `scale` is the same as in `pose.ts` (the largest of shoulder width, torso × 0.6, etc.). If the nose is not visible (confidence below 0.3), use the midpoint of the eyes and ears.
- **Scoring:** the same code as the photo AI comparison (`scripts/judge-size/score_photo.py`) and the same answer spans (`answer-timeline.json`, checked), changing only the slow-down factor to 1.0 since the videos are at original speed. Three line groups, "sitting 6 spans, drinking 5 spans, person not visible 10 spans": spans caught, share of time right, false-line time.
- **Compared with:** the photo AI 35B-A3B 2-second interval records measured on the same videos with the same scoring (`runs/aws-2026-12-04/exp3/kw/i2000/r1~r3`, range of 3 runs).
- **Bar for the next stage (fixed):** drinking spans caught at least the lowest of the photo AI's 3 runs, and drinking false-line time at most twice the highest of the photo AI's 3 runs. If it fails, drop the YOLO direction and go to "shortening the judge's answers".
- **Also count:** whether YOLO found a cup or bottle in each photo (of the photos where the photo AI mentioned a cup, the share YOLO also found). The starting point of stage 2.

### Stage 2. A better YOLO — the missed-cup problem
- **Candidates:** YOLO26 m, l, x seg (larger models), YOLOE-26 (an open-vocabulary model that finds things given text such as "cup, glass, mug, bottle"). Exporting to ONNX needs `ultralytics` (not on this PC; needs installing).
- **To measure:** the same scoring as stage 1 + share of cups found + time per photo (both CPU and GPU).
- **If the GPU is used:** of the server's 46 GB GPU memory, Qwen uses 41.6 GB (setting 0.92). If it does not fit in the remaining ~4.5 GB, the Qwen setting must be lowered. The server is **shared by the team**, so agree on a time with the team before using it.

### Stage 3. Gaze (Gaze-LLE) — the looking-at line
- **First:** check the license. The code is public (`fkryan/gazelle`).
- **Input:** photo + head box (made from the keypoints' nose, eyes and ears).
- **Problem:** the answer table has no "looking at" (holding 15, drinking 6, sitting 17 times; looking at 0). Measuring accuracy needs new "what is being looked at" spans on the 5 videos. Until then, only speed and examples.
- Faces are small with this camera, so it may be inaccurate (a guess).

### Stage 4. Mixed, run like the real thing
- The photo AI answers only "what is in the cup, is it pouring", on a photo cropped to that object, with a single number.
- With the same "run together, judge on a 2-second clock" test as today (`scripts/judge-size/server/live-paced.sh`), measure photo time, dropped photos, judge time and lag side by side with now. Judge AI accuracy (events caught, false alarms) over 3 runs.

## Downsides
- The rule values (0.35, 0.5, two photos) may not fit every person or camera. Changing values after seeing results amounts to "fitting to the test", so any change records the numbers before and after.
- 5 drinking spans (original-speed videos) and only one person, so a difference of one or two spans cannot be told apart from chance.
- Stages 2–4 need installation, the server and the team's schedule.

## Cost (estimate)
- Stage 1: this PC, $0.
- Stages 2–4: server $2.7565 per hour (AWS price list, Seoul g6e.2xlarge, checked 2026-12-04). About 1 hour for one stage 4 run is about $3. The server is currently stopped (12-04 03:12 UTC).
