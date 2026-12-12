# New model pilot plan (written 2026-12-05, before review)

Earlier copy of [`../pilot-plan.md`](../pilot-plan.md), kept with its original commits; the Korean originals differed only in naming who reviewed and decided.

## Summary in one line

Run YOLO26-l-seg, TrackTrack, RTMW and Gaze-LLE on 7 of our real videos, and first check only **whether the material for building atomic actions comes out right**. The judge AI (Qwen) and the atomic-action rule code are not used this time.

## Why

- Removing the photo AI and switching to four new models is a big change. If even one fails on our videos, the whole design built on it changes.
- This PC has 2.5 GB of free memory and an MX450 2 GB GPU, so it cannot hold all four together. So it is done on the AWS server (g6e.2xlarge, L40S 48 GB).
- The server costs money for as long as it is on ($2.7565 per hour). All code is written on this PC; the server only installs and runs.

## The 7 videos

| Group | Video | Length |
|---|---|---|
| Drinks, 3 | kw-reenter, kw-tv, kw-sink (original speed, large home) | 3 min 13 s in total |
| Reading, 1 | read_193230597 (meeting room) | 16.5 s |
| Laptop, 1 | laptop_193223629 (meeting room) | 13.5 s |
| Home routine, 2 | home_A1, home_B1 (A1 and B1 of the 2026-11-04 routine videos, small room) | 6 min 11 s in total |

About 9 min 53 s in total; at 0.1-second intervals, about 5,930 photos. The videos are gathered in `runtime/pilot-videos/` (not shared). Answers: `pilot-answers-draft.md` (not yet checked).

## Models and installation

| Model | What | Installation |
|---|---|---|
| YOLO26-l-seg | object outlines | `ultralytics` 8.4.63 or later, `yolo26l-seg.pt` |
| TrackTrack | keeping the same object's id | `tracktrack.yaml` inside `ultralytics` (8.4.63 or later) |
| RTMW | 133 body, finger and face points | `rtmlib` + `onnxruntime-gpu` (a bundle that runs RTMW without installing all of MMPose). Model size checked at install |
| Gaze-LLE | gaze | `fkryan/gazelle` via `torch.hub`, `gazelle_dinov2_vitb14_inout` (with an off-screen score). The head box is made from RTMW face points |

## How it runs

- Photos are extracted at **0.1-second intervals**. Results are saved as is, one line per photo per model (`raw/<video>/<model>.jsonl`).
- These raw results can be reused in the later interval experiment: 0.2 s uses every second photo, 0.5 s every fifth.
- For each video, a check video with all four models' results drawn on top is made (`overlay/<video>.mp4`).

## What is measured and the pass bars

The pass-bar numbers were set on 2026-12-05.

| Model | Measured | Pass bar |
|---|---|---|
| YOLO26-l-seg | share of photos with a cup or bottle found during drinking spans in the drink videos; the book in the reading video, the laptop in the laptop video, the TV in kw-tv. Photos found for each of our 25 kinds | 80% or more |
| TrackTrack | times the id on the same cup changed per video (compared with the real number of cups by watching the overlay video) | 2 or fewer per video |
| RTMW | share of photos during drinking spans with the mouth point inside or near the cup outline; mean finger point confidence | 70% or more |
| Gaze-LLE | share with the gaze point inside the book outline in the reading video, the laptop in the laptop video, the TV in kw-tv. Distribution of the off-screen score | 70% or more |
| All four (reference) | time per photo running alone (ms), peak GPU memory use | no bar. Preparation for stage 2 (running with Qwen) |

## Outputs

- `raw/` raw results per model
- `overlay/` the 7 check videos with results drawn on top
- `결과표.md` (results table) the numbers of the table above, one line per video
- `run.json` installed bundle versions, model file names, server on and off times

## Order

### On this PC (free)

1. Check licenses: ultralytics, rtmlib and the RTMW model files, the Gaze-LLE code and model files, DINOv2.
2. Write the test code: running the models, drawing overlays, scoring. Keep the install list (`requirements.txt`) with it.
3. Quick check: run YOLO and RTMW on the CPU on 3 photos of one video to catch code errors early. Gaze-LLE may not fit in this PC's memory, so it first runs on the server.

### On the server (costs money)

4. Check who is using the team server now and whether it can be started.
5. Start the server, install, download the model files.
6. Warm-up: run one video once and discard the result.
7. Run the 7 videos.
8. Download the results and stop the server. Move files the same way as in the last experiment, but check again before running.

## Time and cost (estimate)

- Running the models: 5,930 photos × about 30 ms each (from official numbers) ≈ 2–3 min. 10–20 min including making the overlay videos.
- Installing, downloading models and warming up: 30–60 min.
- Server on for 1–1.5 hours ≈ $3–4.

## Not done this time

- Speed when sharing the GPU with the judge AI (Qwen): done separately in stage 2.
- Atomic-action rule code (12 of them: holding, mouth on, looking at, etc.): built after seeing these results.
- Interval and continuity criteria experiment (178 versions): done after the atomic-action code exists.

## If it fails

- For a model that misses its pass bar, first look at where it went wrong in the overlay video (occlusion, small objects, shaking etc.).
- Then decide on a replacement. E.g. for YOLO a larger x model or YOLOE, for tracking BoT-SORT, for gaze the larger ViT-L version.
