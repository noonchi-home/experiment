# YOLO photo keyword improvements (2026-12-10)

Korean version: `키워드-개선-2026-12-10.md`.

## Summary

- Fixed the home map (living-room table position), three lines missing from the answer sheets, and added three common-sense rules.
- On the same answer sheets (4 videos, 130 answer keyword lines): **recall 70.8% → 73.1%, precision 84.4% → 86.4%, F1 77.0% → 79.2%**.
- Setting: a photo every 0.2 s; a line starts after 2 photos in a row (0.4 s); a line ends after 0.5 s unseen (`looking_at`) or 1.0 s (other lines).

## 1. How the score is measured

| Score | Meaning | Formula |
|---|---|---|
| Recall | Share of answer lines caught | caught answer lines ÷ answer lines |
| Precision | Share of produced lines that are right | correct lines ÷ (correct lines + false lines) |
| F1 | Both together | 2 × precision × recall ÷ (precision + recall) |

- **Correct:** a line with the same subject, relation and object covers at least half of the answer line's time.
- **False line:** a line that does not overlap any answer line of the same meaning.
- Answer lines = caught + missed, and produced lines = correct + false, each adding up to 100%.
- This is not object-detection mAP50: mAP50 needs ground-truth boxes per photo and confidence scores, while we score time lines of "what happened when". Precision, recall and F1 at 50% time overlap are what temporal action detection uses.
- Scorer: `../code/pilot/score_keywords.py`.

## 2. Results

| | Before | After |
|---|---|---|
| Caught (of 130 answer lines) | 92 | **95** |
| False lines | 17 | **15** |
| Recall | 70.8% | **73.1%** |
| Precision | 84.4% | **86.4%** |
| F1 | 77.0% | **79.2%** |

| Video | Before | After |
|---|---|---|
| kw-water2 (drinking water) | 23/31, 3 false | 23/31, 3 false |
| kw-reenter (water, book, re-entering) | 40/53, 8 false | **43/53**, 9 false |
| kw-tv (watching TV) | 8/16, 2 false | **9/16, 0 false** |
| kw-s3 (long video) | 21/30, 4 false | 20/30, **3 false** |

| Relation | Answer lines | Caught (before → after) | False (before → after) |
|---|---|---|---|
| placed_on | 23 | 17 → **19** | 1 → 1 |
| moving_down | 22 | 11 → 11 | 2 → 2 |
| looking_at | 16 | 12 → 12 | 0 → 0 |
| moving_up | 16 | 8 → 8 | 4 → 4 |
| holding | 15 | 12 → 12 | 2 → 2 |
| standing_at | 11 | 10 → 10 | 1 → 1 |
| not_visible | 9 | 9 → 9 | 1 → 1 |
| carrying | 7 | 4 → **5** | 5 → **3** |
| sitting_on | 7 | 5 → 5 | 1 → 1 |
| mouth_on | 4 | 4 → 4 | 0 → 0 |

## 3. What changed

### 3-1. Home map: living-room table position

- The 3D position of the remote resting on the table (YOLO box + depth) was measured in two videos: kw-tv x 8.02–8.36 (165 photos), kw-s3 x 8.40–8.64 (47 photos). The twin living-room table spanned x 8.92–9.54.
- The table centre moved from x 9.23 to **8.35** (app repo `twin/data/homes/mokryeon_180b/placement.json`, patch `../code/pilot/twin-coffee-table.patch`).
- The two armchairs and the TV stand stay: in three videos (kw-s3, kw-water2, kw-reenter) their 3D points sit on the twin positions.
- Effect: kw-tv's two "remote on the table" lines are caught and two false "carrying" lines are gone.

### 3-2. Answer sheets: three missing motions

Added after watching the video every 0.2 s.

| Video | Line | Time (s) | Scene |
|---|---|---|---|
| kw-reenter | book moving_down | 52.2–52.6 | walking in, lowers the book from chest to waist |
| kw-s3 | bottle moving_down | 14.6–15.0 | lowers the bottle to pour into the cup |
| kw-s3 | bottle moving_up | 15.2–15.6 | lifts the bottle after pouring |

- This matches kw-reenter's answers, which record the lowering and lifting around pouring.
- Tilting the cup while drinking is not recorded as moving up or down in any of the four videos.

### 3-3. Common-sense rules (`../code/pilot/objects.py`, `../code/pilot/keywords.py`, 263 tests pass)

| Rule | Content | Effect |
|---|---|---|
| ① Hidden hand | If the holding hand is not visible, an object in the air stays held ("unknown"), while an object on furniture counts as put down | Common-sense behaviour (no score change on these videos) |
| ② Object back at the hand | When a held object reappears next to the holding hand (or in the air while the hand is hidden), it is the same object still in hand; only far from the hand or on furniture is it "put down meanwhile" | kw-reenter's mug keeps one name (cup_1) while the person walks with their back turned → holding, carrying and in-the-sink lines caught |
| ⑤ While drinking | The part of an up or down line while the mouth is on the same object is cut (a lift to the mouth ends when the mouth touches, a lowering starts when the mouth leaves) | kw-s3's false "moving up" from tilting while drinking is gone |

## 4. Next improvements

The 50 remaining lines (35 missed + 15 false) were checked against the video and grouped by cause.

| Item | Lines | Approach |
|---|---|---|
| Hidden by hands or body (clear bottle, back turned, door frame) | 11 | Lower the YOLO confidence threshold to 0.1–0.15 for cups, bottles and remotes only |
| Holding small objects (remote, far-away cup) | 9 | For small objects, count the hand centre touching the box as holding |
| Up or down shorter than 1 s | 6 | Shorten the 0.5 s height window |
| Hand motion while seated (opening a cap, reaching out) read as carrying or moving | 5 | Count carrying only when the body (hips) moves |
| Fast camera turns or height wobble while walking | 5 | Ignore height changes while the camera turns fast |
| Same object under another name (cup moved to the sink, cup read as bottle) | 3 | Apply "objects do not move by themselves" after putting down too, like rule ② |
| Far-away seating or legs out of frame | 3 | Check the hip height for the seat |
| Camera height | 2 | Measure the top of furniture with known height (living-room table 0.42 m, etc.) with depth in each video and correct the camera height |
| Book lowered read as raised | 2 | Check height measurement while walking towards the camera |
| Hand passing in front of another object | 2 | Confirm with the hand–object distance in the home |
| Gaze switching between a cup and a bottle in hand | 1 | Join short switches when both are in hand |
| "Standing" from knees hidden behind the table | 1 | Decide standing up by whether the hips rise above the table top |

## 5. Files

| What | Where |
|---|---|
| Changed code and tests | `../code/pilot/objects.py`, `../code/pilot/keywords.py`, `../code/pilot/tests/test_objects.py`, `../code/pilot/tests/test_keywords.py` |
| Map patch | `../code/pilot/twin-coffee-table.patch` |
| Answer sheets | `../data/answers/kw-reenter.json`, `../data/answers/kw-reenter.md`, `../data/answers/kw-s3.json` |
| Keywords and scores after the fixes | `../runs/keyword-fix-2026-12-10/` |
| Decision log | `decisions.md` (12-10 rows) |
