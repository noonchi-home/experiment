# Photo interval × window: finding the best values (2026-12-04, fixed before the run — draft, before review)

## Question

With Qwen3.5-35B-A3B (FP8) fixed as both the photo model and the judge, **how often should a photo be taken (interval)** and **how many photos' worth of lines should the judgment text hold (window)** for the judge to be most accurate and lightest? The current values (2 s interval, 10 s window) are code defaults, not values chosen by testing.

## Fixed

| Item | Value |
|---|---|
| Model | Qwen3.5-35B-A3B-FP8 for both the photo model and the judge, GPU memory 0.92, alone |
| Videos | the 5 videos at **original speed (1.0×)** (decided 12-04). Drinking lasts only 3–4 s, which is hard, but it is the speed the robot really sees |
| Photo model | one photo per call, thinking off, temperature at the server default, YOLO on the CPU |
| Judge | the judgment text is built every 2 s and the judge is called once per text (independent of the photo interval, `--every 2000`) |
| Prompts and text rules | **only two places are fixed before starting** on 12-04 (see "Fixed first" below). Nothing else changes this time |
| Photo stage | **no re-ask** (`VLM_MAX_ATTEMPTS=1`; a malformed answer leaves that photo "not analysed"), answer timeout 10 s (`VLM_TIMEOUT_MS=10000`), waiting time after the video ends `--tail 12` (photos taken during the video all finish within 10 s; only photos taken after the end are cut) |
| TV | the appliance signal (on at 15 s, off at 34 s, original video) is written automatically as a `{tv_living}{screen_on or screen_off}{living}` line. TV lines the photo model saw are replaced by this line (`keyword-text-rebuild.ts --tv 15,34`) |

## Fixed first (12-04, before the run)

| What | Where |
|---|---|
| A setting to turn off photo-model re-asks (`VLM_MAX_ATTEMPTS`) | `exp/kw-numbered` 2c64c8c4 |
| `--window-ms` (window time), `--tv` (TV signal) and `--slow` added to the judgment-text rebuild. Checked: windows of 4, 10 and 30 s give 4.2, 5.7 and 12.1 lines on average, and the TV line changes at on 15 s and off 34 s (22.5 and 51 s in the 1.5× video) | `exp/kw-numbered` c0f52172 |
| Judge prompt: removed the hints about `placed_on` and `inside`, which never appear in the text, and changed the hinted `turned_on / turned_off` to `screen_on / screen_off`, which do (English and Korean versions) | `exp/judge-model-size` ef88694f |
| Judge prompt: "the observation covers about the last 10 seconds" changed to "recent" (the experiment changes the window, so a fixed number would be a false hint) | `exp/judge-model-size`, the commit after the one above |

Of the 3 test files related to the prompt, one test (07 in `keyword-text-recorded.test.ts`) fails, but it fails on the original file before the change too, so it is unrelated (cause not checked).

## Exam rules (original speed)

The 4-second lateness allowance is real time, so it stays 4 s of video at any speed (within 4 s after a change, the state before the change is also correct). The same 4 s is used in every cell.

## What changes

1. **Interval:** 2 s, 1.5 s, 1 s, 0.5 s. 5 videos × 3 runs, with fresh photo-model calls (2 s is rerun too: with re-asks removed, the conditions differ from last time).
2. **Window of N photos:** 3, 5, 8, 12, 20. The time covered by the judgment text is N × interval (6, 10, 16, 24, 40 s at a 2 s interval; 1.5, 2.5, 4, 6, 10 s at 0.5 s). Obtained by rebuilding only the judgment text from the same photo-model records (the photo model is not called again).

20 cells (4 intervals × 5 N). The window slides: the judge keeps reading every 2 s and each time sees the lines of the last N photos.

## Exam

- For each cell (interval × N), judgment text is built from the photo-model records of that interval, and each text is one question.
- The answer table is `answer-timeline.json` (the same as 12-03). The judge carries over **the current state as the robot knows it**, not the answer (the same closed loop as 12-03).
- **In the "drinking done" span, "unknown" is also correct.** The robot does not change state on a single "unknown" (`run.ts`: the same state must be named twice in a row to align; "unknown" is not in the state list, so only `unknown_state` is left). Decided 12-04: if it is really unclear, unknown is correct.
- No comparison with earlier exams or numbers (the photo-model records differ).

## What is counted

Main measures:
1. **Episodes caught:** of the 12 episodes (drinking 10 = ongoing 5 + done 5, TV 2), whether the state was named at least once between the episode's start and the next episode. A late correct answer still catches it.
2. **False alarms:** questions where the answer is "unknown" but an activity state was named. Two in a row actually change the robot's state, so they are counted separately.
3. **Correct questions / number of questions.**

Secondary measures:
4. Judgment time (median, 95%), judgment text length (lines).
5. Photo model: time per photo (median, 95%, max), photos used, photos dropped (split into malformed, timeout, queue overflow), number of calls.
6. **Lateness** (second axis): seconds from the episode start to the judge's first correct answer. A late answer still counts as correct; lateness is shown only in tables and figures.

## Rule for choosing the best (fixed before seeing the results — proposal, to be reviewed)

1. Candidate cells = cells within 1 episode of the most episodes caught, within 2 questions of the fewest false alarms, and with at most 5% of photos dropped.
2. Among the candidates, drop cells whose median lateness is more than 4 s slower than the fastest (so that the longest interval does not win just because lateness does not show in the score).
3. Of the remaining cells, take the one with the fewest photo-model calls (the longest interval); on a tie, the smallest N.
4. If there is no candidate, write "the current values (2 s, 5 photos) are best".
5. With only 12 episodes, a difference of 1 may be chance; this limit is written down too.

## Run order and time

1. 4 intervals × 5 videos × 3 runs (real time, original speed, about 24 minutes per interval). **(estimate)**
2. Rebuild the judgment text for each cell, and have the judge solve all 20 cells for run 1 (about 4 minutes per cell). **(estimate)**
3. Solve runs 2 and 3 only for the candidate cells of the rule above (at most 5).
4. About 4 hours of server time in total, about $11. **(estimate: $2.76 per hour)**

## To check first (not done yet)

- When the window (`windowMs`) of the judgment text changes, whether "facts valid only now use answers within 10 s" (`FACT_FRESH_MS`) stays as it is or must change too.
- Whether the caller passes the maximum number of attempts (`maxAttempts`) to the photo-model call (if not, a setting must be added).
- Whether the code that rebuilds only the judgment text from the world records works with these records (`keyword-text-rebuild.ts`).
- Whether a "not analysed" photo breaks the streak of "confirmed when the same value appears twice in a row".

## Server check (12-04, video `water`, 2 s interval, original speed)

- All 23 photo calls were first attempts (attempt number 1 only): re-asks are off. One malformed photo was simply dropped.
- 3 calls sent +8.1, +10.1 and +12.1 s after the end of the video were cut as "stopped". Every photo taken during the video (the last one 0.1 s before the end) got an answer.
- Successful answers took a median of 3.96 s, max 7.09 s (on par with the earlier 35B-A3B value of 4.02 s).
- The start/end lines of the first and last text after the end of the video differed by 2 lines. The exam uses only the first text after the end (the same rule as 12-03).
- The 5 original-speed videos were put on the server (`/srv/exp/kw/runtime/videos/kw-<name>.mp4`), and the two photo-model settings were applied to the server code as well.
- Still unknown: the share of answers over 10 s dropped as timeouts at 1 s and 0.5 s intervals, and the cause of the malformed answers "Unexpected end of JSON input" (answer cut off midway; 8 of 861 for 35B-A3B).

## Final review changes (12-04, after the photo stage started, fixed before opening the results)

1. **Limit: the judge and the photo model sharing one GPU was measured separately.** After the 20-cell comparison, the 1–2 chosen cells are checked with the judge **running live alongside**, 5 videos × 1 run each (judgment time, backlog and dropped photos measured together).
2. **Cells whose window (N × real interval) is shorter than the photo model's median answer time are only marked "×" in tables and figures, not removed from the candidates** (decided 12-04: do not trust the expectation; measure all 20 cells). Whether the expectation that lines drop out of the text before the photo model's answer arrives was right is checked by comparing this mark with the results. The median is the value measured in this experiment for each interval (35B was 4.02 s in the earlier experiment). Cells shorter than 2 s (shorter than the judge's reading interval) cannot see the lines between readings.
3. **The horizontal axis is not the setting's name but "the median interval actually captured"** (`capturedAtMs`). YOLO takes about 0.33 s per photo on the CPU and is always busy (queue of 2), so short intervals may differ from the setting. In the server check, the 2 s setting was actually 2.04 s (2.00–2.17 s).
4. **Order of choosing the best:** the judge solves all 20 cells for run 1 → candidates are picked with rules 1–3 (at most 5 cells, in order of episodes caught) → runs 2 and 3 are solved only for those cells → rules 1–3 are applied again to **the mean of the 3 runs**.
5. **The scoring code is written and committed before opening the photo-stage results** (`scripts/judge-size/score_cells.py`).
6. **A table based on the 10 drinking episodes is given too.** The 2 TV episodes are almost always right because the signal is automatic, so they cannot separate the cells. The limit that a difference of 1 episode may be chance goes at the top of the results.
7. This result is "the best with the current prompt" (the prompt-conflict hypothesis and the useless lines were not fixed). It holds for one person, 5 videos, this server and this model.
8. Decided 12-04: cost is not a concern. Runs 2 and 3 are solved **only for the candidate cells**, not all 20 (decided 12-04).
10. **Judgment time warning:** if the "measured alone" median judgment time of the finally chosen cell exceeds 2 s (the judge's call interval), a warning is written in the results. It is not removed from the candidates.
9. **Solving with the judge:** round 1 (20 cells × 1 run) runs 4 judges in parallel to get scores quickly. Because of the parallelism, these judgment times are marked "measured in parallel". Runs 2 and 3 of the candidate cells run alone (in order) to measure judgment time cleanly (`sequential.flag`).

## Left on the list, not fixed this time

1. (fixed 12-04) The prompt said that `{cup}{inside}{sink}` and `{cup}{placed_on}{table}` lines exist, but the text-writing code (`text.ts`) never wrote them.
2. The prompt's "drinking done lasts until another activity starts" and "unknown if the activity cannot be told" may conflict (hypothesis).
3. Useless lines such as `{cup_1}{contents_unknown}{kitchen}` repeat in the text.
4. One case where the judge answered "pouring water" as "cooking". Writing the video scenes into the prompt would tailor it to the test videos (contamination); only general definitions go in.
5. 57% of the exam's answers are "unknown", so there are few episodes. More videos would add episodes.
6. The "re-asks" in two reports already uploaded were wrong because they counted "stopped" calls (cut off when the video ended) (35B-A3B 97 → 57, 9B 195 → 117). Uploading the fix needs approval.

## Rules

- The criteria above are not changed after seeing the results. If they are changed, the reason and the numbers before and after are both written down.
- The photo-model records of each interval are kept in their own folder.

## Record of a criterion change (12-04, after seeing the round-1 results for the 20 cells)

- **Criterion before (end of rule 1):** at most 5% "dropped photos (any cause)" per interval.
- **Numbers before:** dropped photos per interval: 2 s 5.76% (19 malformed + 5 timeouts / 417), 1.5 s 6.10%, 1 s 19.60%, 0.5 s 52.76%. All 4 intervals were over 5%, leaving **0 candidate cells** (by the rule, "the current values are best").
- **Why it changed:** this rule was meant to filter out "intervals too short for the photo model to keep up". But this experiment does not re-ask malformed answers (decided), so malformed answers alone drop 4.6% (19/417) even at 2 s. My mistake: the rule was based on the 1.1–2.7% of the earlier experiment, which did re-ask. Malformed answers do not depend on the interval (2 s 19, 1.5 s 6, 1 s and 0.5 s 0), so they cannot separate intervals.
- **New criterion:** "at most 5% of photos dropped for timeout". Timeout shares: 2 s 1.2% (5/417), 1.5 s 5.0% (27/541), 1 s 19.6% (155/791), 0.5 s 52.8% (785/1488). By this criterion the 1 s and 0.5 s intervals drop out of the candidates. Both shares are given in the tables.
- **Only this one line changed.** The episodes-caught and false-alarm criteria stay. Under the "criterion before", the conclusion is "no candidate → current values (2 s, 5 photos)". Whether the new criterion leads to the same conclusion is reported in the results.
- **Cells for runs 2 and 3:** rule 1 left only 2 candidates, too few to compare with neighbouring cells, so cells with at most 5% timeouts were added in order of episodes caught (on a tie, fewer false alarms first), up to 5 cells: 2 s×20, 2 s×5, 2 s×8, 1.5 s×3, 1.5 s×12. The final choice applies rules 1–3 again to the mean of the 3 runs of these 5 cells.
