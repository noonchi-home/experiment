# Running end to end: video → photo AI decision text → user FSM (2026-12-03)

The first run chaining PR #6 (photo AI scene graph) and PRs #7 and #8 (user FSM) on real videos. Answers: `../keyword-video-2026-12-01/answer-timeline.md`.

## Conclusion

- **Before the fixes:** in the water-drinking video the "drinking" line never appeared in 4 runs out of 4. The photo AI saw drinking photos, but either only one (2-second interval) or two split into "drinking" and "mouth on" (1-second interval), so they failed the "same value twice in a row" check.
- **Fixes:**
  1. The description of "mouth on" (`mouth_on`) changed from "on the mouth, other than drinking" to "touching the mouth, but the object is not one that holds a drink" (`src/world/vocab.ts`). It no longer asks "is it drinking", which a photo cannot tell.
  2. Person-relation facets (`contact`, `posture_rel`) are confirmed on "2 of the last 3 photos" instead of "twice in a row" (`src/world/state/facts.ts`, test `tests/world-vote.test.ts`).
- **After the fixes (5 videos × 2 s and 1 s):** 7 of 10 drinking scenes caught (5 drinking scenes in 5 videos × two photo intervals), 0 false drinking. The FSM decision AI started choosing "drinking started → drinking ongoing".

## Results after the fixes

Scoring rule (set before running): caught if a `{person}{drinking_from}{…}` line starts within the true drinking span (2 s before to 4 s after); anything outside is false drinking.

| Video | When drinking actually happened | 2-second interval (`run5-vote-2s`) | 1-second interval (`run6-vote-1s`) |
|---|---|---|---|
| Water drinking | 0:14–0:16 | missed | caught at 0:15 |
| Water drinking 2 | 0:23–0:27 | caught at 0:24 | caught at 0:24 |
| Sink | 0:31–0:34 | caught at 0:31 | missed |
| Leave and re-enter | 0:22–0:25, 1:08–1:11 | both caught, 0:22 and 1:08 | only 1:10 caught |
| TV (no drinking) | — | no false drinking | no false drinking |
| Total | 5 | **4**, 0 false | **3**, 0 false |

Misses:
- Sink, 1 s: the same mug was written `cup_1` in one photo and `bottle_1` in the next, so the votes split by object.
- Water drinking 2 s and the first one of leave-and-re-enter 1 s: drinking showed in only one photo.

FSM (day decision DeepSeek `deepseek-flash`, lists `noonchi-fsm/runs/userfsm/lists-graph.json`, one day at a time): in water drinking 1 s, water drinking 2 at 2 s and sink at 2 s, it entered "drinking ongoing" through "drinking started" (`*-replay/day1.json`). The night FSM still has no arrow into "idle → drinking ongoing".

## Sitting: asking posture and place separately (`run7-split-posture-2s`)

- Change: instead of asking the photo AI to pick one of 12 words such as "sitting on a chair" or "standing at the table", it again asks for posture (standing, sitting, lying) and place (on_*, at_*) separately, as on the morning of 12-02. The decision text combines them, as in `{person}{sitting_on}{chair}`. If sitting or lying but the place is unknown, `{unknown}`; standing is written only when the place in front (at_*) is confirmed (`src/observe/scene.ts`, `src/brain/keyword/text.ts`, `src/world/vocab.ts`).
- Scoring: the seconds the sitting line was on, by the photo times written on the lines, compared with the true sitting spans (`answer-timeline.md`; for leave and re-enter 0:10–0:26 and 0:59–1:15).

| Run (2-second interval) | Of 109 s truly sitting, seconds shown as sitting | Sitting shown when not sitting |
|---|---|---|
| Before the fixes, `run5-vote-2s` | 27 s | 11 s |
| Before the fixes, 1-second interval `run6-vote-1s` | 35 s | 12 s |
| After the fixes, `run7-split-posture-2s` | **102 s** | 16 s |

- The 16 wrong sitting seconds are the sitting line ending 2–4 s late after the person stood up (a line ends only after 2 photos in a row without it).
- Remaining problem: every sitting target is `{unknown}`. The photo AI answered the seated person's place as "at the table" (at_table) or "at the TV" (at_tv), which does not fit sitting, and the place answer came and went from photo to photo, so it was never confirmed.
- Drinking (same scoring): 4 of 5 (missed only water drinking), 0 false. The same as the 2-second interval before the fixes.
- The rule that pose-model posture overrides the photo AI's posture answer (`poseHolds`) is unchanged. In these videos the photo AI's sitting answer was confirmed.
- "2 of 3" confirmation was not applied to posture and place. World State does not know whether it is in keyword mode, so it would also affect the person's place in the default mode (the demo path).

## Runs before the fixes (same day)

| Folder | What | Result |
|---|---|---|
| `kw-water.*`, `replay/` | gpt-5.4-mini, 2 s | no drinking line. The FSM chose the end of pouring as "drinking stopped" 3 times |
| `run2-gpt54mini/` | the same settings again | no drinking line |
| `run3-qwen35-9b/` | `qwen/qwen3.5-9b`, 2 s | not even holding the cup or pouring. Wrote a phone that is not in the answers |
| `run4-gpt54mini-1s/` | gpt-5.4-mini, 1 s | sitting caught (0:07–0:22). Drinking split into "drinking" at 0:15 and "mouth on" at 0:16, so no line |

## Settings and cost

- Photo AI: OpenRouter `openai/gpt-5.4-mini` (thinking off; except the one qwen run). 1-second interval with `VLM_FRAME_MS=1000` (`scripts/keyword-video.ts` changed to pass it on).
- Cost: OpenRouter $1.68 (32.14 → 30.46), DeepSeek $0.04 (88.13 → 88.09).
- Each run once only. Photo AI answers vary from run to run (water drinking at 2 s was missed both before and after the fixes), so the numbers may shift.

## Remaining work

- Writing the same cup with a different id per photo splits the votes: an option is to count drinking as "the person drinks from something" rather than per object.
- Sitting targets (chair, sofa) come out as `{unknown}`.
- The start arrow of the night FSM.
