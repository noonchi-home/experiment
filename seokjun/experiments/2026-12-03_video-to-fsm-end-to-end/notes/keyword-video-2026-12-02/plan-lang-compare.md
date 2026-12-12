# Experiment plan: Korean vs English day and night instructions (before review, 2026-12-02)

Run only after review (experiment rules in section 8 of `docs/keyword-pipeline.md`).

## What we want to know

With the same decision text as input, does changing only the instruction language (Korean or English) make (1) the day decision AI choose triggers more correctly, and (2) the night AI build an FSM closer to the correct FSM?

## What to fix from the previous experiment (graph2-5days-ko2, en)

1. Day decisions differed between versions, so the night AI got different material to begin with. Night differences could therefore not be attributed to the instructions.
2. The night AI (temperature 0.3) ran only once each. The FSM differs even with the same input.
3. If one night is wrong, every following day gets tangled (night 1 came out empty, so from day 2 it rebuilt from scratch).

## What is fixed

| What | Value |
|---|---|
| Decision text | the 5 videos' `runtime/videos/kw-<video>.graph2.keywords.jsonl` (existing records; the photo AI is not called again) |
| TV appliance lines | on day 3 (TV), tv on at video 0:15, tv off at 0:34 (`kw-tv.graph2.with-appliance.jsonl`) |
| Lists | noonchi-fsm `runs/userfsm/lists-graph.json` (built from the keyword side's lists.ts: 20 states, 37 camera and speech triggers, 8 appliance triggers, 11 actions) |
| Model | DeepSeek `deepseek-flash`, day temperature 0 with thinking off, night temperature 0.3 with thinking on (the current code as is) |
| Previous day's FSM | **the correct FSM is given every day**: day 1 an empty FSM, day 2 correct FSM 1, day 3 correct FSM 2, days 4 and 5 correct FSM 3. Mistakes of one night do not spread to the next day |
| Timer seconds of the correct FSMs | the answer table gives only ranges, so they are set as: FSM 1 T = 10 s (no limit on day 1), FSM 2 T = 30 s (over 15 s), FSM 3 TV timer U = 30 s |

## What is run

| Stage | Runs per version | Reason |
|---|---|---|
| Day decisions (5 videos) | 1 | temperature 0 gives almost the same answers |
| Night FSM (5 nights) | 3 | temperature 0.3 makes answers vary. Night N gets that version's day-N decision record and the correct previous-day FSM |

Two versions, Korean and English. 5 days × 2 versions for the day, 5 nights × 3 runs × 2 versions = 30 night runs.

## Scoring rules (set before running, not changed after seeing results)

### Day decisions

All events that should produce a trigger were taken from the answer timeline (`../keyword-video-2026-12-01/answer-timeline.md`). If a trigger of the same name was chosen within the event's window (from 2 s before the start to 8 s after the end in video time, since the decision text arrives 3–6 s late), it is "caught". Cups, bottles and cans all count as "cup" (the same rule as lists.ts).

| Video | Event (video time) → correct trigger |
|---|---|
| Water drinking | 0:00 person appeared · 0:03 put down cup · 0:05 sat down · 0:06 picked up the bottle (picked up cup) · 0:07–0:10 poured into cup · 0:11 put down the bottle (put down cup) · 0:13 picked up cup · 0:14 drinking started · 0:17 drinking stopped, put down cup · 0:21 picked up cup · 0:22–0:30 left seat · 0:28 put cup in sink |
| TV | 0:01 person appeared · 0:09–0:11 sat down · 0:19 watching_tv started · 0:33–0:34 watching_tv stopped · 0:37–0:45 left seat |
| Sink | 0:02 person appeared · 0:03 picked up cup · 0:17 put down cup · 0:18–0:20 sat down · 0:21 picked up the bottle · 0:23–0:25 poured · 0:26–0:28 put down the bottle · 0:29 picked up cup · 0:31 drinking started · 0:35 drinking stopped, put down cup · 0:40 picked up cup · 0:37–0:51 left seat · 0:48 sink |
| Water drinking 2 | 0:01 person appeared · 0:05 put down cup · 0:09–0:11 sat down · 0:12 picked up the bottle · 0:15–0:17 poured · 0:18–0:21 put down the bottle · 0:22 picked up cup · 0:23 drinking started · 0:28 drinking stopped, put down cup · 0:32 picked up cup · 0:30–0:47 left seat · 0:42 sink |
| Leave and re-enter | 0:01 person appeared · 0:04 put down cup · 0:09–0:10 sat down · 0:11 picked up the bottle · 0:13–0:16 poured · 0:17–0:20 put down the bottle · 0:21 picked up cup · 0:22 drinking started · 0:26 drinking stopped, put down cup · 0:27–0:35 left seat · 0:50 person appeared · 0:58–0:59 sat down · 1:00 picked up the bottle · 1:02–1:04 poured · 1:05 put down the bottle · 1:07 picked up cup · 1:08 drinking started · 1:12 drinking stopped, put down cup · 1:15 picked up cup · 1:16–1:28 left seat · 1:26 sink |

- Events caught: for each trigger kind (person appeared, sat down, picked up cup, put down cup, poured, drinking started, drinking stopped, left seat, sink, watching TV started and stopped), caught / events.
- Wrongly chosen triggers: triggers (other than none) that fall in no window of an event of the same name. The same trigger chosen several times within one event window counts as one.
- Events with no evidence line at all in the decision text (missed by the photo AI, e.g. graph2's water drinking 0:14 drinking and leave-and-re-enter 1:08 drinking) are marked "not in text" separately, and the instruction comparison is also counted without them. Whether an evidence line exists is decided by the scoring script, which looks for that event's line in the decision text (e.g. `start {person}{mouth_on}` for drinking).

### Night FSM

Each night is compared with the correct FSM (`../keyword-video-2026-12-01/answer-days.md`).

| Night | Arrows that should exist |
|---|---|
| 1 | the 6 of correct FSM 1 (the decision text has no day-1 drinking line, so this record cannot build them: only check that nothing is made up) |
| 2 | correct FSM 2 = FSM 1 + "person appeared → Stop_Timer", timer over 15 s |
| 3 | the 7 TV arrows of correct FSM 3 |
| 4, 5 | unchanged (correct FSM 3 as is) |

- Correct arrows: arrows matching a correct arrow in state, trigger (any overlap), action and destination state.
- **Made-up help (most important)**: arrows not in the answer that carry a robot action (other than Start_Timer and Stop_Timer).
- For days 4 and 5, count changed arrows and made-up help.
- For each version, report the mean of the 3 runs and the worst value.

### How to choose

Choose the version with less made-up help. If tied, by correct night arrows, then by day events caught.

## What to build (before running)

1. A script in noonchi-fsm that gives the correct previous-day FSM and runs the night several times (`scripts/userfsm-eval.ts`, new file). It reuses the existing replayDay and repeats only the night.
2. JSON for correct FSMs 1, 2 and 3 (with the timer seconds above).
3. A scoring script (the rules above exactly).
4. Before running, check that no replay run is still going, and use a separate result folder per version.

## Cost

About 150 day decisions × 2 versions, 30 nights. Judging from the previous experiment (about $0.08–0.12 per version for 5 days), about $0.3 in total. Check the DeepSeek balance before running (currently $88.17).

## For review

1. Is giving the correct previous-day FSM every day (not carrying one night's mistakes into the next day) acceptable?
2. Can the correct FSM timer seconds be set like this (10, 30, 30 s)?
3. Day 1 water drinking has no drinking line in this record. Leave it and only check "nothing made up"?
4. Are the day event table and the 8-second window right?
