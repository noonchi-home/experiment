# Photo AI keywords and judge AI test results summary (2026-12-07)

A summary for presentation slides. All numbers were recalculated from the real run logs.

## At a glance

- **Photo AI keywords:** **72** of the 99 answer keyword lines a person wrote were caught, and **10** lines invented something that was not there (false lines). All three videos fall short of our pass bar.
- **Signals:** signals extracted from the keywords caught **47** of the 50 answer signals, with **12** fake signals. This is the app's signal code alone, with no AI.
- **Judge AI answer format:** having it write only the answer without explanation sentences makes one decision faster, **1.10 s → 0.73 s**, and cuts answers broken off midway from **2 → 0**.

## 1. Photo AI keyword scores

The photo AI is YOLOE-26 (objects), RTMW (body points) and Gaze-LLE (gaze). Keywords (e.g. `{person}{holding}{cup_1}`) were built from its results and compared with the answers a person wrote by watching the video.

| Video | Content | Lines caught | False lines |
|---|---|---|---|
| kw-water2 (49 s) | drinking water | 26 / 31 (84%) | 2 |
| kw-tv (47 s) | watching TV | 7 / 16 (44%) | 0 |
| kw-reenter (93 s) | leaving, coming back and drinking again | 39 / 52 (75%) | 8 |
| **Total** | | **72 / 99 (73%)** | **10** |

- The median time difference (how many seconds off from the answers) is 0.2–0.3 s per video.
- Why kw-tv is low: the photo AI never found the **remote**, so all 9 lines of picking up and putting down the remote were missed.
- Original score sheet: `runtime/pilot-out/final-r3/점수표.md` (score sheet). It is in the same folder as the face videos, so it is not shared.

**Caution (please state alongside)**
- Our pass bar is "80% or more of answer lines caught, at most 1 false line per minute". **All three videos fall short** (false lines per minute: kw-water2 2.4, kw-tv 0, kw-reenter 5.2).
- These scores come after fixing the rules while watching these three videos, so **they are not scores on unseen videos.** There is no test on unseen videos yet.

## 2. Signal comparison (the app's signal code alone, no AI)

Signals are events the app extracts from keyword changes. E.g. "sat on the chair", "started drinking", "put the cup in the sink".
Signals extracted from the answer keywords were taken as the answers and compared with signals extracted from our keywords within ±2 s.

| Video | Answer signals | Right | Missed | Fake |
|---|---|---|---|---|
| kw-water2 | 13 | 11 | 2 | 1 |
| kw-tv | 9 | 8 | 1 | 5 |
| kw-reenter | 28 | 28 | 0 | 6 |
| **Total** | **50** | **47** | **3** | **12** |

Where fake signals came from:
- kw-tv 8–9 s, 37–39 s: the line for looking at the TV flickers, producing "started / stopped watching TV"
- kw-reenter 13–15 s: while sitting, "got up → sat down again" appears
- kw-reenter 52–53 s: the line for looking at the book flickers, producing "stopped / started reading"
- kw-reenter 78 s: "picked up / put down the cup" appears
- kw-water2 46 s: "person disappeared" is caught before "put the cup in the sink"

## 3. Judge AI answer format comparison

- **Judge AI:** Qwen3.5-35B-A3B (FP8, thinking off, temperature 0)
- **Conditions:** the kw-water2 video, answer keywords, 24 decisions every 2 s, once per format
- **What changed:** only the answer format the judge AI is asked for.

| Answer format | Description | Time per decision (median) | Answer length (mean tokens) | Failures | States right (balanced score) |
|---|---|---|---|---|---|
| as in the app | writes a scene description and reason sentences first | 1.10 s | 160 | 2 (cut off for length) | 0.71 |
| answer only | state, signal and basis only | **0.73 s** | **46** | 0 | 0.82 |
| basis lines only | answer + basis keyword lines (no sentences) | 0.87 s | 79 | 0 | 0.80 |

- The differences in the state score come from 24 decisions in a single run, so **no difference can be claimed.** Only the differences in speed and failures are clear.
- All three formats answered "finished drinking" at 30–40 s, when the person gets up from the seat.

## Not done yet

- The main test, running the judge AI **on our keywords** and comparing with the answer keywords, has not been done. 3 videos, 558 calls planned.
- The test of whether the judge AI writes "I will look at the photo directly" (look) when it sees odd keywords has not been done either.
- The long video (the whole of scenario 3, 116 s) has only been downloaded and not run yet.
