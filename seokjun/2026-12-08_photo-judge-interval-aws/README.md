# Photo AI and judge AI on one GPU: the interval experiment (prepared 2026-12-08, run 2026-12-09)

**Status: the interval experiment ran on one L40S GPU on 2026-12-09 and the results are in.** Report: [`interval-results/report.pdf`](interval-results/report.pdf) (English, 6 pages); Korean report: [`간격실험-결과-2026-12-09.md`](간격실험-결과-2026-12-09.md). Korean version of this page: [README.ko.md](README.ko.md).

A home robot watches a person through its camera. For each photo, a **photo AI** finds objects, body keypoints and gaze. **Rules** (no language model) turn these into keyword lines such as `{person}{sitting_on}{sofa}`, placed in a 3D map of the home. A **judge AI** reads the recent lines and tells the app what changed, as signals such as `sat down(sofa)` or `watching_tv started`. The interval experiment asks: when both AIs share one GPU, how often should photos be processed and when should the judge be called, so that changes are caught quickly and correctly?

## Results of the interval experiment (2026-12-09)

- **The two AIs fit on one L40S.** Peak GPU memory use was 41,400 MiB, and no judgment failed or stalled in 21 conditions. At a 0.5 s interval a photo takes 83 ms while the judge is idle and 142 ms while it is computing (81 ms with the photo AI alone). Photos are dropped almost only at 0.1 s (9.3-24.3%).
- **The rule fixed before the run picks photos every 0.5 s and the judge every 2.5 s:** 57 of 64 correct signals, 32 fake, median delay 3.5 s, both AIs together busy 56.8% of the time.
- **32 fakes (6.3 per minute) are too many for the app.** They come from the keyword filter: at 0.5 s a single photo starts a line.
- **Setting to use (chosen after the run with a rule written down before its checks): photos every 0.5 s, judge every 2 s, 2 photos (1.0 s) to accept a start.** The start filter covers the start of a keyword line, the naming of a new object and the acceptance of a grab. It gives 51 of 64 correct, 5 fake (1.0 per minute), delay 3.7 s, busy 64.0%.
- **No setting met both targets** (at least 58 correct, at most 1 fake per minute). The 15 filter variants all lie on one line between 57 correct with 32 fakes and 51 correct with 5 fakes.
- **The errors are not the judge's.** Given the correct keyword lines, it catches 61-64 of 64 signals with no fake in every condition.
- Accuracy was measured after the GPU run on a PC: keywords rebuilt from the photos each condition actually processed, the same model asked again three times through OpenRouter. Scoring the GPU judge's own answers gives the same direction.
- Cost: GPU about $14.7 (5.33 h), OpenRouter $8.88.

## Follow-up checks (2026-12-09, afternoon)

### 0.2 s photos with the two-photo filter
- The same filter as the chosen setting (0.5 s + two photos) was applied to the 0.2 s run and asked three times on the GPU judge AI (4 videos, 64 signals).
- **0.2 s + two photos: 56–57 hits, 18–19 false signals (about 3.7 per minute), median delay 2.70 s.**
- **0.5 s + two photos: 51 hits, 5 false signals, 3.72 s** — the same as the earlier OpenRouter scores.
- Under the pre-registered rule (at most 1 false signal per minute first), 0.5 s stays. 0.2 s finds 5–6 more signals and is 0.9 s faster, with about four times the false signals. Files: `runs/interval-2026-12-09/recheck/`.

### Fair comparison: Qwen given YOLO's keyword definitions and the same photos (water video, 1 run)
- The answer sheet's keyword definitions went into Qwen's prompt, and Qwen read the same 99 photos YOLO read (every 0.5 s). Same line building (two photos in a row) and same scorer. Not through the app and not real time (accuracy only).
- **Qwen 18/31 (12 of the 14 shared lines), 6 false lines; YOLO 18/31 (11), 4 false lines; median time error 0.4 s for both.** Qwen takes 3.9 s per photo, so it cannot keep up with 0.5 s in real time.
- This video was used to tune the YOLO rules. Files: `pilot/qwen_rules.py`, `runs/qwen-rules-2026-12-09/`.

### YOLO vs the current Qwen (re-measured with the scene graph)
- The Qwen in «YOLO vs Qwen» below ran in the old keyword experiment mode (PR #6 answer format) and is kept for reference only. It was re-measured with the current app path (latest main 6f9b1761, scene graph), every 2 s, 3 runs.
- **Qwen: 2.99 s per photo, 3.92 s from capture to result, 28–30 of 30 photos read, 86% GPU use, 11–15 keyword lines.** YOLO: 0.12 s, all 99 photos, 41%, 43 lines.
- Result: `사진읽기비교-결과-지금Qwen-2026-12-09.md` (Korean), blank scoring sheet: `키워드-채점표-지금Qwen-2026-12-09.md`, per-run files: `runs/yq-scene-2026-12-09/`.

### YOLO vs Qwen photo reading (old keyword mode, reference only; kw-water2 only, 3 runs per condition)
- On the same L40S, the video was streamed at real speed with photo reading and the judge AI (every 2 s) running together. No scoring yet; accuracy is measured separately from the keyword files.
- **Time to read one photo: YOLO 121 ms, Qwen every 2 s 5.8 s, Qwen every 1 s 6.5 s.** From capture to result: YOLO 0.12 s, Qwen 7.8–8.4 s.
- **Photos read: YOLO 99 of 99, Qwen every 2 s about 21 of 27, Qwen every 1 s about 25 of 56.** Most photos Qwen skipped were never sent because of main's limit of 4 requests in flight.
- Mean GPU use: YOLO 41%, Qwen 94–96%.
- Keyword lines extracted (run 1): YOLO 43, Qwen every 2 s 7, Qwen every 1 s 9.
- Result: `사진읽기비교-결과-2026-12-09.md` (Korean), plan: `yolo-vs-qwen-plan.md`, per-run files: `runs/yq-2026-12-09/` (keywords in `키워드/<run>.jsonl`).

## Results of the preparation (2026-12-08)

**The judge is ready; the keywords are the weak part.**

- **With correct keywords, the judge is perfect:** 64/64 signals and 0 fake signals in each of 3 runs.
- **With our keywords:** 58/64 signals, 11 fake signals (2.2 per minute; target ≤ 1.0), 0 broken answers, identical in all 3 runs.
- **No video meets every keyword target.**
- Keyword fixing stopped after three rounds, as fixed in advance in `target-scores.md`. These four videos are the only ones with a home map, so further tuning would fit them.

### Judge AI

Qwen3.5-35B-A3B (FP8) through OpenRouter (DeepInfra), temperature 0, thinking off, 3 runs per test sheet.

| Test sheet | Measure | Target | Result (same in all 3 runs) | Met |
|---|---|---|---|---|
| Correct keywords | Signals the app sent that were correct | ≥ 95% per video | 64/64 | yes |
| Correct keywords | Signals the judge chose itself that were correct | ≥ 90% per video | 64/64 | yes |
| Correct keywords | Fake signals | 0 per video | 0 | yes |
| Our keywords | Signals the app sent that were correct | at most 10 points below correct keywords | 58/64 (91%) | overall yes; kw-tv (5/8) and kw-s3 (13/16) no |
| Our keywords | Fake signals | ≤ 1.0 per minute | 11 (2.2 per minute) | no |
| Both | Broken answers | 0 | 0 | yes |

- "Signals the app sent" are what the robot actually receives: the judge's choices plus the signals the app code sends when the judge chose none.
- A signal is correct when the same signal is within ±2 s of the correct time.

| Video | Length | Scene | Correct signals | Our keywords: correct, fake |
|---|---|---|---|---|
| kw-water2 | 49.0 s | pours water at the dining table, drinks, takes the cup to the sink (development video) | 13 | 13/13, 0 |
| kw-tv | 46.5 s | sits on the sofa, turns the TV on with the remote, watches, turns it off and leaves | 8 | 5/8, 5 |
| kw-reenter | 92.9 s | drinks from a mug, leaves the room, comes back with a book and drinks again | 27 | 27/27, 2 |
| kw-s3 | 116.3 s | drinks water while watching TV (longest video) | 16 | 13/16, 4 |

Total 304.7 s and 64 signals. A "person disappeared" in the first second of a video is not counted.

What is still wrong with our keywords:
- **Fake (11):**
  - kw-tv 8–9 s: a brief look at the TV while walking in.
  - kw-tv 37–40 s: looking at the TV while getting up; getting up is also found 3 s late, because the posture stays "sitting".
  - kw-reenter 53–55 s: a short reading start and stop while holding the book.
  - kw-s3: "sat down (sofa)" at 45 s and 94 s, and a TV stop and start at 88 s and 94 s.
- **Missed (6):**
  - kw-tv: TV watching stopped and started at 23–24 s; leaving the sofa at 37 s (found at 40 s).
  - kw-s3: picking up the cup (0 s), putting it down (7 s), sitting down on the sofa (37 s).

### Keywords

Final version `prep-r7`. Targets fixed on 2026-12-06, before any fixing.

| Video | Correct lines caught (≥ 80%) | Median time difference (≤ 0.5 s) | False lines (≤ 1.0 per minute) | Each correct object named | Pass |
|---|---|---|---|---|---|
| kw-water2 | 26/31 (84%) | 0.3 s | 2 (2.4 per minute) | yes | no |
| kw-tv | 7/16 (44%) | 0.45 s | 0 | no | no |
| kw-reenter | 39/52 (75%) | 0.3 s | 6 (3.9 per minute) | yes | no |
| kw-s3 | 18/28 (64%) | 0.35 s | 8 (4.1 per minute) | yes | no |

- A correct line counts as caught when one of our lines overlaps at least half of it.
- A false line is one of our lines that overlaps no correct line.

### Error found before this upload

The kw-tv keywords made on 12-08 used an older camera path, which puts the camera in another room. The decided path joins three separately computed parts. After the correction:
- kw-tv lines caught went from 6/16 to 7/16, and false lines from 1 to 0.
- The judge went from 59/64 and 12 fake signals to 58/64 and 11.
- All numbers on this page are after the correction. Earlier 12-08 numbers in `decisions.md` used the old path.

## Pipeline

- **Photo AI (per photo):**
  - YOLOE-26l-seg with a 13-word vocabulary (confidence ≥ 0.25), tracked with TrackTrack, plus a second untracked pass (`yolo_low`) that keeps the boxes the tracker drops;
  - RTMW whole-body keypoints;
  - Gaze-LLE gaze.
- **Home map:** each video's camera path comes from VGGT and is aligned to the digital twin of the home. VGGT depth maps place hands and objects in the home.
- **Keyword rules** (`pilot/keywords.py`, `pilot/keywords_rules.py`):
  - keywords: holding, carrying, moving up or down, placed on, mouth on, sitting, standing, looking at, not visible;
  - a line starts after 0.5 s of agreeing photos and ends after 0.5 s without them (1.0 s for lines other than "looking at").
- **Judge AI:**
  - Qwen3.5-35B-A3B is given the app's user state machine (the allowed states and changes);
  - it may return several signals per judgment, each with a copied keyword line marked "(new)" as evidence;
  - the changes are in `pilot/judge-app.patch`.

## Interval experiment method

| Group | Photo interval | Judge mode | Conditions |
|---|---|---|---|
| Baseline: photos only | 0.1 s | not called | 1 |
| Baseline: judge only | no photos | back to back; every 2 s | 2 |
| Main | 0.1, 0.2, 0.5, 1.0 s | back to back; every 2 s (the current app); every 2.5 s; when a new line appears | 16 |

- **Measured on the GPU (speed):** photo time, dropped photos, judge time, GPU memory and use.
- **Measured on a PC (accuracy):**
  - keywords were rebuilt from the photos each condition actually processed;
  - at every moment the judge was called, the lines known then were sent to the same model through OpenRouter, 3 times;
  - signals were scored as above, plus their delay (from the correct time to the end of the judgment that first emitted the signal).
- **Repeats:** each condition ran once on the GPU; two conditions (0.1 s back to back, 0.2 s every 2 s) ran a second time and differed by at most 1 correct and 1 fake signal.
- **Actual time and cost:** the GPU was on for 5.33 h, about $14.7 (g6e.2xlarge in Seoul at $2.75652 per hour); OpenRouter for asking again and the post-hoc checks, $8.88.
- The plan (`interval-conditions.md`, Korean) and the selection rules and every decision (`decisions.md`, Korean) were written before the runs they govern.

## Stopped speed test (not valid for conclusions)

On 12-08 a speed test of the same conditions was started. It was stopped after 4 of 19 conditions, because the interval experiment waits for approval. Its results are kept in `runs/speed-stopped-2026-12-08/`, but they cannot be used for conclusions:
- its photo stage skipped the second YOLO pass, so it under-counts photo time;
- it did not save photo results, so accuracy cannot be scored.

What it showed, with photos every 0.1 s and the judge back to back on one GPU:

| Measure | Alone | Together |
|---|---|---|
| Judge time (median) | 0.7 s | 0.8 s |
| Gaze time | 25.1 ms | 45.7 ms |
| Dropped photos | 0.3% | 4.3% |

## Limitations

- Rules and values were fixed while looking at these four videos (the only ones with a home map), so these are not scores on unseen videos.
- Accuracy was measured through OpenRouter (DeepInfra, FP8 of the same model). Given the same text, vLLM on the GPU chose the same signals in 73.8% of calls (2,020 of 2,738). Scoring the GPU judge's own answers gives the same direction.
- The post-hoc keyword filter of the interval experiment was chosen on the same four videos and needs new videos to be confirmed.
- Camera paths are joined VGGT parts (kw-reenter 2, kw-tv 3, kw-s3 3). Positions near the joins are less certain.
- Depth maps (80–220 MB per video) are not included because of their size; an exact keyword rebuild needs them.

## Files

| Path | What |
|---|---|
| `decisions.md` | every decision, trial and error, with numbers (Korean) |
| `target-scores.md` | targets fixed before fixing (Korean) |
| `interval-conditions.md` | conditions, repeats, time and cost of the interval experiment, fixed before the run (Korean) |
| `간격실험-결과-2026-12-09.md` | interval experiment report (Korean) |
| `interval-results/` | English report (`report.pdf`, `report.tex`), 4 tables, 3 figures |
| `interval-run/` | GPU server scripts, accuracy and post-hoc check runners |
| `final-prep-tasks.md` | preparation task list (Korean) |
| other `*.md` | earlier plans, rule designs and logs (Korean) |
| `answers/` | correct keyword lines, states, rooms, signals and places to look, per video (kw-sink was dropped from scoring) |
| `pilot/` | code and 256 tests: photo AI runner, keyword rules, judge test sheets, judge runner (TypeScript, runs against the app), scoring |
| `pilot/judge-app.patch` | the judge changes as a patch for the app |
| `speed-2026-12-08/scripts/` | scripts of the stopped speed test |
| `runs/photo-ai/raw/` | photo AI output per photo (numbers only, no images) |
| `runs/camera/` | camera path per video, aligned to the home map |
| `runs/keywords/prep-r7/` | final keywords and their scores |
| `runs/judge/` | test sheets and judge answers: `p9-line-answer-*` correct keywords; `p9-line-ours-*` before the keyword fixes and `p10-line-ours-*` after them (both with the old kw-tv camera path); `p11-line-ours-*` final |
| `runs/judge/speed-prompts-9.json` | judge texts every 0.1 s for the interval experiment |
| `runs/speed-stopped-2026-12-08/` | the stopped speed test |
| `runs/interval-2026-12-09/full/` | the 21 interval conditions: photo and judgment timings, GPU log, photo AI results (gzip), rebuilt keywords, test sheets, answers and scores, server logs |
| `runs/interval-2026-12-09/gpu/` | scoring of the GPU judge's own answers |
| `runs/interval-2026-12-09/supp/` | the 16 post-hoc filter checks (one of them a simulation check): keywords, test sheets, answers, scores, simulated call times |
