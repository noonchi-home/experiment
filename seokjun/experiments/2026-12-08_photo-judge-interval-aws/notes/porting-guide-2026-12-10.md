# Porting guide: YOLO photo keywords into the noonchi app (2026-12-10)

Korean version: `옮기기-안내-2026-12-10.md`. Results behind the numbers: `간격실험-결과-2026-12-09.md`, `yolo-vs-qwen-summary-2026-12-09.md`.

This guide is for moving the YOLO photo-keyword pipeline of this folder into the app repo (`noonchi-home/noonchi`, checked against main `6f9b1761`). It lists what runs where, every file and setting, the data formats, the judge-side patch, where the data is, and how to check that a port gives the same numbers.

## 0. The setting to port

| Item | Value |
|---|---|
| Photo interval | **0.2 s** |
| Judge AI | Qwen3.5-35B-A3B FP8 on vLLM, called **every 2 s** |
| Keyword start filter | 2 photos (0.4 s) for a line start, a new object name and a grab |
| Keyword end filter | unseen for `looking_at`: 0.5 s (3 photos); other lines: 1.0 s (5 photos) |
| Result (4 videos, 64 answer signals) | 56–57 correct, 18–19 false (about 3.7 per minute), median delay 2.7 s, no dropped photos — measured with end filters of 1 / 2 photos |
| Keyword lines (after the map, answer-sheet and common-sense fixes, `keyword-improvements-2026-12-10.md`) | kw-water2 23/31, kw-reenter 43/53, kw-tv 9/16, kw-s3 20/30 — recall 73.1%, precision 86.4%, F1 79.2% |
| One GPU | L40S 48 GB (AWS g6e.2xlarge), photo AI + judge AI together use about 41 GB |
| Photo AI time | about 85 ms per photo with the judge idle, about 142 ms while the judge computes |

When false signals must be lowest, use 0.5 s with the same photo counts (start 2 photos = 1.0 s, ends 1 / 2 photos): 51 correct, 5 false, 3.7 s.

## 1. Pipeline

```
photo (every 0.2 s)
 → YOLOE-26l-seg (objects, tracked) + RTMW (133 body points) + Gaze-LLE (gaze) + YOLOE again without tracking
 → per-photo raw record
 → home position of each box (camera pose + depth + twin furniture)
 → rules: objects (names, grab/release, placed), hands, posture/seat, carrying, height, gaze
 → per-photo atoms → start/end filter → keyword events
 → judge text (same shape as the app's KeywordGraph text)
 → judge AI (TriggerPicker with judge-app-main.patch) → signals → user FSM
```

| # | Stage | File : function |
|---|---|---|
| 1 | Photo models | `pilot/run_models.py:photo_row` (88-137); live loop `pilot/live_speed.py:Photo`, `photo_loop` (90-110) |
| 2 | Merge tracked and untracked boxes | `pilot/objects.py:merge_dets` (67-75) |
| 3 | Home position | `pilot/world3d.py:World.at`, `Cam.place` (77-94); `pilot/depth3d.py:Depth.patch`, `point` |
| 4 | Object memory | `pilot/objects.py:Memory.step` (132-152) |
| 5 | Hands, posture, seat | `../code/pilot/hands.py`, `pilot/body.py:Body.step` (60-75), `_seat` (77-91) |
| 6 | Carrying, height | `pilot/motion.py:Carry.step` (50-63), `height_lines` (18-42) |
| 7 | Atoms and filter | `pilot/keywords.py:photo_atoms` (35-60), `Debounce.step` (166-191), `run` (216-268) |
| 8 | Judge text | `pilot/judge_text.py:all_spans` (211-220), `render` (163-172), `live_sheet` (239-261) |
| 9 | Judge prompt and call | `pilot/judge_prompt.ts:signalOnly`, `../code/pilot/judge_run.ts`, live `pilot/live_speed.py:judge_loop` (113-167) |
| 10 | Signals | app `src/brain/userfsm/pick.ts` with `../code/pilot/judge-app-main.patch` |

## 2. What the app has to supply

In this folder some inputs were prepared per video. In the app they come from the robot and the twin.

| Input | In this folder | In the app |
|---|---|---|
| Camera pose per photo | `twin_pose.npz` (VGGT fitted to the twin floor plan, every 0.1 s) | The robot's camera pose in twin coordinates (same frame as `twin/data/homes/mokryeon_180b`) |
| Depth per photo | `depth.npz` (VGGT, 518×294, VGGT units; metres = depth × scale `s`) | A depth source per photo: VGGT on the GPU, or a depth sensor. Without depth the rules still run, but there is no 3D hand position, so no `carrying`, no height (`moving_up`/`moving_down`) and no walking check |
| Furniture rectangles | `twin/data/homes/mokryeon_180b` (`placement.json`, `catalog/`, `drawn_fixtures.json`) | Same twin data (already in the app repo) — apply `../code/pilot/twin-coffee-table.patch` (living-room table moved to its measured position) |
| Person room | `../data/answers/rooms.json` | World State / twin rooms |
| TV on/off | answer events in `answers/<video>.json` | Appliance API |
| `moving_up` / `moving_down` | `height_lines` runs once after the whole video | Run the same rule on a sliding window (`HEIGHT_WIN` 0.5 s) so it streams with about 0.5 s delay |
| Judge text at time T | Built ahead (`judge_dump.ts`) from keywords known by T | Built live from the keyword events known so far |

## 3. Files

**Needed for the pipeline**

| File | Role |
|---|---|
| `../code/pilot/common.py` | Class lists, thresholds, mouth/lips helpers, `read_raw` |
| `../code/pilot/run_models.py` | Model loading and `photo_row` |
| `../code/pilot/live_speed.py` | Real-time photo loop and judge loop on one GPU |
| `../code/pilot/keywords_rules.py` | All rule constants |
| `../code/pilot/keywords.py` | Atoms, filter, events (imports the next six) |
| `../code/pilot/objects.py`, `hands.py`, `body.py`, `motion.py`, `world3d.py`, `depth3d.py` | Rules and 3D |
| `../code/pilot/judge_text.py` | Judge text |
| `../code/pilot/judge_prompt.ts`, `judge_dump.ts`, `judge_run.ts` | Judge prompt, prompt dump, re-ask runner |
| `../code/pilot/judge-app-main.patch` | Judge-side app changes for main `6f9b1761` |
| `../code/pilot/requirements.txt` | Python packages |

**Experiment only:** scoring (`score*.py`, `judge_score.py`, `accuracy.py`, `filter_sheet.py`, `yq.py`, `pick_best.py`), interval and speed analysis (`interval_*.py`, `speed_*.py`, `stalls.py`, `change_sim.py`, `compare_vllm.py`, `gpu_replay.py`), VGGT camera path makers (`vggt_*.py`), Qwen comparison (`qwen_rules.py`, `q_text.ts`, `qwen-*.patch`), drawing (`draw_names.py`), tests (`../code/pilot/tests/`).

## 4. Models and environment

| Model | Name / file | Device | Time per photo (alone / judge computing) |
|---|---|---|---|
| YOLOE | `yoloe-26l-seg.pt`, prompt words: person, cup, bowl, remote, laptop, book, bottle, chair, couch, dining table, sink, tv, refrigerator, ramen; `conf=0.25`; tracker `tracktrack.yaml`; a new model per video resets track ids | CUDA | 26.4 ms (+20.3 ms untracked pass) / 50.2 ms |
| RTMW | `rtmw-dw-x-l_simcc-cocktail14_270e-384x288_20231122.zip` via `rtmlib.RTMPose`, onnxruntime-gpu | CUDA | 8.4 / 13.1 ms |
| Gaze-LLE | `torch.hub.load("fkryan/gazelle", "gazelle_dinov2_vitb14_inout")`, head box from RTMW face points | CUDA | 25.3 / 46.3 ms |
| Judge AI | `Qwen/Qwen3.5-35B-A3B-FP8`, served as `q35` | vLLM | 0.8–0.9 s per call (median, every 2 s) |

- Versions used: ultralytics 8.4.227, torch 2.11.0+cu128 (server); Python 3.11, rtmlib 0.0.16, onnxruntime 1.32.0, numpy 2.4.6 (PC).
- Packages: `../code/pilot/requirements.txt` (torch, torchvision, ultralytics ≥ 8.4.63, lap ≥ 0.5.12, rtmlib, onnxruntime-gpu, timm, matplotlib, scikit-learn, opencv-python-headless, pillow, numpy). If rtmlib installs CPU onnxruntime, remove it so onnxruntime-gpu is used. VGGT needs the `vggt` package.
- vLLM: docker `vllm/vllm-openai:v0.17.0`, `--model Qwen/Qwen3.5-35B-A3B-FP8 --served-model-name q35 --max-model-len 16384 --gpu-memory-utilization 0.86 --max-num-seqs 16 --max-num-batched-tokens 8192 --reasoning-parser qwen3`. Requests: temperature 0, `max_tokens` 600, `chat_template_kwargs.enable_thinking=false`. `--max-num-batched-tokens 8192` removed a one-time 14 s stall at the first long prompt.
- Server scripts that set all of this up: `../code/interval-run/server/setup.sh`, `../code/yq-run/server/setup.sh` (the key is made on the server and handled only as files).

## 5. Settings

Constants are imported with `from keywords_rules import …`, so set them **before** importing `keywords` or `objects`:

```python
import keywords_rules as k
k.START_S = k.RESTART_S = k.NEW_S = 0.4   # 2 photos at 0.2 s
k.END_S = 0.5                             # looking_at end: 0.5 s (3 photos)
k.BODY_END_S = 1.0                        # other line ends: 1.0 s (5 photos)
import keywords, objects                  # now they see the values above
```

| Name | Chosen | Meaning |
|---|---|---|
| `START_S` | 0.4 s | A line, grab or restart must persist this long |
| `RESTART_S`, `NEW_S` | 0.4 s | Restart within `RECENT_S`; new object name |
| `END_S` | 0.5 s | `looking_at` end; release persistence |
| `BODY_END_S` | 1.0 s | End of lines other than `looking_at` (bridges 0.5–1 s YOLO misses while carrying) |
| `RECENT_S` | 2.0 s | Window for the restart rule |
| `YOLO_MIN` | 0.1 | Lowest YOLO confidence used |
| `TIPS_MIN`, `TIP_NEAR`, `HAND_SEEN`, `HAND_NEAR` | 3, 0.05, 3.0, 0.3 | Fingertips on the outline = touching; hand visible; release distance |
| `GONE_S`, `KEEP_S` | 3.0 s, 600 s | Object gone when unseen in view; memory length |
| `MATCH_IOU`, `RENAME_LEAD` | 0.3, 2.0 | Box-to-object match; class rename vote lead |
| `FAR_FLOOR_M`, `SURFACE_MARGIN_M` | 3.0 m, 0.2 m | Floor hit too far = unknown; surface widening |
| `LYING_DEG`, `SITTING_DEG`, `SEAT_HIP_Z`, `THIGH_MIN` | 60°, 45°, 0.35–0.65 m, 0.55 | Posture and seat |
| `HEIGHT_WIN`, `HEIGHT_THR`, `CARRY_EXTRA`, `PLACE_TOL` | 0.5 s, 0.066 m, 0.205 m, 0.063 m | Up/down, carrying, resting on a surface |
| `KPT_THR`, `INOUT_THR` (`common.py`) | 2.5, 0.5 | RTMW point visible; Gaze-LLE in-frame |
| `PLACE_HIDE_M`, `WALK_MPS`, `WALK_WIN` (`keywords.py`) | 0.5 m, 0.6 m/s, 1.0 s | Occlusion margin; walking check |
| `WINDOW`, `EVERY` (`judge_text.py`) | 10 s, 2 s | Judge text shows the last 10 s of start/end lines |

## 6. Data formats

**Raw record per photo** (`raw/<video>.jsonl`): `t`, `frame`, `w`, `h`; `yolo` = [{`id`, `cls`, `conf`, `box` [x1,y1,x2,y2] px, `poly` outline}]; `yolo_low` (same without `id`); `kpts` 133 × [x, y, score]; `head_box` (normalised); `head_src`; `gaze` {`x`, `y`, `inout`, `heat` base64 64×64}.

**Keyword output** (`keywords-3d/<video>.json`): `objects[]` {`name`, `cls`, `votes`, `first_seen`, `last_seen`, `gone_at`}; `events[]` {`t`, `kind` start/end/rename, `atom`, `known`}; `ongoing[]`. `known` is the photo time at which the line became known (use it for live judge text).

**Keyword lines** (`{s}{r}{o}`):
`{person}{not_visible}`, `{person}{holding|mouth_on|carrying}{cup_1}`, `{cup_1}{placed_on}{dining_table}`, `{person}{looking_at}{cup_1}`, `{person}{standing_at}`, `{person}{sitting_on}{chair}`, `{cup_1}{moving_up}`, `{old}{renamed_to}{new}`.

**Judge text** — same shape as the app's `src/brain/keyword/text.ts` KeywordGraph: the last 10 s of `HH:MM:SS start|end <line>`, then `[ongoing] <line> since HH:MM:SS (Ns)`. Room and TV lines are added; a cup or bottle let go onto the sink counter becomes `{x}{inside}{sink}`; `dining_chair` becomes `chair`. Example (chosen setting, kw-reenter, 24 s):

```
00:00:21 start {person}{holding}{cup_1}
00:00:21 end {person}{holding}{bottle_1}
00:00:21 start {cup_1}{moving_up}
00:00:22 start {person}{mouth_on}{cup_1}
00:00:23 end {cup_1}{moving_up}
[ongoing] {tv_living}{turned_off}{living_room} since 00:00:00 (24s)
[ongoing] {person}{sitting_on}{chair} since 00:00:17 (7s)
[ongoing] {person}{holding}{cup_1} since 00:00:21 (3s)
```

## 7. Judge side: `../code/pilot/judge-app-main.patch`

Made for app main `6f9b1761` (applies cleanly, `tsc --noEmit` passes). Apply with `patch -p1 < judge-app-main.patch` in the app root.

| App file | What changes |
|---|---|
| `src/brain/keyword/lists.ts` | Activities: drinking, eating, watching_tv, using_laptop, reading, resting; removes the beer trigger and beer actions |
| `src/brain/keyword/triggers.ts` | `person disappeared` needs a previous room; 6 `looking_at` triggers (watching_tv, reading, using_laptop started/stopped); unknown attribute values are not read as places |
| `src/brain/userfsm/pick.ts` | Several triggers per judgment (`triggers` list, time order), each with the copied `(new)` line checked against the camera changes; prompt documents carrying, looking_at, standing_at without furniture, moving_up/down and rename lines; if the LLM picks nothing, code emits the earliest change |
| `src/brain/userfsm/node.ts`, `replay.ts` | Feed every returned trigger to the FSM in time order |
| `src/world/vocab.ts` | Adds relations `carrying` and `looking_at` |

App tests that check the behaviour this patch changes (they pass on main without the patch; update them with the patch): `tests/keyword-triggers.test.ts` (5), `tests/userfsm-node.test.ts` (6), `tests/userfsm-pick-safety.test.ts` (5), `tests/userfsm-pick.test.ts` (3), `tests/userfsm-keyword-text.test.ts` (1).

The judge prompt used in the experiment is `pilot/judge_prompt.ts:signalOnly` (signal only, several triggers, copied evidence line; answer `{"triggers":[{"trigger","line"}],"look"}`).

## 8. Suggested way to plug it into the app

The app already chooses perception with `PERCEPTION_MODE` (`legacy` | `local-cpu` | `aws-gpu`, `src/infer/perception.ts`); `aws-gpu` sends photos to a Triton server for yolo26 boxes (`src/observe/remote-detector.ts`). The YOLO keyword pipeline is Python (YOLOE, RTMW, Gaze-LLE, rules), so the simplest route is:

1. **Keyword service on the GPU server**, next to vLLM: an HTTP endpoint that takes a photo (JPEG), its capture time, the camera pose (and depth if available) and returns the keyword events known so far (`events` with `known`). Inside: `photo_row` → `Memory.step`/`photo_atoms` → `Debounce.step`, streaming photo by photo.
2. **App side:** every 2 s build the judge text from those events in the KeywordGraph shape (section 6), add room and TV lines from World State and the appliance API, and send it to the patched `TriggerPicker`.
3. **Config:** photo every 0.2 s, judge every 2 s (the app default judge cadence), settings of section 5.

## 9. Data

| What | Where |
|---|---|
| Code, answers, results | GitHub `noonchi-home/experiment`, `seokjun/experiments/2026-12-08_photo-judge-interval-aws/` |
| Photo-AI raw results of the GPU runs (all intervals, gzip) | `runs/interval-2026-12-09/full/<condition>/raw/*.jsonl.gz` (chosen: `p0.2-fixed2`) |
| Keywords and scores after the fixes | `../runs/keyword-fix-2026-12-10/` (`keywords-3d/`, score tables) |
| Keywords, judge sheets and answers with end filters of 1 / 2 photos (signal scores) | `../runs/interval-2026-12-09/recheck/p0.2-fixed2-two/acc/` (`keywords-3d/`, `sheet-ours.jsonl`, `answers-ours-*.jsonl`) |
| Answer sheets | `../data/answers/` (`kw-*.json`, `rooms.json`, `signals.json`, `states.json`, `fsm.json`) |
| Camera paths, depth maps (4 videos) | S3 (team account, private) `s3://judge-size-tmp-20261203212755/share/photo-keywords-2026-12-10/worlds/<video>/` — `twin_pose.npz`, `depth.npz`, `camera_path.json` (kw-water2 79 MB, kw-tv 111 MB, kw-reenter 202 MB, kw-s3 221 MB) |
| Videos (kw-water2, kw-tv, kw-reenter, kw-s3, kw-sink) | same S3 folder, `videos/` |
| Twin home | app repo `twin/data/homes/mokryeon_180b` |

Array layout: `twin_pose.npz` — `t` (s), `center` (x, y, camera height, m), `axes` (3×3, columns right/down/forward, length = scale `s`), `intrinsic`, `size` [518, 294]. `depth.npz` — `t`, `frame`, `depth` and `conf` (N×294×518, float16, VGGT units). Both are sampled every 0.1 s; a photo uses the depth frame within 0.05 s.

## 10. Check a port

**Folder placement.** `../code/pilot/world3d.py` finds the twin home as `parents[4] / "twin/data/homes/mokryeon_180b"`, so copy this experiment folder into the app repo as `docs/experiments/photo-yolo-keywords/` (where it was developed). Then `../code/pilot/` resolves the twin in the app repo's `twin/data/homes/mokryeon_180b`. Install `../code/pilot/requirements.txt` (CPU is enough for this check).

**Without a GPU** — rebuild the keywords of the chosen setting from the stored photo-AI results:

```bash
cd docs/experiments/photo-yolo-keywords/pilot
mkdir -p work/kw-water2/raw world
gunzip -c ../runs/interval-2026-12-09/full/p0.2-fixed2/raw/kw-water2.jsonl.gz > work/kw-water2/raw/kw-water2.jsonl
aws s3 cp s3://judge-size-tmp-20261203212755/share/photo-keywords-2026-12-10/worlds/kw-water2 world/kw-water2 --recursive
python - <<'PY'
import sys, keywords_rules as k
k.START_S = k.RESTART_S = k.NEW_S = 0.4; k.END_S = 0.5; k.BODY_END_S = 1.0   # before importing keywords
import keywords
sys.argv = ["keywords.py", "--out", "work/kw-water2", "--world", "world/kw-water2"]
keywords.main()
PY
python score_keywords.py --answers ../answers --results work/kw-water2/keywords-3d --out work/score
```

`work/kw-water2/keywords-3d/kw-water2.json` should equal `../runs/keyword-fix-2026-12-10/keywords-3d/kw-water2.json`, and the score should read 23/31 (in an app repo with the map patch applied). The other videos: kw-reenter 43/53, kw-tv 9/16, kw-s3 20/30 (world folder names as in section 9).

**With the GPU (live)** — run the ported service on the four videos at 0.2 s with the judge every 2 s and score the signals with `accuracy.py score`: expected 56–57 of 64 correct, 18–19 false, median delay about 2.7 s, no dropped photos.

## 11. If Qwen photo reading is used in the app instead

See `yolo-vs-qwen-summary-2026-12-09.md` section 5: add carrying, looking_at, moving_up/moving_down to the scene-graph relations and answer standing_at without furniture; `scripts/keyword-video.ts` always sets `VLM_FACTS_ONLY=1` (old answer format), remove that line to use the scene graph (`../code/pilot/qwen-scene.patch`). Qwen takes 2.99–3.92 s per photo.
