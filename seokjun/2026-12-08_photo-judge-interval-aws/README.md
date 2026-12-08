# Photo AI and judge AI on one GPU: preparing the interval experiment (2026-12-08)

**Status: the preparation is done; the interval experiment itself has not been run yet.** It will run on one L40S GPU after approval, and its results will be added to this folder. Korean version: [README.ko.md](README.ko.md).

A home robot watches a person through its camera. For each photo, a **photo AI** finds objects, body keypoints and gaze. **Rules** (no language model) turn these into keyword lines such as `{person}{sitting_on}{sofa}`, placed in a 3D map of the home. A **judge AI** reads the recent lines and tells the app what changed, as signals such as `sat down(sofa)` or `watching_tv started`. The interval experiment asks: when both AIs share one GPU, how often should photos be processed and when should the judge be called, so that changes are caught quickly and correctly?

## Results of the preparation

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

## Next: the interval experiment (not run yet)

| Group | Photo interval | Judge mode | Conditions |
|---|---|---|---|
| Baseline: photos only | 0.1 s | not called | 1 |
| Baseline: judge only | no photos | back to back; every 2 s | 2 |
| Main | 0.1, 0.2, 0.5, 1.0 s | back to back; every 2 s (the current app); every 2.5 s; when a new line appears | 16 |

- **Measured on the GPU (speed):** photo time, dropped photos, judge time, GPU memory and use.
- **Measured on a PC (accuracy):**
  - keywords are rebuilt from the photos each condition actually processed;
  - the judge is asked again 3 times per condition through OpenRouter;
  - signals are scored as above, plus their delay.
- **Repeats:** each condition runs once on the GPU, and two conditions run a second time to show the run-to-run difference.
- **Time and cost:** about 3 hours and $15 (g6e.2xlarge in Seoul at $2.75652 per hour; asking the judge again costs $0.00028 per call).
- **Safety:** the run stops if spending would pass $25, and the server stops itself after the last condition.
- Details (Korean): `interval-conditions.md`.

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
- The judge was tested through OpenRouter (DeepInfra, FP8 of the same model). Whether vLLM on the GPU answers the same way is checked in a short dry run before the experiment.
- Camera paths are joined VGGT parts (kw-reenter 2, kw-tv 3, kw-s3 3). Positions near the joins are less certain.
- Depth maps (80–220 MB per video) are not included because of their size; an exact keyword rebuild needs them.

## Files

| Path | What |
|---|---|
| `decisions.md` | every decision, trial and error, with numbers (Korean) |
| `target-scores.md` | targets fixed before fixing (Korean) |
| `interval-conditions.md` | conditions, repeats, time and cost of the interval experiment (Korean) |
| `final-prep-tasks.md` | preparation task list (Korean) |
| other `*.md` | earlier plans, rule designs and logs (Korean) |
| `answers/` | correct keyword lines, states, rooms, signals and places to look, per video (kw-sink was dropped from scoring) |
| `pilot/` | code and 221 tests: photo AI runner, keyword rules, judge test sheets, judge runner (TypeScript, runs against the app), scoring |
| `pilot/judge-app.patch` | the judge changes as a patch for the app |
| `speed-2026-12-08/scripts/` | scripts of the stopped speed test |
| `runs/photo-ai/raw/` | photo AI output per photo (numbers only, no images) |
| `runs/camera/` | camera path per video, aligned to the home map |
| `runs/keywords/prep-r7/` | final keywords and their scores |
| `runs/judge/` | test sheets and judge answers: `p9-line-answer-*` correct keywords; `p9-line-ours-*` before the keyword fixes and `p10-line-ours-*` after them (both with the old kw-tv camera path); `p11-line-ours-*` final |
| `runs/judge/speed-prompts-9.json` | judge texts every 0.1 s for the interval experiment |
| `runs/speed-stopped-2026-12-08/` | the stopped speed test |
