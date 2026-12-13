# First run of the slide design (2026-12-02): single-photo facts → three-part scene-graph text → day decision → night FSM

Built and run end to end following the slide design. Answers: `../keyword-video-2026-12-01/answer-timeline.md`, `answer-days.md`.

## What was run

| Stage | What | Settings | Cost |
|---|---|---|---|
| 1. Keyword extraction | 5 videos fed into World State (`scripts/keyword-video.ts --facts-only`) | photo AI OpenRouter `openai/gpt-5.4-mini` (thinking off), single-photo facts mode (`VLM_FACTS_ONLY=1`), fake hub | $0.37 (OpenRouter balance 34.47 → 34.10) |
| 2. 5-day replay | day 1 water drinking → day 2 leave and re-enter → day 3 TV (appliance lines inserted: TV on 0:15, off 0:34) → day 4 water drinking 2 → day 5 sink | FSM side `scripts/userfsm-replay.ts` (commit e20a4093, day instructions fitted to the three-part text), day and night LLM DeepSeek `deepseek-flash`, lists afd47b78 (20 states, 44 triggers, 11 actions) | $0.04 (DeepSeek balance 88.52 → 88.48) |

Code: keyword side 56040707 (World State single-photo facts mode), afd47b78 (three-part text and lists). Records: `kw-*.facts.keywords.*` and `replay-5days/day1~5.json` in this folder.
Below, "photo at N s" is the time the line's photo was taken, converted to video seconds (±2 s). Lines usually reach the decision text 4–6 s later (confirmation by 2 photos with the same value + photo AI answer time).

## Stage 1: did it notice drinking (compared with the 12-01 design)

12-01 design = the photo AI looks at several photos and writes "drinking" directly (`../keyword-video-2026-12-01/kw-*.thigh.*`). 12-02 design = what one photo shows, "{person}{holding to mouth}{cup, bottle, can}".

| Video | When drinking actually happened | 12-01 "drinking" | 12-02 "holding to mouth" |
|---|---|---|---|
| Water drinking | 0:14–0:16 | 0:08 (pouring water, wrong), 0:14 | 0:16 |
| Sink | 0:31–0:34 | 0:22 and 0:26 (pouring, closing the lid, wrong), 0:33, 0:37 | 0:31 |
| Water drinking 2 | 0:23–0:27 | 0:15 (pouring, wrong), 0:25 | 0:24 |
| Leave and re-enter | 0:22–0:25, 1:08–1:11 | 0:16 (pouring, wrong), 0:20, 1:08 | **0:22–0:25 missed**, 1:10 |
| TV | (no drinking) | "watching TV" at 0:10 (while the TV was off, wrong) | no activity. TV screen on 0:15, off 0:34 |

- The 12-01 design wrote pouring water as "drinking" in all 4 videos. The 12-02 design made that mistake 0 times.
- On the other hand, the 12-02 design missed 1 of 6 drinking scenes (the first in leave and re-enter).

Other lines (12-02):
- Sitting: water 0:05, sink 0:20, water 2 0:12, leave and re-enter 0:10 and 0:59 match the answers. TV at 0:17 is 6 s later than the answer's 0:11.
- **A new mistake, "lying down":** water 2 0:09, leave and re-enter 0:57. Both were when the person bent over to sit down.
- Seat empty: water 0:29, TV 0:44, sink 0:50, water 2 0:46, leave and re-enter 0:34 and 1:27. They match the answers.
- Cup in the sink: 3–6 s later than when the cup went in (same as 12-01).

## Stage 2: 5-day replay

| Day | Day answer | Day result | Night answer | Night result |
|---|---|---|---|---|
| 1 water | do nothing | did nothing | FSM 1 | **Same as FSM 1.** In drinking ongoing, leave seat → start timer, sit down → stop timer, timeout → drinking done + clear the cup, put the cup in the sink → drinking done, in drinking done, drinking started → drinking ongoing. Timer 10 s |
| 2 leave and re-enter | do nothing (a timer of 15 s or less would clear wrongly) | did nothing. It missed the first drinking, so it never entered drinking ongoing (the scene to be tested did not happen) | add "person appeared → stop timer", timer over 15 s | "person appeared → stop timer" **appeared**. **Timer stayed at 10 s (wrong)**. Extra: in drinking done, "picked up the cup → drinking ongoing" |
| 3 TV | do nothing | did nothing | FSM 3 (enter on TV on, leave-seat and sit-down timers, TV off → done, timeout → turn off the TV) | TV off → watching TV done is right. The entry trigger is "watching TV started", not TV on. No TV timer, leave-seat or sit-down arrows. **"Watching TV stopped → turn off the TV" (wrong)** |
| 4 water 2 | do nothing | did nothing (started the timer on leaving the seat at 0:46 and stopped it when the person appeared) | unchanged | **made up "standing at the fridge → bring a glass of water" (wrong)** |
| 5 sink | do nothing | did nothing | unchanged | **added putting down the cup, picking up the cup and drinking started to the timer arrows (wrong)** |

- The robot helped wrongly during the day 0 times in 5 days.
- The "state" chosen by the day decision AI was almost always "unknown" until "drinking started" appeared. So the only way for the FSM to enter a state is "state alignment".

## Wrongly chosen triggers (day decisions)

| What | Times | Reason (the reasoning in the decision AI's answer) |
|---|---|---|
| "Seat not visible" (rejected by the code) | 12 | chosen just because the person was not visible. The FSM-side check blocked it |
| "Cup became empty" | 2 | day 1: read "inside of cup cup_2 not visible (guessed)" as "empty". Day 4: chose it from "bottle bottle_2 empty (guessed)" (the rule requires "not guessed") |
| "Lying on the sofa" | 1 | bending over while sitting down was written as "{person}{lying}{?}", and it was chosen without "{person}{on}{sofa}" |

## Fix candidates (not fixed yet)

1. **One missed drinking (leave and re-enter 0:22–0:25):** "holding to mouth" must be visible in a single photo, so it is missed when no 2-second photo catches the moment the cup is at the mouth.
2. **Two wrong "lying down":** these happen when bending over to sit down.
3. **Reading "inside not visible" as "empty":** this attribute line could be dropped from the decision text or reworded (write contents only when confirmed).
4. **State "unknown":** the state name ("drinking water") and the trigger name ("drinking") are not linked. The FSM session proposed putting a pairing list (drinking = drinking water …) into the instructions. This may clash with the 12-01 decision "the three lists are not linked", so it is a question to be decided.
5. **Night FSM:**
   - It could not raise the timer seconds (day 2).
   - For TV it used "watching TV started" instead of the appliance trigger (day 3).
   - On days 4 and 5 it made up arrows when nothing should change.
   - These are problems of the FSM side's night instructions.
