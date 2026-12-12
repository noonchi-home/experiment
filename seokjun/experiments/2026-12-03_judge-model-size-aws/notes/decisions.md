# Decision log: judge model size comparison

Added to whenever something is decided. "(decided)" marks a choice made after review; "(proposed)" marks a choice made by the person running the experiment and reported before review.

## 2026-12-03

1. **What to measure** (proposed): camera triggers are emitted by the code when they match their definition (`pick.ts` line 8, commit `ea7b7a86`). So "the current state", which the judge actually decides, is the main score.
   Triggers the AI picks on its own are reported as an extra score. Alternative: score only triggers → the code emits them anyway, so model differences would not show.
2. **Pass line of 10 points** (decided): the state score must not be more than 10 points below 27B. Alternatives: 5 points (needs 120–500 questions), 2 points (about a thousand).
3. **Fail if wrong help increases over 27B** (proposed, carried over from the earlier recommendation).
4. **Speed is part of the pass line too** (proposed, after the question "will it be faster too?"): median shorter than 27B and 95% within 2 s. Downside: if no model finishes within 2 s on the current GPU, all fail.
5. **Report of 4 pages** (decided: "at most 3–4 pages"), **in Korean** (proposed; downside: it must be translated for an English venue).
6. **Answer FSMs updated to the latest rules** (decided): the "idle" lines are removed and seat triggers get their furniture.
   Found: the rule "idle is not put into the FSM" appeared in commit `5e4147c9` (12-01 17:57), but FSM 1 of `answer-days.md`, checked the same day, has an "idle → drinking ongoing" line, so the two disagreed.
7. **Candidates 27B, 9B, 4B** (decided: "down to 4B is enough", "drop 3B, keep three"): 2B, 0.8B and 35B-A3B were left out. There is no general Qwen3.5 model between 9B and 27B (all 29 Qwen3.5 repositories published by Qwen checked).
8. **Videos slowed 1.5×** (decided): answer times and timers are scaled by 1.5 too. Downside: the test is easier than reality, so absolute accuracy is not the real server's.
   The alternative, "photo interval 1.33 s", would change the real server's setting and shrink the judgment time budget, so it was not used (proposed).
9. **Speech triggers not measured** (proposed): the 5 videos have no sound. Alternative: put "the person speaks" lines into the exam at fixed times.
10. **Main score is balanced accuracy** (proposed): more than half of the questions have "unknown" as the answer, so overall accuracy is high even for a model that always says "unknown".
11. **[Current state] filled with the answer state** (proposed): every model gets the same exam, so the input does not depend on earlier answers. The real flow is checked separately in step 5 of Section 6.
12. **Photo model for the exam: the live server default, Qwen3-VL-8B-Instruct-FP8** (proposed): so the judge sees the same text as on the real server.
13. **Timer 45 s** (proposed): keeps FSM 2's "longer than 15 s" (22.5 s in the slowed video). 30 s in the original video × 1.5.

14. **GPU server later, on the team's AWS account** (decided): this account's G and VT quota is 0, so it is not used.
15. **Videos not slowed beyond 1.5×** (proposed): in the 12-03 records, 1-second intervals caught fewer drinking scenes than 2-second ones (3 vs 4 of 5, `e2e-2026-12-03/README.md`). Denser photos did not catch more. To be revisited if the pilot shows no drinking lines.

16. **The photo model answers with numbers in {}{}{} form** (decided, 12-03): relation {person}{relation no.}{object}, state {no.}{state no.}. Words are picked by list number, as in PAM, and the code turns them into words.
17. **Summary, scene description and seat-person are not asked of the photo model** (decided): they are not used in the judgment text. The object list, the photo model's boxes and the detection boxes stay (World State objects come from the photo model's object list, and the robot side uses the boxes).
18. **One photo per photo-model call** (decided): 5 photos were only there for the summary slot (actions across several photos); without the summary they are not needed.
19. **The room is not asked of the photo model but set by the digital twin; in the experiment, the correct room** (decided): kitchen for the drinking-water videos (proposed: the table and sink are on the kitchen side).
20. **The judge also answers with numbers, and the code maps them to the lists** (decided).
21. **35B-A3B put back among the candidates** (decided): 27B, 35B-A3B, 9B, 4B.
22. **Eating relation `eating` added and `mouth_on` removed; drinking and eating signals based on `drinking_from` and `eating`** (decided): `mouth_on` meant "something that is not a drink container", so the drinking-started signal never fired.
23. **Item 11 corrected: [Current state] gets the model's own previous judgment instead of the answer** (decided: "just don't give the answer"): with the answer in the input, copying it scored 100. Each day is solved in order through TriggerPicker.pick and UserFsmRunner.camera, as on the real server.

24. **AWS: the team account's server `noonchi-gpu` (g6e.2xlarge, L40S)** (decided, 12-03): the "quota 0" account of item 14 was a personal account. A teammate's 27B (vllm container) is only stopped and restarted afterwards.
25. **Photo model Qwen3.5-9B** (decided): not the Qwen3-VL-8B of the practice round. So these keyword results are recorded apart from the practice round.
26. **Order: first extract the keywords of all 5 videos with YOLO + the 9B photo model, unload everything, then test the judges** (decided). Judge speed is "running alone". Speed when sharing the GPU with the photo model is not measured.
27. **Compression: 9B and 4B uncompressed (loaded together), 27B and 35B-A3B in FP8 (loaded alone)** (decided). Uncompressed 35B-A3B (about 70 GB) and 27B (about 54 GB) do not fit on the 46 GB GPU.
28. **A late judgment is not counted as wrong; its time is measured separately** (decided: "don't call a slow one wrong, score it by time"). The judge timeout is raised to 600 s, and score and time are reported separately. No cut-off like "within 2 s" is used to choose a model.
29. **No photos are dropped** (decided): the photo model's concurrent-request cap, timeout and detection queue are set large (VLM_MAX_INFLIGHT, VLM_TIMEOUT_MS, DETECT_QUEUE_MAX). Photos dropped anyway are reported as they are.
30. **No server-only access or new keys (plan 1-5)** (decided). The model is started the same way as the teammate's vllm, behind the same front door (gate on port 8000). Key values are never printed to the screen or files.
31. **3 runs per stage; the judgment text of the first run fixed as the exam** (proposed): runs 2 and 3 show speed and keyword variation. Each judge is also run 3 times. The first 5 calls of each model are discarded as warm-up.
32. **Timing records added** (proposed): the time per YOLO photo (detection, pose, queue length) is saved in the photo model's log file too.

33. **Videos stay at 1.5×** (decided, 12-03): all five videos were confirmed by their length to be 1.50× the original.
34. **TV questions left out of scoring** (decided, 12-04): no TV-on signal was put into the judgment text. 180 of 199 questions are scored.
35. **A late but correct answer is correct; "late" is not counted separately** (decided, 12-04: "there is no late; time is measured anyway"). Naming the state between an episode's start and the next episode's start catches it, and that answer within the window is correct.
36. **"Drinking ongoing" and "drinking done" episodes caught are combined as "episodes caught (of 10)"** (decided, 12-04).
37. **Judge answer failures (empty or broken answers) are scored as "unknown", as the code does, and counted separately** (proposed, not yet decided): 9B 3, 4B 1, 35B-A3B 1, 27B 0.
38. **The AWS server stays on because the experiments continue** (decided, 12-04: "the experiments will go on"). The teammate's 27B stays stopped.

## Problems found

- This account's Seoul G and VT on-demand vCPU quota is 0 (`L-DB2E81BA`, checked 12-03), so g6e.2xlarge cannot start.
- This account has no EC2 server in the Seoul region (checked 12-03). If there is a team server, it is on another account.
- The live server gives the judge a GPU share of 0.60 (about 29 GB of the 48 GB L40S), but the 4-bit 27B file is 30.2 GB. There is no record that it actually fits; to be checked in the pilot.
- With [Current state] filled from the answers, just "copying the current state" scored 100 (24 drinking-water questions; 35B-A3B gave the copied answer on 22). Fixed by item 23.
- With the old photo-model form (Qwen3-VL-8B), 43% of the photos sent were dropped for format errors and 27% for being late. After switching to numbered answers and one photo: 0 dropped for format, 0 unsent, 18 of 25 used (the other 7 hit OpenRouter 429).
- Two commits of the early morning of 12-03 (person relations confirmed by 2 of 3 photos; posture and place asked separately) are not on main (only on feat/keyword-vocab). The numbered-answer test was done on that branch.
- The drinking line entered the judgment text 8.8 s late and ended 10 s after the answer. The sitting line had furniture "unknown", so it did not match the seat signals.
- On 12-03, while reading the settings of the GPU server, three access keys of the teammate's vllm were printed to the screen (conversation log and AWS command log) (mistake: only one value after `--api-key` was masked). This was reported and the keys were asked to be replaced.
- AWS round 1 (12-03 to 04): decision 20, numbered judge answers, was not put into the code before the test (omission). These results use the team's original answer form (free-text observation and reason + a state name).
- AWS round 1: 9B, 4B and 35B-A3B failed to finish their answer on a few questions (the same answer repeated, or an empty one; 22–27 s). With temperature 0 it happened on the same questions in all 3 runs.
- AWS round 1: on the first photo request, 9B and 4B took about a minute to get ready, so all photo requests of the first test run were cut off. That warm-up run was discarded and rerun.

- 12-04 interval × window experiment: in the "drinking done" span, "unknown" is also correct (if it is really unclear, unknown). A single "unknown" does not change the robot's state (run.ts align needs the same state twice in a row, and "unknown" is not in the state list).
- 12-04: no re-ask of the photo model, a 10 s answer limit, the TV signal written into the judgment text automatically, videos slowed 1.5×, interval candidates 2, 1.5, 1 and 0.5 s, judge calls fixed at 2 s (decided).
- 12-04: "call error: stopped" in the photo-model log is stop() cutting calls in progress when a video ends (all 40 for 35B-A3B came after the last successful answer). The "re-asks" in two reports counted these and were wrong (mistake).
- 12-04 server check (water, 2 s, original speed): re-ask off (attempt number 1 only), every photo during the video got an answer, the 3 cut-off "stopped" calls were all photos sent after the video ended. The 5 original videos were added to the server.

## 12-04 (night): results and decisions of the interval × photos experiment

- **The dropped-photo criterion was changed:** in the round-1 results, all 4 intervals failed "dropped photos (any cause) at most 5%", leaving 0 candidate cells. With re-asks off, malformed answers alone drop 4.6% (19/417) at the 2 s interval (my mistake: the rule was based on the 1.1–2.7% of the earlier experiment). The criterion became "photos dropped for timeout at most 5%" (2 s 1.2%, 1.5 s 5.0%, 1 s 19.6%, 0.5 s 52.8%). The numbers before and after are at the end of plan.md. The final conclusion (keep the current values) is the same under the old criterion.
- **Cells for runs 2 and 3:** rule 1 left only 2 candidates, too few to compare with neighbours, so cells with at most 5% timeouts were added in order of episodes caught, up to 5 cells (2 s×20, 2 s×5, 2 s×8, 1.5 s×3, 1.5 s×12). Decided: "3 runs only for candidate cells".
- **"Expected to fail (window under 4 s), so drop from the candidates" removed** (decided: do not trust expectations; measure all 20 cells). Cells whose window is shorter than the photo model's median answer time are only marked × in the table.
- **Scoring code: a column with the range (lowest to highest of 3 runs) added**, and a warning for judgment times over 2 s.
- **Result:** applying the rule to the mean of 3 runs leaves 0 candidates → keep the current values (2 s, 5 photos). This does not prove they are the best. Intervals of 1 s or less are not possible because the photo model cannot keep up (timeouts 19.6%, 52.8%). Numbers of photos from 3 to 20 make no difference (the 3-run ranges overlap by 5–10). A longer text adds about 0.02 s of judgment time per line. Running both together, the judge median is 2.2–2.4 s (over the 2 s call interval) and photo timeouts are 7–14%.
- **"Correct questions" cannot separate the cells:** always "unknown" gets 117 of 134 right, and the cells get 98–118. Over the 20 cells, correct questions correlate −0.86 with false alarms and −0.09 with episodes caught; episodes caught and false alarms correlate +0.23.
- **Limit of the combined check:** the judge does not wait 2 s but answers back to back, so it uses more GPU than the real robot (an upper bound).
- **Time and cost:** $2.7565 per hour (AWS price list, Seoul on-demand g6e.2xlarge, checked 2026-12-04); test time of this experiment 2.65 hours ≈ $7.3, server on 2.85 hours ≈ $7.9. The two earlier experiments were added to their reports, READMEs and run.json the same way (12-03: 3.0 hours $8.2 / on 4.5 hours $12.5; 12-04 photo model: 34 min $1.5 / on 44 min $2.0), and the "re-asks" were corrected (9B 195→117, 35B-A3B 97→57; cut-off calls 78, 40).
- **Upload prepared:** local commits on branch `seokjun/time-cost-and-retry-fix` of GitHub_정리/experiment (9f9454b, 36afd39). Not yet pushed or opened as a PR (waiting for approval).

## 12-04 (night to early morning): results of the whitespace-free photo answer test

- **Result:** running both together, one photo took 5.05→4.07 s (2 s interval) and 6.12→4.56 s (1.5 s interval); timeouts 10.0→5.3% (2 s). The judge stayed at a 2.19 s median (it cannot keep the 2 s clock). Answer tokens fell less than expected (≈160): 223 (−11–17%). Malformed answers 0%. Each run once, so it may be chance. Table: runs/aws-2026-12-04/exp4-compact/결과표.md
- **Where the expectation was wrong:** unlike the 160 tokens counted on existing answers with the whitespace removed, the answers the model newly wrote were longer, with box coordinates to the third decimal, `det: "null"` (as text), and so on.
- **Mistakes:** `backend` was not set at first, so the server failed to start and 17 minutes were lost. `docker inspect` printed 4 server keys to the screen (temporary keys, addresses used only inside the server). The key files and containers were deleted before the server was stopped.
- **Decisions:** drop the 1-second-interval test; when the test ends, download the results and stop the server.
- **Next candidates (not run):** (1) shorten the judge answer by removing observation and reasoning (accuracy to be checked), (2) build "holding / drinking" lines from YOLO, pose and tracking and compare them with the answers (CPU), (3) find cups with the open-vocabulary YOLOE, (4) Gaze-LLE (license to be checked).
