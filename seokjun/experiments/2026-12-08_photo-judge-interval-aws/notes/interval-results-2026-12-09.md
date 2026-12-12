# Interval experiment results: the photo AI and the judge AI on one GPU (2026-12-09)

## Conclusion

- **The two AIs fit together on one L40S.** GPU memory peaked at 41,400 MiB, and there were 0 decision failures and 0 stalls in all 21 conditions.
  - At a 0.5-second photo interval, one photo takes 83 ms while the judge AI is idle and 142 ms while it runs (81 ms with only the photo AI running).
  - There are 500 ms until the next photo, so no photos are dropped at 0.5 s. Photos were dropped almost only at the 0.1-second interval (9.3–24.3%).
- **The condition chosen by the rules set in advance is "photos 0.5 s · judge AI every 2.5 s".** 57 of 64 caught, 32 fakes, median lateness 3.5 s, combined busy time of the two AIs 56.8%.
- **The 32 fakes (32 in 5 minutes of video, 6.3 per minute) come from keyword filtering** — at the 0.5-second interval, a single matching photo is enough to start a keyword line (section 5).
- **Suitable interval: photos 0.2 s · judge AI every 2 s · 2 photos (0.4 s) to accept.** Chosen on signals caught and reaction speed (section 6, no. 16).
  - "Accept" is the filter used in three places: starting a keyword line, naming a new object, and treating a hand as having grabbed. The end filters use the same photo counts as the 0.5-second setting (looking at 1 photo, the rest 2).
  - Result: 56–57 of 64 caught, 18–19 fakes (about 3.7 per minute), median lateness 2.7 s, combined busy time 95.4%, 0 photos dropped.
  - Compared with 0.5 s · accept 2 photos (no. 8), it catches 5–6 more and reports 1.0 s sooner.
- **When fake signals must be fewest: photos 0.5 s · judge AI every 2 s · accept 2 photos (1.0 s) (no. 8).** 51 of 64 caught, 5 fakes (1.0 per minute), lateness 3.7 s, combined busy time 64.0%.
  - If reporting sooner matters more at 0.5 s, calling the judge AI "when a new line appears" (simulated run) gives the same 51 and 5 fakes with lateness 2.8 s, but busy time is 70.1%, 6.1 points more.
- **Hits and fakes move together.** Changing the filter at 0.5 s placed results on one line between "57, 32 fakes" and "51, 5 fakes"; 0.2 s · accept 2 photos sits above that line on the hit side (56–57, 18–19 fakes).
- **The errors are not the judge AI's fault.** Given the answer keywords, every condition catches 61–64 of 64 with 0 fakes. Doing better needs fixes to the photo AI and the keyword rules.

## What was done

- **GPU:** both AIs on one L40S of an AWS g6e.2xlarge (Seoul).
  - Photo AI: YOLOE-26l-seg (tracking + one extra pass without tracking), RTMW (whole-body keypoints), Gaze-LLE (gaze).
  - Judge AI: Qwen3.5-35B-A3B FP8 on vLLM 0.17.0. Text is processed up to 8,192 tokens at once, which removed a 14-second stall the first time.
- **Videos:** the 4 with a home map (304.7 s in total, 64 answer signals). Each condition streamed the four videos in real time.
- **21 conditions:**
  - 3 baselines: photo AI only (every 0.1 s), judge AI only (right after the last / every 2 s).
  - 16 main conditions: 4 photo intervals (0.1, 0.2, 0.5, 1 s) × 4 ways of calling the judge AI.
    - Right after the last: the next decision starts as soon as one ends.
    - Every 2 s: the same as the current app.
    - Every 2.5 s.
    - When a new line appears: called only when a new keyword line appears (after the current decision if one is running).
  - 2 repeat checks: "0.1 s + right after the last" and "0.2 s + every 2 s" run once more.
- **Accuracy (method set in advance):**
  - For each condition, keywords were remade from the photos actually processed.
  - At each moment the judge AI was called, text was built from the lines the robot knew then and the same model (OpenRouter, DeepInfra FP8) was asked 3 more times; the median was used.
  - A signal of the same name within ±2 s of the answer time is a right signal.
  - Lateness is the time the first decision emitting that signal ended minus the answer time.
- **Cross-check:** the text the GPU judge AI actually saw and the answers it actually gave were fed as they are into the app's signal-picking code and scored once more (no cost).

## 1. How much they slow each other

**The photo AI slows down only at the moments the judge AI computes.** Photos overlapping a decision take about 142 ms each; photos not overlapping take about 83 ms. With "right after the last", every photo overlaps a decision. The other three modes overlap about half the time, so by the overall median they are only 1–11 ms slower than alone.

| Condition | One photo (median) | Photos dropped at 0.1 s | One decision (median · slowest 5%) |
|---|---|---|---|
| photo AI only (0.1 s) | 80.9 ms | 0.8% | - |
| judge AI only, right after the last | - | - | 0.6 s · 1.3 s |
| judge AI only, every 2 s | - | - | 0.9 s · 1.4 s |
| together, right after the last | 138–142 ms | 24.3% | 0.6–0.8 s · 1.3–1.7 s |
| together, when a new line appears | 84–91 ms | 15.8% | 0.6–0.9 s · 1.1–1.8 s |
| together, every 2 s | 84–92 ms | 11.4% | 0.8–0.9 s · 1.5–1.9 s |
| together, every 2.5 s | 82–87 ms | 9.3% | 0.9–1.0 s · 1.5–2.0 s |

- Ranges are the smallest to largest values over the 4 photo intervals.
- **Photos are dropped almost only at the 0.1-second interval.** At 0.2 s or more it is 0–0.7% in every mode.
- **Photo AI time at the 0.5-second interval while the judge AI is idle and running (median, ms).** Split by whether a decision was running while the photo was processed. RTMW and gaze run only on photos where the person is visible.

| Condition | Judge AI | Photos | One photo | YOLOE | Extra YOLOE | RTMW | Gaze |
|---|---|---|---|---|---|---|---|
| photo AI only (0.1 s) | none | 3028 | 80.9 | 26.4 | 20.3 | 8.4 | 25.3 |
| 0.5 s · right after the last | running | 612 | 141.7 | 51.5 | 33.6 | 13.1 | 45.7 |
| 0.5 s · every 2 s | idle | 272 | 83.1 | 29.4 | 20.1 | 8.4 | 26.5 |
| 0.5 s · every 2 s | running | 340 | 142.1 | 50.2 | 34.0 | 13.1 | 46.3 |
| 0.5 s · every 2.5 s | idle | 321 | 82.6 | 28.7 | 20.0 | 8.4 | 26.6 |
| 0.5 s · every 2.5 s | running | 291 | 140.1 | 49.5 | 33.8 | 13.1 | 46.1 |
| 0.5 s · when a new line appears | idle | 275 | 80.7 | 29.1 | 19.8 | 7.7 | 26.6 |
| 0.5 s · when a new line appears | running | 337 | 142.8 | 51.5 | 33.7 | 13.3 | 45.7 |

- **The judge AI is barely slowed by the photo AI.** The slowest 5% of decisions are 2.0 s or less, there were 0 stalled decisions (more than 5 s longer) and 0 decision failures.
- Calling the judge AI without rest makes each photo AI model 1.5–1.8 times slower (0.1-second interval, alone → right after the last): YOLO 26.4 → 48.7 ms, gaze 25.3 → 45.6 ms, YOLO without tracking 20.3 → 33.5 ms, keypoints 8.4 → 13.0 ms.
- GPU memory is mostly the share the judge AI server reserves in advance, so it is nearly the same in every condition, 40,502–41,400 MiB.
- The two repeat-check pairs were nearly the same.
  - 0.1 s + right after the last: 2,311 vs 2,310 photos, 370 vs 368 decisions, 49 vs 49 signals caught.
  - 0.2 s + every 2 s: 1,526 vs 1,526 photos, 151 vs 151 decisions, 52 vs 51 signals caught.

![Slowing each other](../figures/그림-서로-느려짐.png)

## 2. Results by interval × decision mode

Medians of 3 re-asks with our keywords. Lateness is the median over the signals caught. Combined busy time adds up the time the two AIs spent computing, relative to video time (100% = one AI computing without rest). The last column is the result when given the answer keywords at the same moments.

| Photo interval | Decision mode | Signals caught | Fake signals | Lateness (s) | Combined busy time (%) | Photos dropped (%) | Signals caught with answer keywords |
|---|---|---|---|---|---|---|---|
| 0.1 s | right after the last | 49/64 | 12 | 3.4 | 197.5 | 24.3 | 63/64 |
| 0.1 s | every 2 s | 54/64 | 11 | 3.9 | 139.3 | 11.4 | 64/64 |
| 0.1 s | every 2.5 s | 55/64 | 15 | 3.8 | 127.1 | 9.3 | 63/64 |
| 0.1 s | when a new line appears | 54/64 | 13 | 3.3 | 151.1 | 15.8 | 61/64 |
| 0.2 s | right after the last | 51/64 | 16 | 2.8 | 165.9 | 0.7 | 64/64 |
| 0.2 s | every 2 s | 52/64 | 16 | 3.8 | 95.4 | 0.0 | 64/64 |
| 0.2 s | every 2.5 s | 52/64 | 16 | 3.4 | 86.0 | 0.0 | 63/64 |
| 0.2 s | when a new line appears | 53/64 | 16 | 2.5 | 110.6 | 0.0 | 63/64 |
| 0.5 s | right after the last | 57/64 | 32 | 2.3 | 127.1 | 0.0 | 64/64 |
| 0.5 s | every 2 s | 57/64 | 32 | 3.3 | 64.0 | 0.0 | 64/64 |
| 0.5 s | every 2.5 s | 57/64 | 32 | 3.5 | 56.8 | 0.0 | 63/64 |
| 0.5 s | when a new line appears | 58/64 | 32 | 2.2 | 84.0 | 0.0 | 64/64 |
| 1 s | right after the last | 46/64 | 17 | 2.4 | 113.7 | 0.0 | 63/64 |
| 1 s | every 2 s | 46/64 | 17 | 3.9 | 51.5 | 0.0 | 64/64 |
| 1 s | every 2.5 s | 45/64 | 17 | 3.2 | 42.4 | 0.0 | 63/64 |
| 1 s | when a new line appears | 47/64 | 17 | 2.1 | 53.7 | 0.0 | 64/64 |

- **The number of fake signals is set by the photo interval, not the decision mode.** At 0.2, 0.5 and 1 s the four modes have the same number of fakes (16, 32, 17).
- **At 0.1 s, the more often the judge AI is called, the fewer it catches.** When the judge AI holds the GPU longer, the photo AI drops photos (right after the last 24.3% → 49; every 2.5 s 9.3% → 55).
- **Lateness is set by when the judge AI is called.** "When a new line appears" and "right after the last" are short (2.1–3.4 s); "every 2 s" and "every 2.5 s" are long (3.2–3.9 s).
- **Given the answer keywords, every condition catches 61–64.** So the errors come from the photo AI and keywords, not the judge AI.

![Values used for choosing](../figures/그림-고르는-값.png)

## 3. Choosing by the rules set in advance

The wobble is the larger of the differences in the two repeat-check pairs: 1 hit and 1 fake.

| Step | Rule | Conditions left |
|---|---|---|
| 1 | drop conditions with decision failures | all 16 |
| 2 | at least 57: the most hits, 58, minus the wobble of 1 | the four at 0.5 s |
| 3 | at most 33: the fewest fakes, 32, plus the wobble of 1 | the four at 0.5 s |
| 4 | the smallest combined busy time of the two AIs | **0.5 s + every 2.5 s (56.8%)** |

In the re-asks, calls OpenRouter did not answer within 2 minutes ("connection failure", about 1 in 120) were all fixed by re-asking from that call before choosing. The chosen condition is the same as before the fix.

## 4. Cross-check: scoring with the answers the GPU judge AI actually gave

Signals caught · fake signals.

| Photo interval | Right after the last | Every 2 s | Every 2.5 s | When a new line appears |
|---|---|---|---|---|
| 0.1 s | 57 · 11 | 57 · 11 | 53 · 12 | 57 · 11 |
| 0.2 s | 54 · 14 | 53 · 14 | 51 · 14 | 54 · 14 |
| 0.5 s | 58 · 38 | 57 · 38 | 57 · 35 | 59 · 38 |
| 1 s | 51 · 25 | 49 · 27 | 50 · 24 | 52 · 25 |

- **The same picture:** 0.5 s catches the most and also has the most fakes. Applying the rules to this scoring picks "0.5 s + when a new line appears" (59, 38 fakes).
- **This scoring is generous to 0.1 s.** The text the GPU saw was made in advance, so it does not know about dropped photos (0.1 s + right after the last: 57 with the GPU's answers, 49 with re-asks).
- **The two servers' answers agree only 74% of the time.** Given the same text, the GPU (vLLM) and OpenRouter picked the same signals in 2,020 of 2,738 calls (73.8%), and identical text down to the character in 53.4% (the first 40 calls per video, 20 conditions). Even with the same model and the same FP8, different servers give different answers.

## 5. Why 0.5 s catches more and also fakes more

**Because of keyword filtering.** The keyword rules start a line once the same thing lasts 0.5 s and end it once it is absent 0.5 s (1.0 s for lines other than looking at). Converted to photo counts, these times differ per interval.

| Photo interval | Line start | Looking-at line end | Other line end |
|---|---|---|---|
| 0.1 s | 5 photos | 5 | 10 |
| 0.2 s | 3 | 3 | 5 |
| 0.5 s | 1 | 1 | 2 |
| 1 s | 1 | 1 | 1 |

- **At 0.5 s, a single matching photo starts a line.** So short events are caught well, but one photo misread by the photo AI becomes a signal as is.
  - 18 of the 32 fakes came from kw-reenter: cup picked up / put down 12 times and reading started / ended 6 times, repeated.
  - 6 answer signals were caught by 0.5 s and missed by 0.2 s: kw-reenter reading started at 53 s, reading ended at 55 s, cup put down and put in the sink at 87 s; kw-tv got up from the sofa at 37 s; kw-water2 cup put down at 46 s. Conversely, only 1 was caught by 0.2 s alone (kw-water2 put in the sink at 44 s).
- **1 s catches fewer even without filtering.** With only one photo per second, short events pass between photos. 11 answer signals were caught by 0.5 s and missed by 1 s (cup picked up, put down and in the sink 7, sitting and getting up 3, finished watching TV 1).

## 6. Supplement (post-hoc analysis): changing the keyword filtering

Section 5 showed that the fakes come from filtering. So after the main run, results were rescored with **only the keyword filtering changed**.
- The photo AI results and the times the judge AI was called are taken from the GPU run as they are. Only the keywords were remade with the new filtering, and OpenRouter was asked 3 more times.
- For "every 2 s" and "every 2.5 s", the call times do not depend on the keywords, so they can be reused. For "when a new line appears" the call times change with the keywords, so they were set by a simulated run. With the default filtering, the simulated run gave exactly the same as the real run: 58, 32 fakes, 2.2 s.
- The decision texts and keywords remade with the default filtering were identical to the originals, byte for byte.
- Each check, and the choosing method below, were written in the decision log before seeing results. All checks used the same 4 videos.

**Post-hoc choosing method:** first keep only those with at most 5.08 fakes (1 per minute of video). Then the same as the section 3 rules (wobble 1 hit, 1 fake).

"2 photos" is 1.0 s at the 0.5-second interval. Numbers match the figure's numbers.

| No. | Supplementary condition (post hoc) | Signals caught | Fake signals (per minute) | Median lateness (s) | Combined busy time (%) |
|---|---|---|---|---|---|
| 1 | 0.5 s · every 2 s · filtering 1.0 s (accept and end 2 photos) | 51/64 | 5 (1.0) | 3.97 | 64.0 |
| 2 | 0.5 s · every 2 s · filtering 1.5 s (3 photos) | 36/64 | 6 (1.2) | 4.11 | 64.0 |
| 3 | 0.5 s · every 2.5 s · filtering 1.0 s | 49/64 | 6 (1.2) | 3.83 | 56.8 |
| 4 | 0.2 s · every 2 s · filtering 1 photo (0.2 s) | 58/64 | 55 (10.8) | 2.23 | 95.4 |
| 5 | 0.2 s · every 2 s · filtering 1.0 s (5 photos) | 44/64 | 7 (1.4) | 3.93 | 95.4 |
| 6 | 0.1 s · every 2 s · filtering 1.0 s (10 photos) | 42/64 | 8 (1.6) | 4.41 | 139.3 |
| calibration | 0.5 s · when a new line appears (simulated) · default filtering | 58/64 | 32 (6.3) | 2.2 | 84.7 |
| 7 | 0.5 s · when a new line appears (simulated) · filtering 1.0 s | 51/64 | 5 (1.0) | 2.81 | 70.1 |
| 8 | 0.5 s · every 2 s · accept only 2 photos | 51/64 | 5 (1.0) | 3.72 | 64.0 |
| 9 | 0.5 s · every 2 s · end only 2 photos | 56/64 | 29 (5.7) | 3.72 | 64.0 |
| 10 | 0.5 s · every 2.5 s · accept only 2 photos | 49/64 | 6 (1.2) | 3.64 | 56.8 |
| 11 | 0.5 s · every 2 s · line start only 2 photos | 55/64 | 20 (3.9) | 3.72 | 64.0 |
| 12 | 0.5 s · every 2 s · object memory only 2 photos | 54/64 | 12 (2.4) | 3.57 | 64.0 |
| 13 | 0.5 s · every 2 s · restart only 2 photos | 57/64 | 26 (5.1) | 3.45 | 64.0 |
| 14 | 0.5 s · every 2 s · new objects only 2 photos | 56/64 | 19 (3.7) | 3.31 | 64.0 |
| 15 | 0.5 s · every 2 s · new objects + line start 2 photos | 52/64 | 9 (1.8) | 3.57 | 64.0 |
| **16** | **0.2 s · every 2 s · accept 2 photos (0.4 s), end looking-at 1 photo and the rest 2** (asked 3 times on the GPU judge AI) | **56–57/64** | **18–19 (3.7)** | **2.70** | **95.4** |

![Hits and fakes](../figures/그림-맞힘-가짜.png)

- **The fakes at 0.5 s come from filtering, not the photo interval.** Giving 0.2 s the same photo counts as 0.5 s (no. 4) gives 58 and 55 fakes; giving 0.5 s accept 2 photos (nos. 1 and 8) gives 51 and 5 fakes.
- **The accept filter is what cuts fakes.** Changing only the end to 2 photos (no. 9) leaves 29 fakes. Accept only 2 photos (no. 8) gives the same 51 and 5 fakes as changing both accept and end (no. 1), with shorter lateness (3.7 s vs 4.0 s).
- **Both places that use accept produce fakes.** Line start alone at 2 photos gives 20 fakes (no. 11), new objects and grabbing alone at 2 photos gives 12 (no. 12), both give 5 (no. 8).
  - Many of the object-side fakes come from a box seen briefly in one photo getting a new object name. New objects alone at 2 photos removes 13 of 20 fakes (no. 14) and cuts the keyword lines from 326 to 206.
- **With the same 1.0-second filtering, shorter intervals are worse.** Giving 0.1 s and 0.2 s a 1.0-second filter (nos. 5 and 6) gives 42–44 and 7–8 fakes, worse than 0.5 s's 51 and 5 fakes (no. 1).
- **Each extra hit cost 1.5–7 more fakes.** Joining the best settings at 0.5 s + every 2 s: 51·5 → 52·9 → 54·12 → 56·19 → 57·26. No setting had 58 or more hits with at most 5 fakes.
- **Choice:** on signals caught and lateness, **no. 16, "photos 0.2 s · judge AI every 2 s · accept 2 photos", is taken as the suitable setting.** It catches 5–6 more than no. 8 and reports 1.0 s sooner. Called every 2 s, no photos are dropped even at 0.2 s.
  - When fakes must be at most 1 per minute, nos. 1, 7 and 8 (51, 5 fakes); of those, no. 8 has the least busy time and lateness.
  - With the same filtering, every 2.5 s (no. 10) has 6 fakes.
  - If reporting sooner at 0.5 s matters more than 6.1 points of busy time, no. 7 (when a new line appears, simulated) gives the same 51·5 and reports 0.9 s sooner.
- **No. 16 remade only the keywords from the photo AI results of the 0.2-second GPU run and asked the GPU judge AI (vLLM) 3 times.** Re-asking no. 8 the same way gave 51 and 5 fakes, the same as OpenRouter.

## Cost

| Item | Amount |
|---|---|
| GPU server (main run, g6e.2xlarge Seoul, $2.75652 per hour × 5.33 hours) | about $14.7 |
| OpenRouter (12-09: re-asks, comparing the two servers' answers, 15 post-hoc checks; balance $25.86 → $16.98) | $8.88 |
| Total | about $23.6 |

The cost of the 12-08 preparation runs is not included.

## Files

| File | Content |
|---|---|
| `../report.pdf`, `report.tex` | English report (6 pages) and source |
| `../runs/tables/표-조건.md` (condition table) | speed and hits for all 21 conditions |
| `../runs/tables/고르기.md` (choosing) | the steps of choosing by the rules set in advance |
| `../runs/tables/표-간격-방식.md` (interval × mode table) | the section 2 and 4 tables and the photo time table with the judge AI idle and running |
| `../runs/tables/표-보충.md` (supplement table) | the section 6 post-hoc check table and the choosing steps |
| `../figures/그림-*.png` (figures) | 3 figures |
| `interval-conditions.md` | the experiment plan set before running |
| `decisions.md` | decision and result log (including what was set before seeing results) |
| `../code/pilot/accuracy.py`, `../code/pilot/pick_best.py` | remaking keywords, re-asking and scoring; the choosing rules |
| `../code/pilot/speed_report.py`, `../code/pilot/gpu_replay.py` | speed summary; scoring with the GPU judge AI's answers |
| `../code/pilot/change_sim.py` | simulated run of "when a new line appears" |
| `../code/pilot/interval_report.py`, `../code/pilot/interval_tables.py`, `../code/pilot/interval_tradeoff.py` | building tables and figures |
| `../code/interval-run/supp_filter.sh`, `../code/interval-run/supp_change_sim.sh` | running the post-hoc filtering checks |

## Next steps

1. **Run the chosen setting on the GPU as is.** Actually run photos 0.2 s · judge AI every 2 s · accept 2 photos, and have the judge AI read the keywords made on the spot. That measures without "differences from using another server". Also run "when a new line appears", seen only in simulation.
2. **Check on new videos.** They must be videos not used when choosing the filtering.
3. **Reduce the remaining errors of the photo AI and keyword rules.** Given the answer lines, the judge AI produces no fakes at all.
