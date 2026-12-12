# Photo model size comparison: 9B vs 35B-A3B (2026-12-04, fixed before the run)

## Question

If the photo model (the model that turns video into keywords) is switched from Qwen3.5-9B to Qwen3.5-35B-A3B (FP8), **do the keywords become more accurate, and what happens to the time per photo?**

## Kept the same / made different

| Item | 9B (already run, 12-03) | 35B-A3B (new run) |
|---|---|---|
| Model | Qwen/Qwen3.5-9B, uncompressed | Qwen/Qwen3.5-35B-A3B-FP8 |
| GPU memory | 0.55 (4B was loaded alongside with 0.35, but idle) | 0.92, alone |
| Videos, interval, prompt, thinking off, YOLO (CPU), code (8d7f73e6) | same | same |
| Runs | 5 videos × 3 | 5 videos × 3 (+ 1 warm-up run, discarded) |

Only **the model and the GPU memory setting** change. The memory setting differs only because the model is larger.

## Answers

`docs/experiments/keyword-video-2026-12-01/answer-timeline.json` (checked). Seconds in the original video are multiplied by 1.5 to get seconds in the slowed video. The answers are never part of the photo model's input.

## Lines checked (as they appear in the judgment text)

The times in `HH:MM:SS start <line>` / `HH:MM:SS end <line>` of the judgment text are **the times the photos were taken**. These times give the "span where the line existed" (how late the photo model answered is not included; lateness is measured separately as processing time). Times are in whole seconds.

| Group | Line | Answer spans (s in the original video) |
|---|---|---|
| Sitting | `{person}{sitting_on}{…}` | drinking water 6–18 · drinking water 2 11–29 · sink 20–36 · coming back in 10–26, 59–76 · TV 11–36 |
| Drinking | `{person}{drinking_from}{cup…}` | drinking water 14–16 · drinking water 2 23–27 · sink 31–34 · coming back in 22–25, 68–71 |
| Cup in the sink | in the record of collected photo-model answers (World State), the place of the cup (`cup…`) is `in_sink` (the changed criterion; see the record below) | drinking water 28–31 · drinking water 2 42–48 · sink 48–52 · coming back in 86–92 |
| Person not visible | `{person}{not_visible}{…}` | drinking water 30–31 · drinking water 2 0, 47–48 · sink 0–1, 51–52 · coming back in 0, 35–49, 88–92 · TV 0, 45–46 |

A span ends "at the end of that second" (e.g. 14–16 means from 14.0 s to just before 17.0 s). In "coming back in", 1:08–1:11 is written 68–71 and 1:26–1:32 is written 86–92.

## What is counted (per group, 5 videos × 3 runs combined)

1. **Caught:** whether the line existed at least once within the answer span widened by 3 s on each side (two photo intervals). Counted O/X per span and written as "spans caught / all spans".
2. **Share of time covered:** the share of the answer span's length during which the line existed (measured on the answer span only, without the added 3 s).
3. **False line time:** seconds during which the line existed outside the answer span ± 3 s. E.g. the time `{person}{sitting_on}{…}` existed while the person was standing.
4. **Photo model log:** per photo, the result (used, malformed), time per answer (median, 95%, longest), number of re-asks, photos dropped. Counted the same way as for 9B (`aws_tables.py`, table 3).

## Not scored

- Lines for brief actions such as holding a cup, pouring from a bottle or drinking ongoing (the answer spans are complex and the photo-model prompt asks differently).
- TV on/off lines (no TV-on signal was put into the judgment text).

## Rules

- The criteria above are not changed after seeing the results. If they are changed, the reason and the numbers before and after are both written down.
- **The same scoring code** is used for 9B and 35B-A3B.
- Temperature is the server default (not set in the photo-model prompt). The range (lowest to highest) over the 3 runs of the same setup is reported.
- The judge (experiment 4) is not part of this run.

## Record of a scoring-code fix (found while testing on the 9B records, before the 35B-A3B results)

- The first code built spans from `start`/`end` lines only. But the judgment text does not show a `start` line whose photo time is too old. In the 9B drinking-water video, `{person}{sitting_on}{unknown}` had no `start` line, only `[ongoing] … since 22:04:55` and `end 22:05:12`, so the sitting span was empty (counted as 0–1 of 6 caught).
- Fixed code: a span starts at a `start` line **or** an `[ongoing] … since <time>` line, and ends at an `end` line (or, if there is none, the last judgment time at which it continued). Judgment times after the end of the video are cut at the end of the video.
- Only "how spans are built" changed. The answer spans, the ± 3 s and the counting stay the same.

## Record of a criterion change ("cup in the sink", after seeing the 35B-A3B results)

- **Criterion before:** whether the judgment text has a `{cup…}{inside}{sink}` line.
- **Numbers before:** spans caught of the 4 answer spans: 9B 0 / 0 / 0, 35B-A3B 0 / 0 / 0 (each of the 3 runs). Share of time covered 0% for both.
- **Why it changed:** the code that writes the judgment text (`src/brain/keyword/text.ts`) writes only "held in the hand" among an object's places as a line. Places such as in the sink or on the table are never written as lines. So this line can never appear in the text, however right the photo model is (my mistake: the code was not checked when the criterion was set). The record of collected photo-model answers shows the cup's place changing to `in_sink` for both models.
- **New criterion:** a span where the cup's (`cup…`) place was `in_sink` in that record counts as "the line existed". It starts at the time of the photo where the value was first set (the time the photo was taken) and lasts until the end of the video. The answer spans, the ± 3 s and the counting stay the same.
- This criterion only measures whether the photo model was right. The text the judge reads does not contain this line.
