# Preparation runs (2026-12-05 to 2026-12-09)

Before the interval experiment, the photo stage (YOLO detector, RTMW body points, Gaze-LLE gaze, VGGT camera path) and the keyword rules were tuned on the home videos. These are the outputs of those runs, one folder per run, with the folder names used at the time. Line numbers refer to [`../../notes/decisions.md`](../../notes/decisions.md) (Korean), where every run's purpose, numbers and choice are written.

| Group | Folders | What the runs were for | decisions.md lines |
|---|---|---|---|
| First GPU runs | `gpu-1차` to `gpu-4차`, `vggt-1차` | First runs of the three new models on the team GPU server: speed and memory, tracking settings, the models' own drawing functions, and the first 3D camera path (VGGT) | 72, 86, 93, 135, 137, 141, 148, 152, 163, 211, 235 |
| Rule rounds | `final-r0` to `final-r3`, `kpt-sweep`, `kpt-sweep-r2`, `open4` | `final-r0`: photo-stage outputs and camera paths for the scored videos. `final-r1`: first frozen rules, first scores. `kpt-sweep*`: body-point threshold from 2.5 down to 1.0. `final-r2`: second-round rule changes. `open4`: open-vocabulary detectors (YOLO-World, YOLOE) with long and short word lists. `final-r3`: third frozen round on YOLOE | 216, 219, 221, 225, 259, 267, 271–275, 281–283, 289, 291, 294, 360, 376 |
| YOLO vs YOLOE | `r3-*`, `r3b-*` to `r3e-*`, `yoloe-gpu`, `yoloe-nobag*`, `try-*` | Detector, word list and confidence threshold comparisons for the third round; `try-remote` checks why a reaching hand was read as grabbing a bag | 276, 283, 285, 289, 291, 292 |
| Long unseen video and TV camera path | `s3run`, `s3-r3`, `s3-r4`, `s3-r5`, `tvsplit` | The first run on the long unseen video (scenario 3) and its rule fixes; `tvsplit` is the TV video's camera path joined from three pieces | 293, 294, 324, 325, 339, 345, 348, 376 |
| Keyword fixes before the interval run | `prep-base`, `prep-r1`, `prep-r1cv`, `prep-r2cv`, `prep-r3` to `prep-r7`, `r5-check` | `prep-base`: keywords rebuilt with the current code (baseline). `prep-r1` to `prep-r7`: rounds of keyword fixes on all four videos. `prep-r7` is the final keyword set used by the interval experiment | 361, 374, 376, 380 |
| Interval dry runs | `interval-dry`, `interval-dry-1` to `-3`, `interval-kw` | Short checks of the interval run scripts before the full run | — |

## What is in each folder

- `raw/*.jsonl.gz`: photo-stage output per photo (numbers only), gzip-compressed.
- `keywords*/`: keyword lines built from it; `score/`, `점수.json`, `점수표.md`: scores against the answer keywords.
- `*.log`, `*.txt`, `time.json`: run logs and timings.

Only text files are included. Photos, videos and drawn overlays (`.jpg`, `.png`, `.mp4`; they show faces), large number arrays (`.npz`) and archives (`.tgz`) were left out. The folder `s3-answer` held only answer-sheet images, so it is not here.
