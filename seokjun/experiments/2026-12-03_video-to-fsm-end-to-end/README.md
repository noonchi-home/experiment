# Video to User FSM, End to End — Can the Robot Notice Drinking? (2026-12-03)

**Report: [report.pdf](report.pdf)** (2 pages)

For the first time, I ran real home videos through the whole chain: photo AI → judgment text (scene-graph lines) → user FSM. Before the fixes, the water video never produced a drinking line in 4 runs. After two fixes, 7 of 10 drinking scenes were caught with 0 false drinking lines, and the FSM's day judge started picking "drinking started → drinking ongoing". Asking posture and place separately raised seated time from 27 to 102 of 109 truly seated seconds.

## Why I ran this experiment

- The photo AI scene graph (noonchi PR #6) and the user FSM (noonchi PR #7, #8) had each been tested alone. I wanted to see whether they work together on real videos.
- The answer key is the timeline in `notes/keyword-video-2026-12-01/answer-timeline.md`, made before the runs.

## What I did

- Five home videos: water, water 2, sink, leave and re-enter, TV (no drinking).
- Photo AI: OpenRouter `openai/gpt-5.4-mini`, thinking off (one run used `qwen/qwen3.5-9b`). A photo every 2 s, or every 1 s with `VLM_FRAME_MS=1000`.
- FSM day judge: DeepSeek `deepseek-flash`, one day at a time.
- Scoring rule, fixed before the runs: a drinking scene is caught if a `{person}{drinking_from}{…}` line starts within the true drinking span (2 s before to 4 s after). Any other drinking line is a false drinking line.

### Fixes

1. **`mouth_on` description.** Changed from "mouth on something, not drinking" to "lips on something that is not a drink container" (`src/world/vocab.ts`). Whether someone is drinking cannot be told from one photo, so the photo AI is no longer asked that.
2. **Confirming person relations.** The `contact` and `posture_rel` facets are confirmed when the same value appears in 2 of the last 3 answers, instead of twice in a row (`src/world/state/facts.ts`, test `tests/world-vote.test.ts`).
3. **Posture and place asked separately** (run 7). Instead of one of 12 combined words such as "sitting on chair" or "standing at table", the photo AI answers posture (standing, sitting, lying) and place (`on_*`, `at_*`) separately, and the judgment text joins them, for example `{person}{sitting_on}{chair}` (`src/observe/scene.ts`, `src/brain/keyword/text.ts`, `src/world/vocab.ts`).

## Results

### Before the fixes

| Folder | Setup | Result |
|---|---|---|
| `kw-water.*`, `replay/` | gpt-5.4-mini, 2 s | No drinking line. The FSM picked the end of pouring as "drinking stopped" 3 times |
| `run2-gpt54mini/` | same, again | No drinking line |
| `run3-qwen35-9b/` | qwen3.5-9b, 2 s | No cup-held or pouring line either; wrote a phone that is not in the video |
| `run4-gpt54mini-1s/` | gpt-5.4-mini, 1 s | Sitting caught (0:07–0:22). Drinking split into "drinking" at 0:15 and "mouth on" at 0:16, so no line |

The photo AI did see the drinking photo, but only in one photo (2 s), or split across two answers (1 s), so it never passed the "same value twice in a row" check.

### After the fixes (drinking)

| Video | True drinking | 2 s (`run5-vote-2s`) | 1 s (`run6-vote-1s`) |
|---|---|---|---|
| Water | 0:14–0:16 | missed | caught at 0:15 |
| Water 2 | 0:23–0:27 | caught at 0:24 | caught at 0:24 |
| Sink | 0:31–0:34 | caught at 0:31 | missed |
| Leave and re-enter | 0:22–0:25, 1:08–1:11 | both caught (0:22, 1:08) | only 1:10 caught |
| TV (no drinking) | — | no false drinking | no false drinking |
| Total | 5 | **4**, 0 false | **3**, 0 false |

- Sink at 1 s: the same mug was written as `cup_1` in one photo and `bottle_1` in the next, so the votes split between objects.
- Water at 2 s and the first scene of leave and re-enter at 1 s: drinking showed in only one photo.
- In the FSM, water at 1 s, water 2 at 2 s and sink at 2 s all entered "drinking ongoing" through "drinking started" (`*-replay/day1.json`). The night FSM still has no arrow from idle into drinking.

### Sitting (`run7-split-posture-2s`)

Seconds with a sitting line, compared with the true seated spans (109 s in total):

| Run (2 s) | Seated seconds shown as sitting | Sitting shown while not seated |
|---|---|---|
| Before, `run5-vote-2s` | 27 s | 11 s |
| Before, 1 s, `run6-vote-1s` | 35 s | 12 s |
| After, `run7-split-posture-2s` | **102 s** | 16 s |

- The 16 wrong seconds are sitting lines that ended 2–4 s late after the person stood up (a line ends only after the value is missing twice in a row).
- Drinking with the same scoring: 4 of 5 (only water missed), 0 false, the same as before at 2 s.
- The seated target is still `{unknown}`: the photo AI gave the seated person's place as "at table" or "at TV", which does not fit sitting, and the place answer came and went, so it was never confirmed.

### Cost

- OpenRouter $1.68, DeepSeek $0.04.
- Each setting was run once. Photo AI answers change from run to run (water at 2 s was missed both before and after the fixes), so the numbers can move.

### Next steps

- Count drinking as "the person drinks from something" instead of per object, so that one cup written under two ids does not split the votes.
- The seated target (chair, sofa) comes out as `{unknown}`.
- The night FSM needs a start arrow into drinking.

## How to rerun

- [`code/app/`](code/app/) holds the noonchi files this work changed, with their history. The first commit adds the 13 original app files as they were at noonchi commit `c70b760f`; the following 58 commits (11-30 to 12-04) are the original work, moved here with their original dates.
- The last commits there are also the code of two later experiments: the photo stage of [12-03 judge model size](../2026-12-03_judge-model-size-aws/) and [12-04 photo AI size](../2026-12-04_photo-ai-size-aws/) (moved commit `5648694`), and the cell maker of [12-04 interval and window](../2026-12-04_photo-interval-window-aws/) (moved commit `8f68474`).
- To rerun, check out noonchi at `c70b760f`, copy `code/app/` over it, and run `scripts/keyword-video.ts`. Pass API keys only through the environment.

## Files

| Folder / file | Contents |
|---|---|
| `report.tex`, `report.pdf` | Report source and PDF |
| `code/make_report_figures.py`, `figures/report_drinking.pdf` | Draws the report figure from the keyword logs in `notes/e2e-2026-12-03/` |
| `notes/e2e-2026-12-03/` | This experiment's original record and every run folder listed above |
| `notes/keyword-video-2026-12-01/` | Answer timelines, day-by-day answers and answer FSMs (evaluator only; kept in Korean as written), and the first World State keyword logs of the five videos (Korean model output) |
| `notes/keyword-video-2026-12-02/` | The first slide-style run (photo facts only + 5-day replay with DeepSeek) and the plan to compare Korean and English prompts |
| `code/app/` | Changed noonchi code (`src/`, `scripts/`, `tests/`, `docs/`) |

No photos or videos are included.
