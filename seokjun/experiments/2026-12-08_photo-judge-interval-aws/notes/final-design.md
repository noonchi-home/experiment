# Photo keywords: final design (2026-12-06, before review)

Rules that turn what YOLO (object and person outlines), RTMW (133 body, hand and face keypoints) and Gaze-LLE (gaze) produce for each photo into keyword lines `{subject}{relation}{target}` for the judge AI to read.
Every judgment is made in **3D inside the home (metres)**, not by position in the photo (pixels). Camera position and depth come from VGGT (a model that recovers the camera path and depth from video), fitted to the home floor plan (twin `mokryeon_180b`).

- 11 keywords: holding, placed on, moving up, moving down, carrying, mouth on, looking at, sitting (lying), standing, person not visible
- Dropped: reaching, in the sink, tilting (reasons in decision 5 of `final-plan.md`)
- Rules are tuned only on the development video kw-water2; the 3 scoring videos (kw-sink, kw-tv, kw-reenter) are only scored after the rules are frozen.
- The plan and progress checklist are in `final-plan.md`, decisions and their reasons in `decisions.md`, answers in `../data/answers/`.

---

## 1. The 11 principles

| No. | Principle |
|---|---|
| 1 | The same rules for every video. No video names, seconds or scene exceptions in the code |
| 2 | Numbers are in physical units (seconds, m, degrees) with their basis written down. The basis is one of ① a decision ② a value in the team code ③ a value measured by formula on the development video (e.g. twice the jitter). No values fitted after seeing results |
| 3 | Objects move only by hand. The position and support of an object no hand touched stay fixed |
| 4 | Holding = a hand is touching. Placed on is decided by the object's position alone and can appear together with holding |
| 5 | Lifting and putting down are judged by the object's change in height |
| 6 | **If unknown, emit no line.** No 3D lines if the camera position is unknown. Two exceptions decided on 12-06: if both eyes are not visible, looking at is emitted by head direction for **furniture only** (not small objects); while the knees are not visible, **the last posture is kept** (no posture line if the knees are never visible from the start) |
| 7 | A line starts after 5 photos (0.5 s) in a row and ends after 5 photos without it |
| 8 | Scoring-video results are not opened before the rules are frozen |
| 9 | Rules and judging methods are not changed without approval |
| 10 | An object that has left the hand cannot be in mid-air. Once the fingers are clearly off, it is placed where it is. While the object is not visible, it stays held. If the object is visible but the holding hand is not, it counts as "off" (12-07) |
| 11 | **Objects do not suddenly appear or vanish.** An object exists even in photos where YOLO did not find it. For each photo, the object memory sets one "outline of this object in this photo", and every keyword looks only at that: the YOLO outline if found; if not found, for a held object the last outline moved as far as the hand moved (smaller as the hand moves away from the camera), and for an object not held its place in the home redrawn from the current camera (none if outside the photo). If the hand is not visible either, no outline (holding is kept by principle 10). No new numbers (12-07) |

## 2. Shared material for every photo

- **Camera position:** the VGGT camera path fitted to the floor plan. Available for every 0.1-second photo, the same ones the models see (uses the same photo-picking function `sample_frames_n`).
- **Depth:** how many metres a point in the photo is from the camera. Point in photo → depth → (x, y, height) in the home. "Unknown" if depth confidence is low or the point is on a transparent object.
- **3D position of the hand:** from the depth at the centre of the 21 hand points. Hands are opaque, so depth comes out well.
- **Movement of a held object = 3D position of the holding hand.** The same rule for a cup or a transparent bottle. If the hand is hidden (back turned), chest height is "estimated" from the shoulders and hips. Estimates are used only for "carrying".
- **3D position of an object not held:** set once when it is first placed, then fixed (principle 3).
- **This photo's object outline:** principle 11. Mouth on and looking at look only at this outline (`view` in `objects.py`).
- **Height of a held object:** "hand height − grip height" (hand height if the grip height is unknown). The same formula even while it rests on furniture (switching to furniture height would make the height jump when the placed judgment flickers for single photos). Unknown in photos where the object is not visible (it cannot be told whether the hand put it down and left). Moving up and down are measured with this height (12-07).

### 2.1 Keeping the same object (`objects.py`, 12-07)

How each photo's YOLO boxes get attached to object names (cup_1). There are only three steps, and the class names YOLO gives (cup, bottle) are not used for matching.

1. **(a) Prediction:** for each object, first draw the boxes it could have in this photo.
   - the last box seen, as is
   - object not in hand: its place in the home redrawn from the current camera (as far as the camera moved)
   - held object: the last outline moved as far as the holding hand moved, and boxes touched by 3 or more fingertips of the holding hand
2. **(b) Matching:** each YOLO box goes to the object whose prediction it overlaps most (IoU 0.3 or more), largest overlaps first. A box touched by fingertips counts as overlap 0.3 (it goes to another object if it overlaps that object's prediction more). The YOLO name only adds to that object's votes. A leftover box at the place of an already matched object only adds to that object's votes; one overlapping no prediction becomes a candidate. A candidate seen 5 photos in a row gets a new name.
3. **(c) Grabbing and letting go:** section 3.1. One hand holds only one object: if a held object is not visible and that hand grabs another object, that is the object it was holding (the two are merged).

- Removed (12-07): the two branches of screen-position matching and home-position matching, a held object taking the box next to the hand first, the special case for switching to the other empty hand, not taking boxes at the places of objects not in hand (12-07 patch), recent box overlap (0.5 s, 0.5), same-class screen distance (long side × 1.0, 0.3), home distance (0.5 m), the split between hand-only touch and in hand (movement of long side × 0.3), letting go when the holding hand is not visible for 5 photos, placed surfaces from YOLO furniture boxes.

---

## 3. Keyword by keyword

### 3.1 Holding `{person}{holding}{object}`

- **Meaning:** a hand is touching the object, whether in mid-air or on the table.
- **Input:** RTMW's 5 fingertips, YOLO object outline
- **Rules:**
  - Start: 5 photos (0.5 s) in a row with 3 or more fingertips touching the outline (up to 5% of the object's long side outside the outline). The time is the first photo. The same on the table or in mid-air. Photos where the object is not visible are not counted (12-07: a hand brushing past for one photo used to count as holding; now it follows principle 7)
  - Off: in a photo where the object is visible, the holding hand is not visible, or 0 fingertips touch and the hand centre is farther from the object box than "object long side × 0.3"
  - End: principle 10. Off for 5 photos in a row. Photos where the object is not visible are not counted (still held)
  - If the holding hand goes off while 3 or more fingertips of the other hand touch, that hand becomes the holding hand
  - Letting go is also timed at the first off photo (principle 7), so while off is being counted, the object is treated as not in hand: placed on is the furniture there, and height and hand position are not used
- **If unknown:** if the object is not visible, holding continues rather than ending.
- **Weak point:** if the hand stays right next to the object, holding ends late.
- **Development video example:** cup 1.5–7.3 s and 21.9–46.0 s (at 39.0–43.6 s the back is turned and it is not visible, but it is still held), bottle 12.6–21.5 s.
- **Known error (old code):** holding ended at 19.2 s while the bottle cap was being closed, giving a false line "placed on the table" at 19.2–20.9 s. Prevented by the new end condition (12-07; the false line is gone).
- **Fixed errors (12-07, new object-keeping frame):** ① sink cup: the cup seen again after the person left had no hand, so it was let go at 47.1 s (answer 46.0 s, 1.1 s late; before, it stayed held to the end). ② At 14.4 s, a bottle box labelled "cup" overlapped the bottle's prediction moved along with the hand and was attached to the bottle (the fake cup_2 is gone).

### 3.2 Placed on `{object}{placed_on}{furniture}`

- **Meaning:** the object is on a furniture top. Inside the sink bowl also counts as "placed on the sink".
- **Input:** the object's 3D position, furniture tops from the floor plan
- **Rules:**
  - Object not held (including while the holding hand is off): placed on if its fixed position is inside the top rectangle.
  - Held object: placed on if "hand height − grip height" is within the top height ± the placement tolerance. It then appears together with holding.
  - Grip height: "hand height − top height" at the moment of grabbing. Measured at every grab.
  - The grip height of an object carried in from the start is unknown, so it is decided only by principle 10 (placed once it leaves the hand).
  - The top under the hand is the furniture whose top rectangle (widened by the widening) contains the hand's floor position.
- **Numbers:** placement tolerance, top widening (section 4 below)
- **If unknown:** no line if the camera position is unknown or the hand position is "estimated".
- **Development video example:** cup on the table 5.6–22.2 s and 28.8–33.3 s, in the sink 44.8 s to the end. Bottle on the table 21.0 s to the end.

### 3.3 Moving up, moving down `{object}{moving_up}` / `{object}{moving_down}`

- **Meaning:** while the height of a held object changes
- **Input:** held object height (section 2: hand height − grip height, only in photos where the object is visible)
- **Rules:**
  - In each photo, it is moving if "current height − height 0.5 s ago" exceeds the height threshold.
  - The start and end of the line are trimmed to the photos where the height actually changed.
  - The 0.5-second window replaces the "continuity check", so this is an exception to principle 7 (the 5-photo rule).
- **If unknown:** no line if the hand height cannot be found or is "estimated". Hand height is used only in photos where the holding hand is not off and the object is visible. A hand height below the floor (height under 0) means wrong depth, so it is unknown (12-07; kw-water2 at 20.6 s, −0.22 m).
- **Weak point:** while walking, hand height sways more than 0.066 m in 0.5 s, giving false lines (kw-water2 2.1–3.5 s, 36.6–40.2 s). Small height differences, such as lowering the bottle slightly over the cup before pouring, may be missed.
- **Development video example:** cup up 22.4–23.0 s (table → mouth), down 27.8–28.8 s (mouth → table). Bottle up 13.0–13.6 s, down 20.4–21.0 s.

### 3.4 Carrying `{person}{carrying}{object}`

- **Meaning:** while a held object is taken somewhere else
- **Input:** the holding hand's 3D floor position (including "estimated")
- **Rules:** carrying once it is farther than the carrying threshold, on the floor plane, from where it was grabbed. An object resting on furniture is not being carried (measuring restarts there when the hand lifts it). If the hand is unknown, estimate from the home position of the shoulder and hip points.
- **Weak point:** when walking with the back turned, the position is "estimated" and less accurate. Once far enough, it lasts until the hand lets go, so it ends late (kw-water2 4.8 s → 7.6 s, 43.6 s → to the end).
- **Development video example:** cup 1.5–4.8 s (carried in), 35.8–43.6 s (to the kitchen). Bringing the bottle 0.5 m towards the body over the table at 13.0–13.6 s also counts as carrying (confirmed 12-06).

### 3.5 Mouth on `{person}{mouth_on}{object}`

- **Meaning:** a held container touches the mouth
- **Input:** RTMW mouth points, YOLO outline
- **Rules:** look **only at objects being held (hand touching)**. Mouth on if the mouth centre is inside that object's outline in this photo (principle 11; if not found, the outline drawn from memory). No numbers (12-06; before, hand distance 1.05 and outline margin 0.13).
- **If unknown:** no line if the mouth points are not visible.
- **Development video example:** 23.4–27.9 s. This rule gives one line at 24.3–27.7 s (start 0.9 s late, no false lines).
- **Weak point:** if the mouth point falls just outside the outline, nothing comes out (kw-water2 start 0.9 s late). If the hand wraps the object so only part of it is found, that outline does not reach the mouth: in the reading video (read_193230597, drinking from the bottle 8.5–10.0 s), principle 11 catches 8.3–9.3 s, but at 9.3–10.0 s with the bottle upended YOLO found only the bottom of the bottle, leaving a gap, and one more line appears at 10.2–10.8 s while the bottle is lowered.
- **Known error (old code):** at 10.3–11.0 s, bending the face down beside the cup on the table was emitted as mouth on. Prevented by the "only objects being held" condition.

### 3.6 Looking at `{person}{looking_at}{target}`

- **Meaning:** the gaze lands on it. Most important is "is the person watching TV" (12-06).
- **Input:** Gaze-LLE gaze point and "in frame" score, RTMW eyes, outlines
- **Rules:**
  - Looking at if the in-frame score is 0.5 or more and the gaze point is inside an object outline or a piece of furniture.
  - If both eyes are visible, both objects and furniture are targets.
  - If both eyes are not visible (back turned), only furniture is a target: a rough judgment by head direction (12-06).
- **Weak points:**
  - From behind, false "looking at furniture" lines can appear. E.g. kw-water2 at 41.5 s, "looking at the oven".
  - Whether Gaze-LLE is right from behind has not been measured yet.
- **Scoring:** lenient. If two targets are right, both are written in the answers and getting one counts as right. Times when where the person looks is not obvious are excluded from scoring.
- **Development video example:** the bottle while opening the cap 13.4–15.0 s, the cup or bottle while pouring 15.4–17.2 s. In the scoring video kw-tv, the person sits on the sofa with the back to the camera watching TV (11.0–37.0 s). Cropping the head at original size in 16 photos, both eyes were never visible; only at 23.2–24.0 s did the head turn towards the camera and the face show (not every photo was looked at).

### 3.7 Sitting, lying `{person}{sitting_on}{furniture}`

- **Meaning:** the posture and the furniture where it is held
- **Input:** RTMW shoulders, hips, knees. The 3D position of the hips.
- **Rules:**
  - As in the team code (`src/world/pose.ts`): lying if the torso tilts more than 60°, sitting if the thighs tilt more than 45°.
  - The team code's "posture unknown if the thigh in the photo is shorter than torso length × 0.5 (pointing at the camera)" is also used as is. If unknown, the last posture is kept.
  - The furniture sat on = the chair, sofa, armchair or bed whose floor rectangle (widened by the widening) on the plan contains the 3D hips; if several, the one with the nearest centre. Lying gives `{person}{lying_on}{furniture}` (the team's decision-text name).
  - Measured on kw-water2 (12-07): while sitting at 11–31 s, the hips' home position was always inside the "dining chair 1" rectangle (0.34–0.46 m from the centre; the hips are hidden by the table, so the depth is the table's front edge).
  - While the knees are not visible, the last posture is kept (12-06).
- **If unknown:** no line if the knees are never visible from the start.
- **Measured values:** on kw-water2, median thigh angle 74° while sitting, 1–2° while standing. Only 76 of the 202 sitting photos had knee scores of "visible".
- **Weak point:** if the knees are cut out of the frame entirely, as in kw-tv, a walking posture can carry on. Whether to "judge by shoulder height instead" will be decided after seeing the test results (12-06).
- **Development video example:** sitting on the dining chair 11.4–31.6 s.

### 3.8 Standing `{person}{standing_at}`

- **Meaning:** the body is upright (including walking). Which furniture it is in front of is not considered (12-06).
- **Input:** RTMW shoulders, hips, knees (as for sitting).
- **Rules:** standing if the team code's (`src/world/pose.ts`) posture is "standing" (torso 60° or less, thighs 45° or less). While the knees are not visible, the last posture is kept.
- **If unknown:** no line if the knees are never visible from the start.
- **Why it changed:** it used to be "standing in front of furniture" (3D ankles within 0.8 m of the furniture). In all 4 videos the ankles were hidden while standing, so there were 0 scoring spans, and 0.8 m had no basis either.
- **What is lost:** there is no "in front of which furniture". It cannot be used for the team code's "standing at the fridge" signal (`src/brain/keyword/triggers.ts`) or "standing at the sink, put down the cup" (`src/world/state/scene-graph.ts`).
- **Weak point:** if the knees stay out of the frame after standing up, "sitting" carries on (kw-water2 32.4–47.0 s, kw-sink 38.6–51.6 s, kw-reenter 77.0–88.4 s). As with sitting, whether to "judge by shoulder height instead" will be decided after the test results.

### 3.9 Person not visible `{person}{not_visible}`

- **Meaning:** the person is not in the frame
- **Rules:** starts when no person is detected for 5 photos in a row.
- **Development video example:** 0.0–1.0 s, 47.0–49.0 s. In the scoring video kw-reenter the person leaves the room at 35.2–50.2 s and comes back.

---

## 4. Number table

Kinds of basis: ① decision ② value in the team code ③ value measured by formula on the development video

| Name | Value | Unit | Basis | Where |
|---|---|---|---|---|
| Keypoint "visible" score (`KPT_THR`) | 2.5 | RTMW score | ① 12-05 (hidden points 1.1–2.4, visible hands 4.4–9) | all keypoints |
| Gaze "in frame" score (`INOUT_THR`) | 0.5 | score | ① 12-05 | looking at |
| Continuity | 5 | photos (0.5 s) | ① 12-05 | start and end of every keyword |
| Fingertips to start holding | 3 | count | ③ reading video: 3.8–5.0 while held, 0 while placed | holding |
| Outline touch margin | 5 | % of the object's long side | ③ same measurement | holding |
| Hand moving away (`HAND_NEAR`) | 0.3 | × the object's long side | ① 12-06 | end of holding, principle 10 |
| Box overlap (`MATCH_IOU`) | 0.3 | IoU | no recorded basis: the value used for candidate matching (`CAND_IOU`) since 12-05, reused. Which of ①②③ it is needs checking | keeping the same object (section 2.1) |
| Height comparison window | 0.5 | s | ① 12-06 | moving up and down |
| Height threshold | 0.066 | m | ③ largest 0.5-second jitter of a still holding hand's height, 0.033 × 2 (kw-water2, cup at the mouth 24–27 s, 24 pairs, 12-06) | moving up and down |
| Placement tolerance | 0.063 | m | ③ largest deviation of hand height from the median with the hand on a placed object, 0.031 × 2 (kw-water2 cup 29–33 s, 41 photos, 12-06) | placed on |
| Carrying threshold | that video's top widening + 0.205 (kw-water2 0.405, kw-tv 0.40, kw-reenter 0.385) | m | ③ floor-plan fitting error (= top widening) + largest deviation of the hand's floor position from the median, 0.103 × 2 (kw-water2 cup 29–33 s, 12-06) | carrying |
| Top widening | kw-water2 0.20, kw-tv 0.195, kw-reenter 0.18 (kw-sink excluded) | m | ③ median error of furniture pairs on that video's plan (kw-reenter: 12 pairs over two segments combined) (12-06). The code reads it from the "matched pairs" in the video folder's `camera_path.json` (`world3d.widening`) | placed on, sitting, carrying |
| Lying torso angle | 60 | degrees | ② `src/world/pose.ts` | posture |
| Sitting thigh angle | 45 | degrees | ② `src/world/pose.ts` | posture |
| Short thigh | 0.5 | × torso length | ② `src/world/pose.ts` (`THIGH_MIN`) | posture unknown |

## 5. Scoring (`../code/pilot/score_keywords.py`)

- **Hit:** a line with the same subject, relation and target overlapping at least half of the answer span's length.
- **Time difference:** difference in start and end (s). The answers were made from photos 0.2 s apart, so differences within 0.2 s count as 0.
- **False line:** a line that does not overlap any answer at all. Excluded spans (unknown) are not counted. Lines for background objects the person never touched are not counted either.
- **Names:** only the main objects (objects in the answers) are scored. It passes if each answer object has a matched name of ours. Other names of the same kind appearing at the same time (background objects such as another cup by the sink) are not used for judging. Real splits show up as misses because the new name's lines drop out of scoring (12-07). Weak point: splits shorter than half an answer span do not show.
- **Matching furniture names:** plan names are mapped before comparing: `sink_counter` to `sink`, `dining_chair` to `chair`, `coffee_table` to `dining_table`.
- **Pass bar:** hits 80% or more, median time difference 0.5 s or less, at most 1 false line per minute, a matched name for every answer object.
- **kw-water2 before the new rules:** hits 13/29 (45%), median time difference 0.3 s, 2.4 false lines per minute, names split → fail.
- **kw-water2 after the new rules (12-07, 31 answer lines):** hits 26/31 (84%) ✅, median time difference 0.3 s ✅, 8 false lines = 9.8 per minute ❌ (moving up/down 6, carrying 1, holding 1), 7 cup names and 3 bottle names ❌ → fail. Per keyword: holding 3/3, placed on 4/5, up 2/4, down 4/5, carrying 2/3, mouth on 1/1, looking at 5/5, sitting 1/1, standing 2/2, person not visible 2/2.

- **kw-water2 after the new object-keeping frame (12-07):** hits 28/31 (90%) ✅, median time difference 0.3 s ✅, 7 false lines = 8.6 per minute ❌ (moving up/down 6: cup 2.1–3.2, 3.2–3.5, 32.4–32.6, 36.6–37.3, 45.5–46.4, bottle 15.5–15.7 / holding 1: cup 11.8–12.4), 5 cup names and 4 bottle names (cup_2–5 and bottle_2–4 around the sink) ❌ → fail. Per keyword: holding 3/3, placed on 5/5, up 2/4, down 5/5, carrying 2/3, mouth on 1/1, looking at 5/5, sitting 1/1, standing 2/2, person not visible 2/2.

- **kw-water2 after holding also needs 5 photos (12-07):** hits 28/31 (90%) ✅, median time difference 0.15 s ✅, 5 false lines = 6.1 per minute ❌ (up 4: cup 3.1–3.2, 36.6–37.3, 45.5–46.4, bottle 15.5–15.7 / down 1: cup 3.2–3.5), names ✅ (the real cup and bottle stayed cup_1 and bottle_1 to the end. Under the old scoring, "one name per object", other objects around the sink were counted too and it was ❌) → fails on false lines alone. False lines removed: cup holding 11.8–12.4, cup down 32.4–32.6.

- **kw-water2 after changing object height (12-07):** hits 27/31 (87%) ✅, median time difference 0.3 s ✅, 2 false lines = 2.4 per minute ❌, names ✅ → fails on false lines alone. 3 false lines removed: cup up 3.1–3.2 and down 3.2–3.5 (hand height 1.13 → 1.28 at 3.1 and 3.2 s while the cup was not visible), bottle up 15.5–15.7 (only the single photo at 15.5 s switched to table height 0.75). Remaining false lines: cup up 36.6–37.3 (the hand rises 0.09 m while walking with it; the arm rises slightly in the photos too), cup up 45.5–45.7 (the hand gripping the cup in the sink rises 0.08 m). Newly missed line: bottle down 15.0–15.4 (by hand height it drops 0.06 m, under the 0.066 threshold. Before, it was caught thanks to the single photo at 15.5 s switching to table height).

## 6. Known limits

- 4 videos, one person, one home. Even a pass cannot say "it works in other homes with other people".
- The camera position was recovered afterwards with VGGT. The real phone app gets it in real time with AR. This difference was set aside (12-06).
- Depth does not come out well on transparent bottles, so the holding hand's position is used instead.
- Whether the judge AI (Qwen3.5-35B-A3B) can tell "pouring water" without tilting is checked separately in the judge AI test.
