# Photo reading comparison: YOLO method vs Qwen method — plan (2026-12-09, set before running)

## Question

When **only** the way photos are read changes, how many app signals does the same judge AI get right, how fast is it, and how much GPU does it use?

| Method | Photo reading | Judging |
|---|---|---|
| YOLO method | YOLOE-26l-seg (objects, tracking + one extra pass) · RTMW (body keypoints) · Gaze-LLE (gaze) + keyword rules (`../code/pilot/keywords.py`) | Qwen3.5-35B-A3B FP8 |
| Qwen method | Qwen3.5-35B-A3B FP8 looks at one photo and answers with facts (main app `scripts/keyword-video.ts`, `VLM_FACTS_ONLY=1`). As in main, it receives the detection list and keypoints of small YOLO models (yolo26s-seg, yolo26n-pose, CPU) as hints; World State builds the lines, and main's text builder (`KeywordGraph`) builds the decision text | the same Qwen on the same server |

- Both methods use one app: **main 666cefb9 + `../code/pilot/judge-app.patch`** (confirmed that `src` does not differ by a single character from the judge AI test copy). The Qwen-method runner adds only one line that takes the photo AI interval (`VLM_FRAME_MS`) from the shell (`../code/pilot/qwen-app.patch`). Other photo AI settings are main's defaults (4 photos at once, 10-second answer limit, no re-asks, a 1-photo window).
- **One video, kw-water2** (pouring and drinking water, 49.1 s, 13 answer signals). Cut down from 4 after deciding (12-09) that 4 are too long and only accuracy and speed need to be seen.
- "YOLO + Qwen only when unclear" is done separately after this comparison.

## Where

- **Everything** runs on one GPU server (AWS g6e.2xlarge Seoul, L40S). Photo reading, judging and accuracy re-asks all use this server's vLLM. No outside service (OpenRouter) is used (the photos contain faces).
- vLLM v0.17.0, `Qwen/Qwen3.5-35B-A3B-FP8`, GPU share 0.86, max text 16,384, 16 concurrent, 8,192 tokens at once, up to 6 photos per request, `--reasoning-parser qwen3`. Thinking off for both methods. Both methods use one server with the same settings.
- The server is stopped **only after accuracy is fully measured**.

## Conditions

**Stage 1 — real-time runs (speed and GPU, collecting photo results)**

| Name | Method | Photo interval | Judge AI | Repeats |
|---|---|---|---|---|
| Y | YOLO | 0.5 s | every 2 s | 3 |
| Q2 | Qwen | 2 s | every 2 s | 3 |
| Q1 | Qwen | 1 s | every 2 s | 3 (extra: does looking more often help) |

- The video streams at real speed. Each condition is run 3 times to see the wobble (lowest to highest value).
- Y uses the same runner as the interval experiment (`live_speed.py`). The judge AI is sent the interval experiment's 0.5-second decision text every 2 s.
- Q uses main's runner (`keyword-video.ts --every 2000 --tail 12`, `VLM_FRAME_MS` 2000 and 1000, no start position given). Once the video starts playing, the same 0.5-second decision text is sent every 2 s as judge AI load (the same load as Y, `live_speed.py --photo-every 0`).

**Stage 2 — accuracy (re-asking on the same server)**

Decision times are "every 2 s" for both methods (Y: the times the judge AI was called in the run; Q: the video seconds at which `keyword-video.ts` wrote its text every 2 s). Decision text is built from only the lines the robot knew at that time and the judge AI on the same server is asked **3 times** (3 runs × 3 asks).

| Test set | Decision text |
|---|---|
| Y | keywords remade from the photos processed in the Y run, with **the settings that will really be used** (accept, new object and restart 1.0 s = 2 photos, looking-at end 0.5 s, body-line end 1.0 s. The interval experiment's "p0.5-fixed2-start2" was remade with the current code to confirm the keywords and test set are the same) |
| Y2 | keywords remade from only every-2-second photos of the same run (filtering stays in seconds, so 1 photo at a 2-second interval) — **same-interval comparison** |
| Q2, Q1 | the decision text produced by main's text builder in that run, as is. Only the clock time is changed so the start of the video = 00:00:00 (main `KeywordGraph` rerun on the same World State log with only the time base changed — the text content is the same) |
| Answers | answer keyword lines (at Y's decision times) — the judge AI's ceiling |

- **Rooms and TV:** Y feeds the answer room and answer TV lines as in the interval experiment; Q keeps the room and TV lines produced by main World State as they are. None of kw-water2's 13 answer signals (person appeared and disappeared, cup lifted and put down, sitting on and getting up from the chair, drinking started and finished, cup put in the sink) is decided by room or TV lines. The TV is off throughout the video.
- Judge AI text is built by the app code (`judge_dump.ts`), and the server sends that text as is. Answers are turned into signals by the app code (`judge_run.ts --replay`).

## Scoring (same as the interval experiment)

- **Accuracy (main measure):** a signal of the same name within ±2 s of the answer time is right; other emitted signals are fakes (signals emitted by the app, `accuracy.py score`). Per run, the median of the 3 re-asks; in the table, the median and range over the 3 runs.
- **Lateness:** time of the first decision emitting the signal + that run's median decision time − answer time. The same formula for both methods.
- **Speed:** processing time per photo (Y: sum of the three photo AI models; Q: photo AI call time), photo lag (time taken → time the result came out), unprocessed photos (Y: photos dropped because they could not be fed every 0.5 s; Q: failed or dropped photos), time per decision (median and 95%), GPU memory peak and mean utilisation (nvidia-smi every 0.2 s).
- **Wobble:** if the ranges over the 3 runs overlap, write "no difference".
- **Keyword scores (reported first, decided 12-09):** answer keyword lines caught, false lines and time differences (`score_keywords.py`, the same scorer as the interval experiment). Y uses the remade keywords; Q uses the start, end and [ongoing] lines of the every-2-second texts gathered into events. Q word mapping (set before seeing Q results, `../code/pilot/yq.py` Q_MAP):
  - `{object}{inside}{furniture}` → `placed_on` (the answers write a cup in the sink as `placed_on sink_counter`), furniture `table` → `dining_table`, `counter` → `sink_counter` (chair, sink and the object name cup_1 → cup are already aligned by the scorer)
  - `{person}{standing_at}{X}` → `standing_at` without a target (the answers have no target)
  - room, contents, TV and demonstrator-holding (`camera_holder`) lines are kinds not in the answer keywords and are not scored (Y does not emit them either)
  - the answers' carrying, moving_up/down and looking_at are relations Q cannot use, so alongside the overall catch rate, the catch rate on "relations both methods use (holding, mouth_on, placed_on, sitting_on, standing_at, not_visible)" is reported separately.

## Order

1. This PC: build the app bundle (666cefb9 + patches + UI build), the server scripts (prep, run, re-ask) and the stage 2 tools, and test them (confirm the Q runner runs to the end on kw-water2 on this PC).
2. Start the server → prep (md5 check of received files, vLLM, key check, node, Chrome and app check).
3. Stage 1 runs (Y ×3, Q2 ×3, Q1 ×3). If more than half of the photo AI answers fail in the first Q run, stop and fix.
4. Download to this PC.
5. This PC: test sets → decision texts → upload to the server → ask 3 times → download → score.
6. Stop the server (confirmed twice) → short results document (Korean, tables only) → commit → upload to the experiment repo and finish. No long report (LaTeX) or figures (decided 12-09, no time).

## Time and money (rough)

- Server: prep about 15 min, stage 1 about 15 min (about 1.5 min × 9), test sets and stage 2 about 15 min → about 50 min ≈ $3 ($2.75652 per hour). Stop and report if a single run looks like exceeding $25.

## When to stop

- If the Q runner cannot run to the end or more than half of the photo AI answers fail, fix and rerun.
- To note as limits: kw-water2 is the development video the YOLO keyword rules were tuned on, so it may favour the YOLO side. With one video there are only 13 signals.
- If the judge AI or photo AI fails on the server, record that run, and stop the server if it cannot be fixed.
