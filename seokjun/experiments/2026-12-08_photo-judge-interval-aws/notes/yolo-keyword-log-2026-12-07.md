# Photo AI (YOLO) keyword log (2026-12-07, final round 3)

For presentation slides. The full keyword logs the photo AI produced on 3 videos, with scores.

## Models and speed

| Task | Model | Time per photo (median, NVIDIA L40S) |
|---|---|---|
| finding and tracking objects | YOLOE-26l-seg (14 object classes) | about 27.5 ms |
| body points | RTMW | about 7.7 ms |
| gaze | Gaze-LLE | about 40 ms |

- One photo is processed every 0.1 s. kw-water2 has 491 photos, kw-tv 466, kw-reenter 930.
- Keywords are built by combining the photo AI results with the camera position (fitted to the home's 3D floor plan).
- Time sources: YOLOE from the 12-07 GPU run log, RTMW and Gaze-LLE from the 12-05 GPU test log.

## How to read the keywords

- `{person}{holding}{cup_2}`: the person is holding cup 2
- `{cup_2}{placed_on}{dining_table}`: cup 2 is placed on the dining table
- `{person}{looking_at}{cup_2}`: the person is looking at cup 2 (gaze)
- `{cup_2}{moving_up}`: cup 2 is moving up
- `start` is when the state began, `end` when it ended, `[ongoing]` means it lasted to the end of the video.
- The logs below are the program's output as written; `초` means seconds.

## Scores against the answers

Compared with the answer keywords a person wrote by watching the video.

| Video | Content | Lines caught | False lines (invented) |
|---|---|---|---|
| kw-water2 (49 s) | drinking water | 26 / 31 (84%) | 2 |
| kw-tv (47 s) | watching TV | 7 / 16 (44%) | 0 |
| kw-reenter (93 s) | leaving, coming back and drinking again | 39 / 52 (75%) | 8 |
| **Total** | | **72 / 99 (73%)** | **10** |

- The median time off from the answers is 0.2–0.3 s per video.
- Why kw-tv is low: the remote was never found, so all 9 remote-related lines were missed.

**Caution (please state alongside)**
- Our pass bar is "80% or more of answer lines caught, at most 1 false line per minute". **All three videos fall short** (false lines per minute: kw-water2 2.4, kw-tv 0, kw-reenter 5.2).
- These scores come after fixing the rules while watching these three videos, so **they are not scores on unseen videos.** There is no test on unseen videos yet.

## Keyword log: kw-water2 (drinking water, 49 s)

```
  0.0초 start {person}{not_visible}
  0.4초 start {cup_1}{placed_on}{sink_counter}
  0.8초 end   {person}{not_visible}
  1.2초 start {person}{standing_at}
  2.2초 start {person}{holding}{cup_2}
  2.9초 start {person}{carrying}{cup_2}
  4.2초 start {cup_2}{moving_down}
  5.2초 start {person}{looking_at}{cup_2}
  5.5초 start {bottle_1}{placed_on}{dining_table}
  6.1초 end   {cup_2}{moving_down}
  7.2초 end   {person}{carrying}{cup_2}
  7.2초 start {cup_2}{placed_on}{dining_table}
  7.4초 end   {person}{looking_at}{cup_2}
  7.5초 start {person}{looking_at}{chair}
  7.6초 end   {person}{holding}{cup_2}
  8.0초 end   {person}{looking_at}{chair}
  8.8초 start {person}{looking_at}{cup_2}
  9.3초 start {person}{looking_at}{dining_table}
  9.8초 start {bottle_2}{placed_on}{dining_table}
 10.2초 end   {person}{looking_at}{dining_table}
 10.4초 start {cup_3}{placed_on}{dining_table}
 11.5초 end   {person}{standing_at}
 11.5초 start {person}{sitting_on}{dining_chair}
 12.1초 end   {person}{looking_at}{cup_2}
 12.1초 start {person}{looking_at}{bottle_1}
 12.3초 start {person}{holding}{bottle_1}
 13.4초 start {bottle_1}{moving_up}
 13.5초 end   {bottle_1}{placed_on}{dining_table}
 13.7초 end   {bottle_1}{moving_up}
 15.7초 end   {person}{looking_at}{bottle_1}
 15.8초 end   {bottle_2}{placed_on}{dining_table}
 15.8초 start {person}{looking_at}{cup_2}
 17.8초 end   {person}{looking_at}{cup_2}
 17.8초 start {person}{looking_at}{bottle_1}
 20.5초 start {bottle_1}{moving_down}
 20.7초 end   {person}{looking_at}{bottle_1}
 20.7초 start {person}{looking_at}{cup_2}
 20.9초 start {bottle_1}{placed_on}{dining_table}
 21.2초 end   {bottle_1}{moving_down}
 21.7초 start {person}{holding}{cup_2}
 22.0초 end   {person}{holding}{bottle_1}
 22.1초 start {cup_2}{moving_up}
 22.4초 end   {cup_2}{placed_on}{dining_table}
 23.5초 end   {cup_2}{moving_up}
 23.7초 start {bottle_3}{placed_on}{dining_table}
 23.7초 start {person}{mouth_on}{cup_2}
 27.5초 start {cup_2}{moving_down}
 27.9초 end   {person}{mouth_on}{cup_2}
 28.7초 start {cup_2}{placed_on}{dining_table}
 29.0초 end   {cup_2}{moving_down}
 29.5초 end   {person}{looking_at}{cup_2}
 29.5초 start {person}{looking_at}{dining_table}
 30.8초 end   {person}{looking_at}{dining_table}
 30.8초 start {person}{looking_at}{cup_2}
 31.4초 end   {person}{sitting_on}{dining_chair}
 31.4초 start {person}{standing_at}
 32.8초 end   {person}{looking_at}{cup_2}
 32.9초 start {cup_2}{moving_up}
 33.2초 end   {cup_2}{placed_on}{dining_table}
 33.8초 end   {cup_2}{moving_up}
 35.5초 start {person}{looking_at}{cup_2}
 36.1초 end   {person}{looking_at}{cup_2}
 36.6초 start {cup_2}{moving_up}
 36.6초 start {person}{carrying}{cup_2}
 37.3초 end   {cup_2}{moving_up}
 38.1초 end   {cup_1}{placed_on}{sink_counter}
 38.7초 start {cup_1}{placed_on}{sink_counter}
 39.6초 start {bowl_1}{placed_on}{sink_counter}
 41.3초 start {person}{looking_at}{refrigerator}
 41.7초 end   {cup_1}{placed_on}{sink_counter}
 42.2초 end   {person}{looking_at}{refrigerator}
 42.8초 end   {bowl_1}{placed_on}{sink_counter}
 43.0초 start {bowl_3}{placed_on}{sink_counter}
 43.2초 start {bowl_2}{placed_on}{sink_counter}
 43.5초 start {bowl_1}{placed_on}{sink_counter}
 44.0초 start {person}{looking_at}{bowl_3}
 44.5초 end   {person}{looking_at}{bowl_3}
 44.5초 start {bottle_4}{placed_on}{sink_counter}
 44.6초 end   {bowl_3}{placed_on}{sink_counter}
 44.6초 start {person}{looking_at}{cup_2}
 45.5초 start {cup_2}{moving_up}
 45.6초 end   {bowl_2}{placed_on}{sink_counter}
 45.6초 rename {bowl_2}{renamed_to}{cup_5}
 45.6초 start {cup_4}{placed_on}{sink_counter}
 45.6초 start {cup_5}{placed_on}{sink_counter}
 45.9초 end   {person}{looking_at}{cup_2}
 46.0초 start {bottle_2}{placed_on}{dining_table}
 46.3초 end   {cup_2}{moving_up}
 46.4초 end   {person}{carrying}{cup_2}
 46.4초 start {cup_2}{placed_on}{sink_counter}
 46.7초 start {cup_6}{placed_on}{sink_counter}
 46.8초 end   {person}{holding}{cup_2}
 46.8초 end   {person}{standing_at}
 46.8초 start {person}{not_visible}
 48.2초 start {cup_7}{placed_on}{sink_counter}
[ongoing] {cup_3}{placed_on}{dining_table} since 10.4초
[ongoing] {bottle_1}{placed_on}{dining_table} since 20.9초
[ongoing] {bottle_3}{placed_on}{dining_table} since 23.7초
[ongoing] {bowl_1}{placed_on}{sink_counter} since 43.5초
[ongoing] {bottle_4}{placed_on}{sink_counter} since 44.5초
[ongoing] {cup_4}{placed_on}{sink_counter} since 45.6초
[ongoing] {cup_5}{placed_on}{sink_counter} since 45.6초
[ongoing] {bottle_2}{placed_on}{dining_table} since 46.0초
[ongoing] {cup_2}{placed_on}{sink_counter} since 46.4초
[ongoing] {cup_6}{placed_on}{sink_counter} since 46.7초
[ongoing] {person}{not_visible} since 46.8초
[ongoing] {cup_7}{placed_on}{sink_counter} since 48.2초
```

## Keyword log: kw-tv (watching TV, 47 s)

```
  0.0초 start {person}{not_visible}
  0.5초 start {laptop_1}{placed_on}{dining_table}
  1.0초 start {bottle_1}{placed_on}{dining_table}
  1.1초 end   {person}{not_visible}
  1.5초 start {person}{standing_at}
  8.2초 start {person}{looking_at}{tv}
  9.6초 end   {person}{looking_at}{tv}
 10.3초 start {person}{looking_at}{tv}
 10.5초 end   {person}{standing_at}
 10.5초 start {person}{sitting_on}{sofa}
 23.1초 end   {person}{looking_at}{tv}
 24.4초 start {person}{looking_at}{tv}
 36.8초 end   {person}{looking_at}{tv}
 37.8초 start {person}{looking_at}{tv}
 39.0초 end   {person}{looking_at}{tv}
 40.2초 end   {person}{sitting_on}{sofa}
 40.2초 start {person}{standing_at}
 43.7초 end   {bottle_1}{placed_on}{dining_table}
 45.4초 end   {person}{standing_at}
 45.8초 start {person}{not_visible}
[ongoing] {laptop_1}{placed_on}{dining_table} since 0.5초
[ongoing] {person}{not_visible} since 45.8초
```

## Keyword log: kw-reenter (leaving, coming back and drinking again, 93 s)

```
  0.0초 start {person}{not_visible}
  0.9초 end   {person}{not_visible}
  1.2초 start {person}{standing_at}
  2.6초 start {person}{holding}{cup_1}
  3.5초 start {person}{carrying}{cup_1}
  4.3초 start {bottle_1}{placed_on}{dining_table}
  4.6초 start {cup_1}{moving_down}
  5.5초 start {person}{looking_at}{cup_1}
  6.0초 end   {cup_1}{moving_down}
  6.8초 end   {person}{looking_at}{cup_1}
  6.8초 start {cup_2}{placed_on}{dining_table}
  7.2초 end   {person}{carrying}{cup_1}
  7.2초 start {cup_1}{placed_on}{dining_table}
  7.6초 end   {person}{holding}{cup_1}
  9.0초 start {person}{looking_at}{cup_1}
  9.9초 end   {person}{standing_at}
  9.9초 start {person}{sitting_on}{dining_chair}
 10.5초 end   {person}{looking_at}{cup_1}
 10.7초 start {person}{holding}{bottle_1}
 11.1초 start {bottle_1}{moving_up}
 11.4초 end   {bottle_1}{placed_on}{dining_table}
 11.5초 end   {bottle_1}{moving_up}
 11.7초 start {person}{carrying}{bottle_1}
 12.4초 end   {person}{carrying}{bottle_1}
 12.5초 start {bottle_1}{moving_up}
 12.7초 start {person}{looking_at}{bottle_1}
 13.0초 end   {bottle_1}{moving_up}
 13.3초 end   {person}{sitting_on}{dining_chair}
 13.3초 start {person}{standing_at}
 13.9초 start {person}{carrying}{bottle_1}
 14.5초 end   {person}{looking_at}{bottle_1}
 14.5초 start {person}{looking_at}{cup_1}
 15.9초 end   {person}{standing_at}
 15.9초 start {person}{sitting_on}{dining_chair}
 17.1초 end   {person}{carrying}{bottle_1}
 17.2초 end   {person}{looking_at}{cup_1}
 17.5초 start {person}{looking_at}{bottle_1}
 19.8초 start {bottle_1}{moving_down}
 20.2초 start {bottle_1}{placed_on}{dining_table}
 20.5초 end   {bottle_1}{moving_down}
 20.9초 end   {person}{looking_at}{bottle_1}
 20.9초 start {person}{looking_at}{cup_1}
 21.0초 start {person}{holding}{cup_1}
 21.4초 end   {person}{holding}{bottle_1}
 21.6초 start {cup_1}{moving_up}
 21.8초 end   {cup_1}{placed_on}{dining_table}
 22.4초 start {person}{mouth_on}{cup_1}
 22.7초 end   {cup_1}{moving_up}
 23.0초 start {cup_1}{moving_up}
 23.5초 end   {cup_1}{moving_up}
 24.6초 end   {cup_2}{placed_on}{dining_table}
 24.7초 start {cup_1}{moving_down}
 25.2초 end   {person}{mouth_on}{cup_1}
 25.9초 start {cup_1}{placed_on}{dining_table}
 26.2초 end   {cup_1}{moving_down}
 27.6초 end   {person}{holding}{cup_1}
 28.5초 end   {person}{looking_at}{cup_1}
 28.9초 end   {person}{sitting_on}{dining_chair}
 28.9초 start {person}{standing_at}
 35.3초 end   {person}{standing_at}
 35.3초 start {person}{not_visible}
 42.4초 start {cup_3}{placed_on}{dining_table}
 45.3초 end   {cup_3}{placed_on}{dining_table}
 45.3초 start {bottle_2}{placed_on}{dining_table}
 45.3초 rename {cup_3}{renamed_to}{bottle_2}
 48.7초 end   {bottle_2}{placed_on}{dining_table}
 50.0초 end   {person}{not_visible}
 50.3초 start {person}{standing_at}
 50.4초 start {cup_4}{placed_on}{dining_table}
 51.2초 start {person}{holding}{book_2}
 51.5초 start {person}{looking_at}{book_2}
 51.7초 start {bottle_2}{placed_on}{dining_table}
 52.3초 start {person}{carrying}{book_2}
 52.4초 end   {person}{looking_at}{book_2}
 52.9초 end   {person}{carrying}{book_2}
 52.9초 end   {person}{holding}{book_2}
 53.2초 start {book_2}{placed_on}{dining_table}
 53.4초 start {person}{looking_at}{cup_1}
 53.9초 end   {person}{looking_at}{cup_1}
 53.9초 start {person}{looking_at}{book_2}
 55.2초 end   {bottle_2}{placed_on}{dining_table}
 55.5초 end   {person}{looking_at}{book_2}
 55.5초 start {person}{looking_at}{dining_table}
 56.6초 end   {person}{looking_at}{dining_table}
 57.6초 start {person}{looking_at}{dining_table}
 58.6초 end   {person}{looking_at}{dining_table}
 58.8초 end   {person}{standing_at}
 58.8초 start {person}{sitting_on}{dining_chair}
 59.1초 start {person}{holding}{bottle_1}
 59.1초 start {person}{looking_at}{bottle_1}
 61.6초 end   {person}{looking_at}{bottle_1}
 61.6초 start {person}{looking_at}{cup_1}
 62.3초 end   {bottle_1}{placed_on}{dining_table}
 64.2초 end   {person}{looking_at}{cup_1}
 66.3초 start {bottle_1}{moving_down}
 66.5초 start {bottle_1}{placed_on}{dining_table}
 66.6초 start {person}{looking_at}{bottle_1}
 67.0초 end   {bottle_1}{moving_down}
 67.2초 end   {person}{looking_at}{bottle_1}
 67.3초 start {person}{looking_at}{cup_1}
 67.4초 start {person}{holding}{cup_1}
 67.8초 end   {person}{holding}{bottle_1}
 67.8초 start {cup_1}{moving_up}
 68.5초 end   {cup_1}{placed_on}{dining_table}
 68.8초 start {person}{mouth_on}{cup_1}
 69.3초 end   {cup_1}{moving_up}
 70.0초 end   {person}{looking_at}{cup_1}
 70.7초 end   {cup_4}{placed_on}{dining_table}
 70.9초 start {cup_1}{moving_down}
 71.4초 end   {person}{mouth_on}{cup_1}
 72.0초 start {cup_1}{placed_on}{dining_table}
 72.2초 start {person}{looking_at}{dining_table}
 72.4초 end   {cup_1}{moving_down}
 73.7초 end   {person}{holding}{cup_1}
 75.1초 end   {person}{looking_at}{dining_table}
 75.3초 start {person}{looking_at}{cup_1}
 75.5초 start {person}{holding}{cup_1}
 76.1초 start {cup_1}{moving_up}
 76.2초 end   {person}{sitting_on}{dining_chair}
 76.2초 start {cup_4}{placed_on}{dining_table}
 76.2초 start {person}{standing_at}
 76.4초 end   {cup_1}{placed_on}{dining_table}
 76.8초 end   {person}{looking_at}{cup_1}
 77.2초 end   {cup_1}{moving_up}
 77.3초 start {person}{carrying}{cup_1}
 78.6초 end   {person}{carrying}{cup_1}
 78.6초 end   {person}{holding}{cup_1}
 78.7초 start {person}{looking_at}{cup_1}
 78.8초 start {person}{holding}{cup_1}
 79.9초 end   {person}{looking_at}{cup_1}
 80.0초 start {cup_1}{moving_up}
 80.1초 start {person}{carrying}{cup_1}
 81.4초 end   {cup_1}{moving_up}
 82.0초 start {bowl_1}{placed_on}{sink_counter}
 82.1초 end   {person}{standing_at}
 82.7초 start {bowl_2}{placed_on}{sink_counter}
 85.0초 end   {bowl_1}{placed_on}{sink_counter}
 86.1초 end   {bowl_2}{placed_on}{sink_counter}
 86.6초 start {cup_1}{moving_up}
 86.8초 start {cup_5}{placed_on}{sink_counter}
 86.8초 start {person}{looking_at}{cup_1}
 87.3초 start {bottle_4}{placed_on}{sink_counter}
 87.3초 start {bowl_1}{placed_on}{sink_counter}
 87.4초 end   {cup_1}{moving_up}
 87.5초 end   {person}{carrying}{cup_1}
 87.5초 end   {person}{looking_at}{cup_1}
 87.5초 start {cup_1}{placed_on}{sink_counter}
 87.9초 end   {person}{holding}{cup_1}
 88.4초 start {person}{not_visible}
 88.5초 start {cup_6}{placed_on}{sink_counter}
 90.4초 end   {bowl_1}{placed_on}{sink_counter}
 90.4초 start {bottle_5}{placed_on}{sink_counter}
 92.2초 start {bowl_4}{placed_on}{induction_counter}
[ongoing] {book_2}{placed_on}{dining_table} since 53.2초
[ongoing] {bottle_1}{placed_on}{dining_table} since 66.5초
[ongoing] {cup_4}{placed_on}{dining_table} since 76.2초
[ongoing] {cup_5}{placed_on}{sink_counter} since 86.8초
[ongoing] {bottle_4}{placed_on}{sink_counter} since 87.3초
[ongoing] {cup_1}{placed_on}{sink_counter} since 87.5초
[ongoing] {person}{not_visible} since 88.4초
[ongoing] {cup_6}{placed_on}{sink_counter} since 88.5초
[ongoing] {bottle_5}{placed_on}{sink_counter} since 90.4초
[ongoing] {bowl_4}{placed_on}{induction_counter} since 92.2초
```
