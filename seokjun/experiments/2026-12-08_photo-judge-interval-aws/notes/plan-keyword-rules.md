# Photo-stage keyword rules (pilot) implementation plan

> Running: do this plan one task at a time from the top. Commit after each step. Record progress with the checkboxes (`- [ ]`).

**Goal:** using only results already extracted on the GPU (YOLO boxes and outlines, RTMW 133 points, Gaze-LLE gaze), give the same object the same name (one bottle_1) and build the keyword stream (start and end lines) for the judge AI.

**Approach:** tracker ids are not used. Objects are named by our rules: a fingertip touching the outline means in hand; an object in hand follows that hand and is kept even when hidden; a still object that reappears near the same place keeps the same name. Keywords are extracted per photo; start after 5 photos in a row, end after 5 photos without it.

**Uses:** Python 3.11, numpy, OpenCV, Pillow (on this PC). Tests with `python -m unittest`. No GPU, server or money.

**Basis:** the 2026-12-05 lines in `decisions.md` (fingertip measurement, start and end at 5 photos, disappearing at 3 s, class majority vote, cups and bottles are different objects).

## Rules to keep

- Matching uses only 2D screen positions. This is for test videos with no twin and is not put into the real system (the team code's 3D matching).
- Cups and bottles are different classes. An object's class name is the majority (sum of confidence) over the 5 photos seen when it first got its name; even if it later looks like another name, no new object is made (the full class table is kept in the json).
- No judgments (drinking etc.) are made. Only keywords.
- Setting numbers live in one place at the top of `keywords_rules.py`.
- Result files are written only under `runtime/` (not shared).

## Setting numbers

| Name | Value | Meaning |
|---|---|---|
| `YOLO_MIN` | 0.1 | minimum YOLO confidence used (decided 0.1) |
| `START_S` · `END_S` | 0.5 s · 0.5 s | keywords and new objects are accepted after 0.5 s in a row, and end after 0.5 s absent. Converted to photo counts for the photo interval (5 photos at 0.1 s). Before 12-08, `START_N` and `END_N` at 5 photos (decided) |
| `TIPS_MIN` | 3 | "touching" if this many of the 5 fingertips touch the outline |
| `TIP_NEAR` | 0.05 | touching even outside the outline if within object long side × this value |
| `HAND_SEEN` | 3.0 | the hand is visible if the mean score of the 21 RTMW hand points is at least this (measured: visible hands 4.4–9.1, hands out of frame 1.1–2.2) |
| `HAND_LOST_N` | 5 | release the hold if the holding hand is not visible for this many photos in a row |
| `HAND_NEAR` | 0.3 | a reappearing object is that hand's object if within long side × this value of the holding hand's centre |
| `GONE_S` | 3.0 | disappeared if the last position is in frame but it is not seen for 3 s in a row |
| `KEEP_S` | 600 | how long disappeared objects are remembered (10 minutes, as in the team code) |
| `MATCH_SIZE` · `MATCH_SIZE_ALONE` | 1.0 · 0.3 | the same object if the same class appears within long side × this value of the last position (0.3 if no person is visible) |
| `FLIP_IOU` · `FLIP_S` | 0.5 · 0.5 | the same object, even of another class, if its box overlaps (IoU) 0.5 or more with an object box seen within 0.5 s |
| `MOVE_HOLD` | 0.3 | an object on furniture becomes in hand if it moves long side × this much while being touched |
| `MOUTH_HAND` | 0.6 → 1.05 → removed (12-06 simple rule) | mouth on if the holding hand's centre is within face height × this value of the mouth centre (changed on 12-06 to a value measured on kw-water2; number table in final-design.md) |
| `SURFACE_PAD` | 0.02 | on a piece of furniture if the object's bottom centre is inside its box (widened by photo height × this value) |

## Files

| File | What it does |
|---|---|
| `../code/pilot/keywords_rules.py` (new) | the setting numbers above |
| `../code/pilot/hands.py` (new) | hand visibility, hand centre, number of fingertips touching, box-to-point distance |
| `../code/pilot/objects.py` (new) | the memory (`Memory`) that links each photo's detections to object names |
| `../code/pilot/keywords.py` (new) | keywords per photo, the 5-photo rule (`Debounce`), file writing, run command |
| `../code/pilot/draw_names.py` (new) | a video of the original with our names, holding-hand lines, paths travelled and current keywords drawn on |
| `../code/pilot/tests/` (new) | 3 unit test files + a regression test on real results |
| `../code/pilot/run_models.py` (changed) | outlines saved for weak results (`yolo_low`) too (for the next GPU run) |
| `../code/pilot/.gitignore` (new), `pilot/__pycache__/*.pyc` (untracked) | clean up compiled files uploaded by mistake |
| `../code/pilot/README.md` (changed) | keyword step added to the run order |

## Cases the tests must catch

1. While drinking, if the bottle is not visible for a few photos but the hand is, keep the same bottle and in hand.
2. Even if YOLO calls the reappearing bottle a "cup", it is the same bottle if next to that hand.
3. Putting the book down and leaving only the hand beside it (0 fingertips) → in hand ends.
4. A keyword appearing briefly for 3 photos makes no line.
5. An object not seen for more than 3 s that reappears in the same place comes back with the same name.

---

### Task 1: cleanup and setting numbers

**Files:** create `../code/pilot/.gitignore` (`__pycache__/`), `../code/pilot/keywords_rules.py`; untrack `pilot/__pycache__/*.pyc`

- [x] Untrack the 2 pyc files with `git rm --cached`, write `.gitignore`
- [x] Write the names and values of the table above into `keywords_rules.py` as they are
- [x] Commit: "photo keyword rules: setting numbers, compiled-file cleanup"

### Task 2: hand calculations (`hands.py`)

**Builds:**
- `HAND_BASE = {"L": 91, "R": 112}`, `TIPS = (4, 8, 12, 16, 20)` (indices within the hand)
- `hand_seen(kpts, side) -> bool` — mean score of the 21 hand points ≥ `HAND_SEEN`
- `hand_center(kpts, side) -> tuple[float, float]` — mean of the 21 points
- `tips_on(kpts, side, poly, size) -> int` — the number of fingertips with `common.poly_dist(poly, x, y) >= -TIP_NEAR * size`
- `box_dist(box, pt) -> float` — 0 if the point is inside the box
- The mouth uses `common.mouth_center` as is.

**Tests `tests/test_hands.py`:**
- `test_tips_on_counts_tips_inside_square` — 100×100 square outline, 3 tips inside and 2 far away → 3
- `test_tips_near_edge_counts` — a tip 4 px outside the outline, size 100 (0.05×100=5) → touching
- `test_hand_seen_threshold` — mean score 2.9 → False, 3.0 → True

- [x] Write tests → confirm failure → implement → pass → commit

### Task 3: object memory (`objects.py`)

**Builds:**
- `merge_dets(row) -> list[dict]` — all of `yolo` (with outlines) + those of `yolo_low` with IoU under 0.5 against a `yolo` box of the same class (the box's four corners as the outline if there is none), confidence ≥ `YOLO_MIN`. Returns items `{cls, conf, box, poly}`
- `@dataclass Obj`: `name, cls, votes: dict[str, float], box, poly, size, last_seen, seen_now, held_by, hand_miss, touch_by, contact_from, surface, gone, trail: list[(t, x, y)]`
- `class Memory(objects_classes, furniture_classes)`; `step(row) -> list[Obj]` (all named objects in this photo)

**Order within one photo (`step`):**
1. Split detections into objects (`OBJECTS`) and furniture (`FURNITURE`).
2. For each object in hand: if there is a detection touched by `TIPS_MIN` or more of that hand's tips, or whose box is within `HAND_NEAR` × long side of the hand centre, it is that object (added to the class table). If none: keep `hand_miss=0` if the hand is visible; if not, `hand_miss += 1`, and at `HAND_LOST_N` set `held_by=None`.
3. Remaining detections: (a) IoU ≥ `FLIP_IOU` with an object box seen within 0.5 s → that object (b) the nearest object of the same class whose last-position centre distance is ≤ `MATCH_SIZE` (`MATCH_SIZE_ALONE` if no person) × long side (including disappeared ones within `KEEP_S`, which are revived) (c) otherwise a candidate.
4. Candidates: continue counting on a candidate of the same class with IoU ≥ 0.3; after `START_S` seconds in a row (5 photos at 0.1 s) it is named `{class}_{n}` (class = majority of the confidence sum over those 5 photos, numbered from 1 per class). A candidate is dropped if broken for even one photo.
5. For each visible object: find a visible hand with `TIPS_MIN` or more tips touching; if the bottom centre is inside a furniture box, `surface` = that furniture class.
   Touching + not on furniture → `held_by`. Touching + on furniture → `held_by` if it moved more than `MOVE_HOLD` × long side from where it was first touched, otherwise `touch_by`. If no fingertip touches, `held_by=None` (put down).
6. Objects not seen: if held, position = holding hand centre (added to the path). Otherwise, `gone=True` if the last-position centre is inside the photo and `t - last_seen >= GONE_S`.

**Tests `tests/test_objects.py`** (the helper `make_row(t, dets, left_hand=None, right_hand=None, person=True)` that builds fake photo rows lives in the test file):
- `test_new_object_needs_five_photos` — 0 names after 4 photos, `bottle_1` at the 5th
- `test_held_bottle_stays_while_hidden` — a bottle in hand, then 6 photos with no detection and the left hand visible → one `bottle_1`, `held_by == "L"`
- `test_reappears_as_cup_next_to_hand_is_same` — continuing, a "cup" detection next to the left hand → name stays `bottle_1`, 1 object
- `test_hand_lost_releases` — held, left hand not visible for 5 photos → `held_by is None`
- `test_fingers_off_releases` — a hand (0 tips touching) next to a book on furniture → `held_by is None`
- `test_static_gap_same_name` — a book not seen for 2 s, then in the same place → one `book_1`
- `test_gone_and_revived` — not seen for 3.5 s → `gone`; back in the same place → same name, `gone False`
- `test_far_same_class_is_new` — the same class 5 photos at 3 long sides away → `cup_2`

- [x] Write tests → confirm failure → implement → pass → commit

### Task 4: keywords and the 5-photo rule (`keywords.py`)

**Builds:**
- `photo_atoms(row, objs) -> set[str]` — this photo's keywords (format `{subject}{relation}{target}`, the same as the decision text)
  - `{person}{holding}{name}` — `held_by` or `touch_by` set (a hand touching means holding. No separate touching line, decided 12-06)
  - `{person}{mouth_on}{name}` — the mouth centre is inside the current outline of an object a hand touches (12-06 simple rule. Before: holding-hand distance `MOUTH_HAND` or outline margin `MOUTH_POLY`)
  - `{name}{placed_on}{furniture}` — not held, not disappeared, `surface` set (the last value is kept while not visible). Furniture names are COCO names with spaces as `_`
  - `{person}{looking_at}{name or furniture}` — gaze in-frame score ≥ `INOUT_THR` and the gaze point inside a visible outline
- `class Debounce(start_n, end_n)`; `step(t, atoms) -> list[tuple[float, str, str]]` (time, "start"/"end", keyword). Start time = first photo of the run, end time = first missing photo. `ongoing() -> list[tuple[float, str]]`
- `run(raw_path, out_dir) -> dict` — saves `out_dir/<video>.txt` (lines: `  6.7초 start {person}{holding}{bottle_1}` ("초" = seconds), with `[ongoing] ...` lines at the end) and `<video>.json` (per object: name, class table, first and last seen, time disappeared; event list)
- Run: `python keywords.py --out <result folder>` → reads `<result folder>/raw/*.jsonl` and writes to `<result folder>/keywords/`

**Tests `tests/test_keywords.py`:**
- `test_blip_of_three_makes_no_line` — a keyword present for only 3 photos → 0 events
- `test_start_at_first_photo` — 10 photos at 0.0–0.9 s → `(0.0, "start", a)`
- `test_gap_of_four_does_not_end` — 5 present, 4 absent, present again → no end
- `test_end_at_first_missing` — 5 absent after 5 present → end time = first missing photo
- `test_real_read_video` (skipped if the real result file is missing, `runtime/pilot-out/gpu-2차/out2/tracktrack/raw/read_193230597.jsonl`):
  - 1 cup or bottle name
  - `{person}{holding}{bottle_1}` start 6.4–7.0 s, end 13.5–14.3 s
  - `{person}{mouth_on}{bottle_1}` start 8.2–8.8 s
  - after the end, `{bottle_1}{placed_on}{dining_table}` start (if it does not come out because YOLO's table confidence is weak, leave it as a failure and report the result as it is)
  - book in hand ends ≤ 5.8 s

- [x] Write tests → confirm failure → implement → pass → commit

### Task 5: video with names drawn (`draw_names.py`)

**Builds:** `python draw_names.py --out <result folder> --video <video name>` — takes one photo every 0.1 s from the original video (`runtime/pilot-videos`) and draws our names on that photo's object boxes (red if held, orange if touched, green otherwise), lines joining the holding hand centre and the object, the path travelled (last 3 s) and the current ongoing keywords at the top left, saving `keywords/<video>-names.mp4`. Converts to h264 if ffmpeg is available.

- [x] Run on the real results and check that the video is made and the photo count (165) and length match
- [x] Commit

### Task 6: preparing the next GPU run (`run_models.py`)

**Change:** also save `poly` (outline) in `--low` result items. The server is not started, so only the syntax is checked on this PC with `python -m py_compile`; the real check is at the next GPU run.

- [x] Change → syntax check → commit

### Task 7: run on real results and record

- [x] Run `keywords.py` on all three tracker-setting results (`tracktrack`, `loose`, `loose-reid`) (our rules do not use track ids, so the only difference between the three should be YOLO confidence filtering)
- [x] Record the bottle and book keyword streams and name counts in `decisions.md`, fix the README run order
- [x] Commit

## Left for later (not in this plan)

- Reaching, carrying and tilting; sitting, lying and standing; inside keywords
- Tests for two hands each holding one of two objects of the same class (rules are per hand, so it runs)
- GPU runs on the other 6 videos (ask before starting the server)
- Finger rules and YOLO object links in the real system (team code)
