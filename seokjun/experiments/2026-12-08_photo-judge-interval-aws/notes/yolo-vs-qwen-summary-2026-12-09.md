# Photo reading: YOLO vs Qwen (2026-12-09)

## Summary

- **On the water-drinking video (kw-water2), given the same keyword definitions and the same photos, the two were equally accurate.** Of the 31 answer keyword lines, YOLO got 18 and Qwen got 18. Median time error was 0.4 s for both.
- **YOLO is 25–33 times faster.** One photo takes 0.12 s with YOLO and 2.99–3.92 s with Qwen.
- **YOLO is the one to use for real-time keywords every 0.5 s.** Qwen cannot keep up with a 0.5 s interval.

## 1. Method

| | YOLO | Qwen |
|---|---|---|
| Photo reading | YOLOE (objects), RTMW (body joints), Gaze-LLE (gaze) + keyword rules | Qwen3.5-35B-A3B FP8 (vLLM on the same server) |
| Photos | 99 photos, every 0.5 s (full size) | The same 99 times (resized to 1280 px wide), each sent with the photo from 0.5 s earlier |
| Words and meanings | The 10 answer words | The same 10 words; the answer sheet's keyword definitions are in the prompt |
| Object names | Tracking IDs | Answered per photo: "the object the person touches (else the nearest) = _1, another = _2" |
| Furniture | From the 3D home map | Chosen from a list (dining table, dining chair, sink counter, refrigerator, couch, coffee table, TV) |
| Line building | Full rules in `keywords.py` | `qwen_rules.py`: a line starts after 2 photos in a row and ends after 1 missing photo (looking_at) or 2 (others), the same photo counts as YOLO |
| Run | Real time, with the judge AI running alongside, 3 runs | Not real time, 1 run |
| Scoring | `../code/pilot/score_keywords.py` | Same |

The 10 words: holding, placed_on, moving_up, moving_down, carrying, mouth_on, looking_at, sitting_on, standing_at, not_visible.

## 2. Accuracy

| | YOLO | Qwen |
|---|---|---|
| Lines found (of 31) | 18 | 18 |
| Lines found (of the 14 holding, mouth_on, placed_on, sitting_on, standing_at, not_visible lines) | 11 | 12 |
| False lines | 4 | 6 |
| Median time error | 0.4 s | 0.4 s |

| Relation | Answer lines | YOLO | Qwen |
|---|---|---|---|
| holding | 3 | 2 | 3 |
| placed_on | 5 | 4 | 5 |
| standing_at | 2 | 1 | 2 |
| moving_down | 5 | 2 | 3 |
| mouth_on | 1 | 1 | 1 |
| sitting_on | 1 | 1 | 1 |
| moving_up | 4 | 1 | 1 |
| not_visible | 2 | 2 | 0 |
| carrying | 3 | 1 | 0 |
| looking_at | 5 | 3 | 2 |

## 3. Speed and GPU (video streamed at real speed, judge AI every 2 s alongside, median of 3 runs)

| | YOLO every 0.5 s | Qwen every 2 s (app scene graph) |
|---|---|---|
| Time to read one photo | 0.12 s | 2.99 s |
| Capture to result | 0.12 s | 3.92 s |
| Photos read | 99 of 99 | 30 of 30 |
| Mean GPU use | 41% | 86% |
| One judge AI call | 1.09 s | 1.03 s |
| Keywords across 3 runs | Identical | Different each run |

## 4. Which one fits which situation

| Situation | Fits | Evidence |
|---|---|---|
| Real-time keywords every 0.5 s | YOLO | 0.12 s per photo; Qwen 2.99–3.92 s |
| Sharing one GPU with the judge AI | YOLO | GPU use 41% vs 86% |
| Needing the same result every time on the same video | YOLO | YOLO identical in 3 runs; app Qwen 3, 5 and 8 lines |

Without the home map, from the photos alone, Qwen found 5 of 5 placed_on lines and 1 of 1 sitting_on line.

## 5. What to align when using Qwen photo reading in the app (main 6f9b1761)

- **Words:** the app's scene graph has 7 relations (holding, mouth_on, placed_on, inside, sitting_on, lying_on, standing_at). Adding carrying, looking_at, moving_up and moving_down, and answering standing_at without furniture, gives the same words as the answer keywords.
- **Photo interval:** the app default is 2 s. Using only every 2 s photo, YOLO also drops to 11 of 31 lines.
- **Runner:** `scripts/keyword-video.ts` always sets `VLM_FACTS_ONLY=1` (keyword experiment mode), which asks in the old answer format instead of the scene graph. To measure with the scene graph, remove that line (`../code/pilot/qwen-scene.patch`).
- As the app runs now (scene graph, every 2 s), Qwen keywords found 3, 5 and 8 of 31 lines.

## 6. Photo interval: 0.2 s is the chosen interval (YOLO, 4 videos, 64 answer signals, two photos in a row to accept, judge every 2 s)

| | 0.2 s | 0.5 s |
|---|---|---|
| Signals found | 56–57 | 51 |
| False signals | 18–19 (about 3.7 per minute) | 5 (1.0 per minute) |
| Median delay | 2.7 s | 3.7 s |

- **The chosen interval is 0.2 s (on correct signals and delay).** It catches 5–6 more signals than 0.5 s and reports 1.0 s sooner. With the judge every 2 s no photo is dropped at 0.2 s (both AIs together busy 95.4%).
- **When false signals must be lowest (the robot must not act wrongly):** 0.5 s.

## 7. Files

| What | Where |
|---|---|
| Plan | `yolo-vs-qwen-plan.md` |
| Qwen with the same definitions: code and results | `../code/pilot/qwen_rules.py`, `../runs/qwen-rules-2026-12-09/` |
| App scene graph Qwen results (speed, keywords) | `photo-reading-results-current-qwen-2026-12-09.md`, `../runs/yq-scene-2026-12-09/` |
| App runner patch | `../code/pilot/qwen-scene.patch` |
| Keyword scoring sheet | `키워드-채점표-지금Qwen-2026-12-09.md` (keyword scoring sheet, current Qwen; scorer output kept as written) |
| 0.2 s re-check | `../runs/interval-2026-12-09/recheck/` |
