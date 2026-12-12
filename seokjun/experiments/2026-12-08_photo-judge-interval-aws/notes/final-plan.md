# Building the final photo-keyword design and testing on home videos — plan (written 2026-12-06, before review)

> For whoever runs this: do this plan one task at a time from the top. Record progress with the checkboxes (`- [ ]`). Do not start a task whose decision (see "To decide" below) has not been made.

**Goal:** redesign from first principles the **final** rules that extract ontology keywords with three models, YOLO, RTMW (keypoints) and Gaze-LLE (gaze), and **score** them against answer tables for 4 videos filmed in the Hanyang Mongnyeon 180B home (twin `mokryeon_180b`).

**Approach:** every judgment is made in **3D inside the home (metres)**, not by "pixels in the photo". The camera position comes from VGGT (a model that recovers the camera path and depth from video) + fitting to the twin floor plan, and the 3D positions of hands, body and objects come from VGGT depth (decided 12-06: if it works with VGGT, it is taken to work in practice). Rules are tuned on only one water-drinking video (kw-water2); the other 3 are **only scored after the rules are frozen**.

**Uses:** Python 3, the existing test code (`docs/experiments/photo-yolo-keywords/pilot/`), GPU server g6e.2xlarge (L40S), twin data (`twin/data/homes/mokryeon_180b/`).

**Basis documents:** decision log `decisions.md`, original plan `plan.md`, keyword rule plan `plan-keyword-rules.md`, answer drafts `water2-answers-draft.md` and `pilot-answers-draft.md`.

---

## Principles (apply to every task)

| No. | Principle | What it prevents |
|---|---|---|
| Principle 1 | **The same rules for every video.** No video names, seconds or scene exceptions in the code | fitting to one video |
| Principle 2 | **Numbers in physical units (seconds, m, degrees), with their basis written down.** The basis is one of three: ① a decision ② a value already in the team code ③ a value measured **by formula** on the development video, such as "twice the noise". No values fitted after seeing results | fitting numbers to results |
| Principle 3 | **Objects move only by hand.** The position and support of an object no hand touched stay fixed (decided 12-06) | camera shake looking like object movement |
| Principle 4 | **Holding = a hand is touching** (no separate touching, 12-06). **Placed on is decided by the object's position alone**, and holding is added on top (12-05) | — |
| Principle 5 | **Lifting and putting down are judged by the object's movement (change in height)** (decided 12-06) | one wrong finger photo turning into "put down" |
| Principle 6 | **If unknown, emit no line.** No 3D lines if the camera position is unknown. Two exceptions decided on 12-06: if both eyes are not visible, looking at is emitted by head direction for **furniture only** (not small objects); while the knees are not visible, **the last posture is kept** (no posture line if the knees are never visible from the start) | false lines |
| Principle 7 | **Continuity, not single photos.** A keyword starts after 5 photos (0.5 s) in a row and ends after 5 photos without it (decided 12-05) | single-photo spikes |
| Principle 8 | **Scoring-video results are not opened before the rules are frozen.** Fixes after freezing are recorded separately as "round 2" | fitting to the test |
| Principle 9 | Rules and judging methods are not changed without approval. Only what this plan says is done | changes outside the plan |
| Principle 10 | **An object that has left the hand cannot be in mid-air.** Once the fingers are clearly off (0 fingertips for 5 photos in a row and the hand centre farther from the object box than object long side × 0.3 (`HAND_NEAR`, the value used for "this object is in this hand", reversed, 12-06)), it is placed where it is. Conversely, while the hand is not visible (back turned, hidden), it stays held until putting it down is confirmed | a hidden hand turning into "put down" |
| Principle 11 | **Objects do not suddenly appear or vanish.** An object exists even in photos where YOLO did not find it. For each photo, the object memory sets one "outline of this object in this photo", and every keyword looks only at that: the YOLO outline if found; if not found, for a held object the last outline moved as far as the hand moved (smaller as the hand moves away from the camera), and for an object not held its place in the home redrawn from the current camera (none if outside the photo). If the hand is not visible either, no outline (holding is kept by principle 10). No new numbers (12-07) | keywords flickering when YOLO flickers, objects following the camera across the photo when it turns |

---

## To decide (decisions, asked one at a time before the task concerned)

| No. | To decide | Proposal | Downside of the proposal |
|---|---|---|---|
| Decision 1 | Whether lifting and putting down are emitted as **new keywords** | **Decided (12-06):** add two states, `{cup_1}{moving_up}` and `{cup_1}{moving_down}` (moving up, moving down) (11 keywords after dropping reaching, in the sink and tilting) | the word list in the judge AI's instructions must change too |
| Decision 2 | Pass bar | **Decided (12-06):** share of answer spans caught 80% or more, median start/end time difference 0.5 s or less, at most 1 false line per minute, one name per real object | with 4 videos, one or two spans can decide pass or fail |
| Decision 3 | Whether to include kw-water (31.9 s) | **Decided (12-06):** leave it out. 3 scoring videos | fewer scoring videos make the pass judgment less reliable |
| Decision 4 | Starting the server | start it once in task 4, run all models and VGGT, then stop it | about 30–45 min, about $1.4–2.1 (estimate) |
| Decision 5 | If tilting and reaching cannot be told apart on the development video | **Decided (12-06):** reaching is dropped in this version (looking back after a grab only restates the moment before it, and knowing in advance needs 3D distance). Tilting is dropped too (the back-of-hand line relative to the forearm was 171–184° when pouring and 72–150° when closing the cap, separating by only about 20°, so the number would be fitted to the video) | "reached but could not grab" (when help is needed) cannot be seen in this version |

---

## Test videos and how they are split

| Video | Length | Split | Notes |
|---|---|---|---|
| kw-water2 | 49.0 s | **development** (rules are tuned only here) | already fully seen. Answer draft exists |
| kw-sink | 53.1 s | scoring | only the kitchen is visible, so plan fitting may be hard |
| kw-tv | 46.6 s | scoring | only the back is visible while sitting |
| kw-reenter | 92.9 s | scoring | leaves the room at 35–49 s, a book appears |

About 4 min 2 s in total, about 2,420 photos at 0.1 s. Originals in `runtime/pilot-videos/` and `../noonchi-keyword/runtime/videos/` (not shared).
**Left out:** kw-water (decision 3), home routine A1 and B1 (a different home with no twin), reading and laptop (meeting room, no twin).

---

## Final design: rules per keyword

Shared material (per photo):
- **Camera:** the VGGT camera path fitted to the twin (`twin_pose.npz`). Available for every 0.1-second photo the models see.
- **Depth** = how many metres a point in the photo is from the camera. **Getting a 3D point:** a point (u, v) in the photo → that photo's VGGT depth → (x, y, height) in the home. "Unknown" if depth confidence is low or the point is on a transparent object.
- **Hand 3D:** 3D of the RTMW wrist (point 0) and 5 fingertips. Hands are opaque, so depth comes out well.
- **Only held objects have their movement measured** (principle 3). **Movement of a held object = 3D position of the holding hand** (depth at the centre of the 21 hand points, 12-06). One rule regardless of object kind (opaque or transparent). 12-06 measurement (in the photo): for the transparent bottle the hand jitters about half as much as the box (median 0.2-second jitter while pouring 3.5 px vs 6.6 px); for the opaque cup they are similar (1.6 px vs 1.0 px); both capture the movement (lifting the cup: hand 97 px, box 136 px). With two hands, the hand that grabbed first (switching hands per the existing rule). If the hand is hidden (back turned), chest height in front of the body (shoulders, hips) is **estimated** and marked "estimated"; estimates are used only for carrying, not for moving up, moving down or placed on.
- **3D position of an object not held:** set once when first placed, then fixed (principle 3). Set by the centre of the depth points inside the outline (opaque), otherwise by where the ray through the bottom centre of the box hits a twin surface (the team code's `place.ts` method).

| Keyword | Meaning | Model parts used | Rule | Numbers (basis) | If unknown |
|---|---|---|---|---|---|
| `{person}{holding}{object}` holding | a hand is touching | RTMW's 5 fingertips + YOLO outline | starts when 3 or more fingertips touch the outline (within 5% of the object's long side outside it). Ends by principle 10 (0 fingertips for 5 photos + the hand moves away, or putting down confirmed). Continues while the object or hand is hidden | 3 and 5% (reading video measurement: 3.8–5.0 while held, 0 while placed) | does not end even if the hand is not visible (principle 10). Matches the kw-water2 answer draft, cup held while the back is turned at 39–43.6 s |
| `{object}{placed_on}{furniture}` placed on | placed on a furniture top | object 3D position + twin furniture tops | object not held: placed on if its fixed position is inside the top rectangle. Held object: placed on if **object bottom height = hand height − grip height** is within the top height ± the placement tolerance (appears together with holding). Grip height = "hand height − top height" at the moment of grabbing while the object is on the top (measured at every grab). For an object carried in from the start the grip height is unknown, so it is decided only by principle 10 (placed once it leaves the hand). Placed on is never decided from an "estimated" position. The floor position must be inside the top rectangle (widening = that video's plan fitting error) | placement tolerance = twice the hand height jitter while a hand rests still on a placed object on the development video (formula). Widening = the error measured per video in task 5 | no line if the camera position is unknown |
| `{object}{moving_up}` / `{moving_down}` moving up, moving down (decision 1) | the height of a held object changes | holding hand 3D height | in each photo, there is movement if "current hand height − hand height 0.5 s ago" exceeds ± the height threshold. The line's start and end are trimmed to the photos where the hand height actually changed (12-06). The 0.5-second window replaces the continuity check, so this is **an exception to principle 7 (the 5-photo rule)** | height threshold = twice the 0.5-second jitter of a still holding hand's height on the development video (formula) | no line if hand height cannot be found or is "estimated" |
| `{person}{carrying}{object}` carrying | taking a held object somewhere else | holding hand 3D floor position (including "estimated") | farther than the carrying threshold on the floor plane from where it was grabbed | carrying threshold = plan fitting error + twice the hand floor-position jitter (formula) | — |
| `{person}{mouth_on}{object}` mouth on | a held container touches the mouth | RTMW mouth points + outline | **only objects being held (hand touching)**. The mouth centre is inside that object's outline | no numbers (12-06; the earlier 1.05 and 0.13 removed). "Only objects being held" blocks the kw-water2 fake at 10.3 s (face bent down to a cup on the table) by principle | no line if the mouth points are not visible |
| `{person}{looking_at}{target}` looking at | the gaze lands on it | Gaze-LLE gaze point and in-frame score + RTMW eyes and nose + outlines | in-frame score 0.5 or more, gaze point inside an object outline or furniture. **If both eye points are visible**, both objects and furniture; **if both eyes are not visible (back turned)**, furniture (the `FURNITURE` list) only — a rough look by head direction (12-06; in kw-tv at 11–37 s the TV is watched with only the back visible) | 0.5 (decided 12-05), eye visible 2.5 (RTMW threshold decided 12-05) | no small-object lines when the eyes are not visible. Furniture fakes such as kw-water2 at 41.5 s "looking at the oven" may come back. Whether Gaze-LLE is right from behind has never been measured |
| `{person}{sitting_on}{furniture}` sitting / lying | posture and its furniture | RTMW shoulders, hips, knees (torso and thigh angles) + hips 3D | posture by the team code's `src/world/pose.ts` rules as is (lying if the torso tilts more than 60°, sitting if the thighs exceed 45°). The furniture sat on = the twin chair or sofa whose floor rectangle (widening = fitting error) contains the hips 3D | 60° and 45° (team code) | while the knees are not visible, the last posture is kept (posture changes only when the knees are visible again, 12-06. On kw-water2 the knees were visible in 76 of 202 sitting photos, and hidden for 101 photos in a row at 20.4–30.5 s). No line if the knees are never visible from the start |
| `{person}{standing_at}` standing | the body is upright (including walking). Which furniture it is in front of is not considered (12-06) | RTMW shoulders, hips, knees (torso and thigh angles) | posture is "standing" by the same team code `src/world/pose.ts` rules as sitting (torso 60° or less, thighs 45° or less) | 60° and 45° (team code) | as for sitting: keep the last posture while the knees are not visible; no line if the knees are never visible from the start |
| `{person}{not_visible}` person not visible | the person is not in the frame | YOLO person | no person detected for 5 photos in a row | principle 7 | — |

**Keeping the same object** (the existing `world3d.py` rules) stays, with the patches cleaned up:
- Remove: "put down after 2.5 s still" (`STILL_N`, `STILL_M`, added outside the plan). Placed on is decided by height, so it is not needed.
- Remove: "held objects are checked without widening furniture" and "match by screen position within 1 s". With a held object's position set by the holding hand's 3D, they are not needed. If removing them makes the development video worse, the reason is rewritten as a principle (no scene exceptions, principle 1).
- Keep: fixed positions for objects no hand touched, disappearing only when that place is visible, switching hands when a held object goes to the other empty hand, majority vote on the class.

---

## How the answer tables are made

- **Who:** the person running this writes the draft after watching every video at 0.5 s and rewatching changes at 0.2 s, and fixes it while watching the video. Written **before seeing the models' results on the scoring videos** (principle 8).
- **Format:** a human-readable table (`answers/<video>.md`) and a file the scoring code reads (`answers/<video>.json`). Object names are written in Korean in these files (below: "머그컵" = mug, "큰 물병" = large water bottle, "얼굴 안 보임" = face not visible).

```json
{"video": "kw-sink", "objects": {"머그컵": "cup", "큰 물병": "bottle"},
 "spans": [{"s": "person", "r": "holding", "o": "머그컵", "t": [3.0, 17.2]},
           {"s": "머그컵", "r": "placed_on", "o": "dining_table", "t": [17.2, 29.0]}],
 "unknown": [{"r": "looking_at", "t": [0.0, 12.0], "why": "얼굴 안 보임"}]}
```

- **Which objects:** only objects the person touched (12-06). Lines for untouched background objects (water dispenser jug, detergent bottle etc.) are excluded from scoring. Instead, the number of object names not in the answers (possibly phantoms) is counted and only reported.
- **Spans that cannot be seen:** spans the models cannot see are written as `unknown` and excluded from scoring (12-06). For gaze, when where the person looks is not obvious (scored if it is obvious they are looking at furniture even without visible eyes, 12-06); for standing, only while standing with the knees never once visible since the person appeared (because no line is emitted if the knees are never visible from the start). Other sitting, lying and standing is written into the answers even when the knees are not visible (the last posture is kept while the knees are hidden; the answer stays even when the knees are out of frame, as in kw-tv, 12-06). The excluded time (s) is written per keyword in the results table.
- **Gaze answers:** only spans where the face is visible and where the person looks is obvious. Looking at is lenient: if two or more targets are right, they are written together as `"o": ["cup", "bottle"]`, and getting one counts as right (12-06). The most important thing for looking at is "is the person watching TV" (12-06).
- **Unclear places:** marked ❓ and decided by watching the video.

## How it is scored

- **Name matching:** for each real object in the answers, its partner is the name of ours of the same kind that overlaps most with that object's answer spans. The number of other names attached to that object besides the partner = "name splits".
- **Spans caught:** caught if a line of ours with the same subject, relation and target overlaps at least half of the answer span's length (12-06: "at least 1 s if short" was dropped as a mistake that made short answers uncatchable).
- **Time difference:** difference between the start and end of caught spans (s). The answers themselves were made from photos 0.2 s apart, so differences within 0.2 s are treated as the same.
- **False lines:** number of our lines that overlap no answer span at all (per minute), and time outside the answers (s). Lines in `unknown` spans and for background objects not in the answers are excluded.
- **Results table:** one row per video and keyword, plus a total row. Together with the numbers, a "list of wrong lines" (time, our line, answer) is attached.

---

## Tasks

### Task 1: confirm the final design as a document (review)

**File:** new `docs/experiments/photo-yolo-keywords/final-design.md`

- [x] Write out the "final design" table above as one page per keyword: meaning, input, rules, numbers and basis, unknown handling, known weak points, development video examples (which line at which second)
- [x] Number table: name, value, unit, kind of basis (① decision ② team code ③ formula), and the measurement if a formula
- [ ] Commit after review

### Task 2: 3 answer table drafts (before seeing scoring-video results)

**Files:** `docs/experiments/photo-yolo-keywords/answers/{kw-sink,kw-tv,kw-reenter}.md` and `.json`; move `water2-answers-draft.md` to `../data/answers/kw-water2.md` and `.json`

- [x] Make 0.5-second and 0.2-second photo sheets per video and write the drafts (starting from the rough spans of the earlier `pilot-answers-draft.md`, rechecked at 0.2 s)
- [x] Apply decision 1 (also write moving up and moving down spans)
- [ ] Review and fix one by one → commit

### Task 3: scoring code

**Files:** new `../code/pilot/score_keywords.py`, test `../code/pilot/tests/test_score_keywords.py`

**Builds:** `score(answer: dict, result: dict) -> dict` (per keyword: caught, answers, start difference, end difference, false lines, false-line seconds; per object: name splits), `main --answers <folder> --out <result folder>` → `<result folder>/점수표.md` (score sheet)

- [x] Tests first: lines identical to the answers → 100% caught, difference 0, 0 false lines / a line starting 0.3 s late → difference 0.3 / a line not in the answers → 1 false line / two names on the same cup → 1 split / a line inside an `unknown` span → not a false line
- [x] Confirm failure → implement → pass → commit (12-06: 12 tests, 55 in total passing. The plan furniture name `sink_counter` and the YOLO name `sink` are aligned on both sides; split names are counted separately from background names. Run with `--answers`, `--results`, `--out`)
- [x] Run once on the current kw-water2 results to check numbers come out (it is the development video, so looking is fine)

### Task 4: one server session (decision 4)

**File:** change `../code/pilot/vggt_cam.py` (save the depth map and depth confidence per photo to `depth.npz` in 16 bits)

- [x] Change on this PC and check syntax → commit (12-06: unified photo picking, frame numbers saved, depth saved with `depth3d.save_depth`. 43 tests passing)
- [x] Include `common.py` and `depth3d.py` in the files sent to the server (`vggt_cam.py` imports them)
- [x] Before starting the server (decided 12-06)
- [x] 4 videos: `run_models.py --interval 0.1 --low`, `vggt_cam.py --every 0.1` (depth at the same 0.1 s as the model photos, 12-06. kw-water2 again too)
- [x] VGGT takes a video's photos all at once, so memory grows with the photo count (estimates extrapolated from 11.5 GB at 98 photos and 16.6 GB at 197: kw-water2 490 photos about 32 GB, kw-sink 531 about 34 GB, kw-tv 466 about 31 GB, kw-reenter 929 about 55 GB). The server GPU has 48 GB, so kw-reenter is run in two parts, each fitted to the plan (12-06: split at about 46 s — between 35 and 49 s while the person is out of the room — with 4 s (40 photos) of overlap on each side; the difference in camera position between the two halves over the overlap is measured and recorded)
- [x] Download results → confirm the server is stopped → record time and money (12-06: `runtime/pilot-out/final-r0/`. Server on at 19:38:30 → shutdown started 19:58:25 (about 20 min, about $0.92) → stop confirmed 20:04:34)
- **Shifting the times of kw-reenter's two parts (confirmed 12-06):** the first part `kw-reenter-a` is the original video 0–50.0 s (frames 0–1499), so unchanged. The second part `kw-reenter-b` is the original 42.0 s to the end (frames 1260–2787), so it needs **+42.0 s on times and +1260 on frame numbers** to match the original (confirmed: from the 420th of the model results' 930 photos on, frame numbers and times match exactly). The camera position difference between the two parts over the overlapping 42.0–50.0 s (80 photos) is measured in task 5

### Task 5: check the plan fit per video (scoring videos allowed: only the camera is looked at)

- [x] Fit all 4 with `vggt_align.py` → redraw twin furniture on the photos with `vggt_check.py` (12-06; sheets at `runtime/pilot-out/final-r0/vggt/<video>/check/check_sheet.jpg`)
- [x] Record each video's furniture pair error (m) in a table (12-06, decisions.md). This becomes that video's "widening" value (principle 2 ③) — the median is used (12-06): kw-water2 0.20, kw-tv 0.195, kw-reenter 0.18 (12 pairs of the two parts combined)
- [x] Join kw-reenter's two parts (12-06): from the first part to the second at 46.0 s (`vggt_join.py`, `runtime/pilot-out/final-r0/vggt/kw-reenter/`). All 930 photos match the model results in time and frame number. At 46.0 s the camera height jumps 1.62 → 1.92 m (within 35.2–50.2 s when no one is present)
- [x] Videos whose fit failed (fewer than 3 furniture pairs, or redrawn furniture visibly elsewhere) are excluded from scoring with the reason recorded. **No manual fitting** (12-06: kw-sink excluded — the fridge was drawn above the sink and the dining chairs in mid-air)

### Task 6: implement the final design (on the development video kw-water2 only)

**Files:** new `../code/pilot/depth3d.py` (`Depth(folder).point(t, u, v) -> (x, y, height) in the home or None`), new `../code/pilot/body.py` (posture: sitting, standing, lying), change `../code/pilot/world3d.py`, `../code/pilot/keywords.py`, `../code/pilot/keywords_rules.py`; tests are `tests/test_*.py` with the same names

- [x] Check heights first (12-06): whether the home height of the cup put in the kw-water2 sink (44.8 s on) comes out near the sink height (0.9 m). If wrong, stop and report (up-direction estimate problem, decisions.md 12-06)
  - Result (12-06): counter top 0.75–0.92 m (most common 5 cm bin 0.80–0.85 m, plan 0.9 m), sink bowl bottom about 0.60 m, cup bottom in the sink bowl 0.74 m, hand on the cup 0.72 m. The height calculation is not badly off, but the cup is in the sink bowl, 0.2–0.3 m below the plan's 0.9 m top → with the current rule (held object: "hand height − grip height" = top height ± placement tolerance), "placed on the sink" at 44.8–46.0 s does not come out. Stopped to wait for a decision → 12-06: left as is. A cup put in the sink bowl is placed from when the hand lets go (principle 10)
- [x] Measure first (setting formula numbers, development video, 12-06): 0.5-second jitter of a still holding hand's height (cup at the mouth 24–27 s), hand height jitter with a hand resting on a placed object (cup 29–33 s), hand floor-position jitter → write them into the number table as "measured value × 2" and commit
  - Result (12-06, final-design section 4): height threshold 0.066 m, placement tolerance 0.063 m, carrying threshold = that video's widening + 0.205 m (kw-water2 0.405)
- [x] Per keyword: test first → confirm failure → implement → pass → commit (one commit per keyword) (12-07: person not visible; sitting, lying and standing in `body.py`; moving up, moving down and carrying in `motion.py`; letting go and placed while held in `world3d.py`; looking at. 113 tests passing)
- [x] Remove the three patches, then compare development-video scores (record the numbers both before and after) (12-07: before 26/31 with 8 false lines, after 26/31 with 8 false lines. Line times are more accurate; decisions.md)
- [ ] Development-video score sheet and combined video → check (12-07 video `runtime/pilot-out/final-r0/models/keywords-3d/kw-water2-all-h264.mp4`, 2 remaining problems waiting for a decision)

### Task 7: freeze and score (round 1)

- [ ] Freeze the rules: mark "round 1 frozen" on the commit (`git tag keywords-final-r1`)
- [ ] Keywords for the 4 videos → scoring → `runtime/pilot-out/final-r1/점수표.md` (score sheet)
- [ ] Report against the decision 2 pass bar: pass or fail per keyword, list of wrong lines, cause per video (model could not see / rule wrong / answer unclear)
- [ ] Record the results in `decisions.md` and commit

### Task 8: fixes (round 2, only if needed, later)

- [ ] Only causes classed as "rule wrong", fixed by principle (no scene exceptions)
- [ ] Rescore all 4 videos, record next to round 1, marked "round 2 is after seeing the scoring videos"

---

## Risks the tests cannot catch (look at these in review)

1. **Videos with a wrong plan fit:** if furniture is off by more than 0.5 m, placed on and sitting are all wrong → apply the exclusion rule of task 5 first.
2. **When the holding hand is hidden (back turned):** RTMW may guess the hand position → treat it as "estimated" whenever the body is turned away (both eyes and nose not visible), even if the hand score says "visible".
3. **Scenes with two people:** "there is always one person in the photo" (decided 12-04), so no picking is built → if two people appear in a video, note it in the results table.
4. **Objects moved out of frame:** principle 3 leaves their position fixed → they disappear if their place is visible and they are missing for 3 s (existing rule).
5. **Scale error of VGGT depth:** if the fit scale differs per video, the "height threshold" means something different per video → record each video's fit scale and its reproduced table height (difference from 0.75 m) in the task 5 table.

## Time and money (estimate)

- Server: once in task 4, about 30–45 min ≈ $1.4–2.1 ($2.7565 per hour). Round 4 (kw-water2, models + VGGT) took about 6 min.
- Answer tables: drafts of the 3 videos on this PC. Fixing them takes the most time.
- Everything else on this PC, no money.

## Not done this time

- Noticing reaching before a grab by 3D distance (including "reached but could not grab") — after depth maps exist.
- Feeding the keywords to the judge AI to see whether it gets "drinking" — after this plan. **Also check whether it gets "pouring water" without tilting**; if not, bring tilting back (12-06).
- The 178-version interval experiment — after that.
- Attaching to the team's real-time code, receiving phone depth — after that.
- Videos from other homes (A1, B1), meeting room videos — no twin.

## Downsides

- 1 development video and 3 scoring videos, one person, one home. Even a pass cannot say "it works in other homes with other people".
- VGGT depth is computed all at once after filming. Real use needs depth from the phone or robot (the team's app does not receive it now).
- Reaching and tilting were dropped (decision 5). "Pouring" must be inferred by the judge AI from the flow.
