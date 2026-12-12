# Target scores before the final interval experiment

Set on 2026-12-08. Set before fixing, and not changed after seeing results.

**Summary:** if the four videos beat the targets below, "interval experiment prep is done".
- Keywords: the pass bar set on 12-06, as is.
- Judge AI: must get 95% or more of the signals when the keywords are the answers. With our keywords, not more than 10 points below that score.
- Fake signals: at most 1 per minute with our keywords.

## Videos (fixed, 4)

| Video | Length | Scene | Answer signals |
|---|---|---|---|
| kw-water2 | 49.0 s | sits at the table, pours from a water bottle into a cup and drinks, puts the cup in the sink (development video) | 13 |
| kw-tv | 46.5 s | sits on the sofa, turns on the TV with the remote, watches, turns it off and leaves | 8 |
| kw-reenter | 92.9 s | drinks from a mug, leaves the room, comes back with a book and drinks again | 27 |
| kw-s3 | 116.3 s | drinks water while watching TV (the longest video, must be included) | 16 |

- The "person disappeared" at the first second of a video is left out of the answer signal count. 64 in total over the four videos.
- 12-08 correction: "person disappeared" at 47 s of kw-water2 was added to the answers (the answer-building code had missed it at the end of the video, decisions.md). The counts in this table were also corrected to the values actually counted (before, three of them included the first-second disappearance). The targets were not changed.
- All four videos have a home map (twin) and a camera path.

## Keyword targets (the 12-06 `final-plan.md` pass bar, as is)

Each video must beat all of the following.

| Item | Target | Before fixing (kw-water2 / kw-tv / kw-reenter / kw-s3) |
|---|---|---|
| Caught (our lines overlapping half or more of an answer line) | 80% or more | 84% / 44% / 75% / 64% |
| Median time difference | 0.5 s or less | 0.3 / 0.2 / 0.3 / 0.3 |
| False lines (lines overlapping no answer) | at most 1.0 per minute | 2.4 / 0.0 / 5.2 / 5.7 |
| A matched name for every answer object | yes | yes / no / yes / yes |

## Judge AI targets

Signal scoring is the same as section 10.2 of `judge-plan.md`. A signal of the same name within ±2 s of the answer time is right.

| Test set | Item | Target | Before fixing (kw-s3) |
|---|---|---|---|
| answer keywords | right signals emitted by the app | 95% or more per video | 15/16 (94%) |
| answer keywords | right signals the judge AI picked itself | 90% or more per video | 11/16 (69%) |
| answer keywords | fake signals | 0 per video | 1 |
| our keywords | right signals emitted by the app | not more than 10 points below the answer keywords | 10/16 (62%) |
| our keywords | fake signals | at most 1.0 per minute | 10–11 (about 5.4 per minute) |
| both | answer format failures (including an empty basis field) | 0 | 1 |

- "Signals emitted by the app" are what the robot actually receives: the signals the judge AI picked, plus those the app code emitted instead when the judge AI did not pick one.
- The judge AI's answers vary a little from run to run even with the same settings. So it is run 3 times, and all 3 must beat the targets.

## Stop rule

- If the same target is not beaten after three fixes, record it as "falls short" and move on. This prevents endlessly patching on exception rules.
- Targets that fall short and their reasons are written into the interval experiment report as they are.

## Limits

- Fixes are made while watching the four videos, so these scores are not scores on unseen videos.
  - Only these four videos have a home map, so there is no test video to set aside.
- The judge AI test runs on OpenRouter (DeepInfra, the FP8 version of the same model).
  - Whether it matches the GPU server's vLLM answers is checked in the short GPU trial run (task 15).
