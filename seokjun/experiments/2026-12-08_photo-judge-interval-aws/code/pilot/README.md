# New model pilot code

Plan: `../../notes/pilot-plan.md`, answers: `answers.json` (= `../../notes/pilot-answers-draft.md`, not yet checked).
Videos are in `runtime/pilot-videos/`, results in `runtime/pilot-out/` (neither shared).

| File | What it does | Where |
|---|---|---|
| `run_models.py` | runs YOLO26-l-seg + TrackTrack, RTMW and Gaze-LLE on a photo every 0.1 s; writes `raw/<video>.jsonl`, time and memory to `run.json`, and `overlay/<video>.mp4` drawn with each model's own drawing function (the only addition is one eye → gaze arrow) | GPU server |
| `score.py` | compares with the answers and writes `결과표.md` (results table) | this PC |
| `fake_raw.py` | makes fake results without the models, to check only the scoring code | this PC |
| `keywords.py` | object naming (`objects.py`, hand calculation `hands.py`, settings `keywords_rules.py`) → keywords per photo → start and end lines over 5 photos, into `keywords/<video>.txt` and `.json` | this PC |
| `draw_names.py` | combined video: YOLO outlines (opacity 0.2), RTMW keypoints (not drawn below score 2.5) and gaze + our object names, holding-hand lines, paths travelled and current keywords, into `keywords/<video>-all(-h264).mp4`. Needs ultralytics and rtmlib, so it runs in `runtime/pilot-venv` (CPU, 1.3 GB) | this PC |
| `vggt_cam.py` | camera path from the video alone: camera pose and depth per photo with VGGT-1B, and the 3D centre of the points inside YOLO furniture outlines → `cams.npz`, `dets.json` | server |
| `vggt_align.py` | fits the camera path to the twin floor plan (furniture pairing, floor = table top + twin table height) → `camera_path.png`, `camera_path.json`, `twin_pose.npz`. Checks: `vggt_check.py` (redraws plan furniture onto the photos), `vggt_stable.py` (jitter of a still cup's position) | this PC |
| `world3d.py` | keeps the same object by its place in the home (a teammate's method): ray → top surfaces of twin furniture or the floor; an object not seen for a while is matched within 0.5 m of its place in the home; disappearing counts only when that place is visible; held objects in mid-air are never placed. `--world <twin_pose.npz folder>` for `keywords.py` and `draw_names.py` | this PC |
| `tests/` | `python -m unittest discover -s tests -t .` (from this folder) | this PC |

## Order

1. Server: upload the videos and this folder, `pip install -r requirements.txt`, then `python run_models.py --videos <video folder> --out <result folder> [--only <video name>]`.
2. Server: download `raw/`, `overlay/` and `run.json`, then stop the server.
3. This PC: `python score.py`.
4. This PC: `python keywords.py --out <result folder>`; drawings with `runtime/pilot-venv/Scripts/python.exe draw_names.py --out <result folder> --video <video name>`. Plan: `../../notes/plan-keyword-rules.md`.
5. Videos with no known camera position: server `vggt_cam.py --video <video> --every 0.25 --out <folder>` → this PC `vggt_align.py --res <folder> --slow 1` → `keywords.py --out <result folder> --world <folder>` (→ `keywords-3d/`); drawings with `draw_names.py ... --world <folder>`.
