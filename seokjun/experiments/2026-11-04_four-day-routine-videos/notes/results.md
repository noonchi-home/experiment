# Four-day routine experiment: results (base paper method, no inverse planning) — final

Final results of the run on 2026-11-04. They replace the interim results of 06:00 that day (kept locally). Scores, raw memory, figures and the draft answer key are listed in the [experiment README](../README.md).

## Conclusions first

1. **On all four days the FSM memory (rules built from the days before) did better than no memory.** Action F1: A2 0.41 vs 0.04, B1 0.27 vs 0.00, B2 0.25 vs 0.08. The time to the first correct action was also shorter with the FSM (A2 3.9 s vs 13.0 s, B2 5.5 s vs 12.5 s).
2. **The FSM was better even on B1, the first day the routine changed from studying (A) to evening (B).** The lights-off and desk-lamp-off rules carried over. In the paper (Section 4.3) the old memory got in the way on the first day after a change; here it was the opposite.
3. **After the B1 reflection, every rule of routine A (book, laptop, can) was deleted.** The prompt says "do not delete a rule just because it did not appear today". Only the routine B rules were kept anyway. If a routine A day came back, it would have to be learned from scratch.
   - In the paper's Figure 7 (page 8), after 5 days of A and the first day of B, the A stages (meal, eating, work, tidying, leaving) and an A rule ("pour cereal → milk") remain, and only the changed rule is edited ("sit down → cereal" becomes "sit down → vitamins"). Our result differs. The paper does not say whether they were still there after 5 days of B.
   - A likely reason (interpretation, not checked): the paper's B shares the "laptop work → leave" stages with A (Appendix D.1), but our B has no reading or laptop, so the A stages did not fit the B flow. The model's thinking says "the stages must be rebuilt to fit the actual flow" and "the book and laptop stages are not supported by today's video, so remove them". Also, our A memory came from 2 days, the paper's from 5.
4. **List memory (rules only, no stages; added at 11:14) scored about the same as FSM memory.** Action F1: A2 0.34, B1 0.30, B2 0.30, against 0.41, 0.27 and 0.25 for the FSM. But running A1 (no memory) twice with exactly the same input gave F1 0.04 and 0.15. So the FSM–list gap (0.03–0.07) is within chance, and neither can be called better. The gap to no memory (0.2–0.4) is larger than that. List memory did not delete the routine A rules after B1.

## Scores

| Day | Condition | Action F1 | Precision | Recall | "Do nothing" F1 | Mean time to first action (s) | Bring-to-person | Malformed answers |
|---|---|---|---|---|---|---|---|---|
| A1 | No memory (first day, same for both conditions) | 0.04 | 0.03 | 0.07 | 0.72 | 12.4 | 3 missed | 0 |
| A1 | No memory (same input run again in the list experiment) | 0.15 | 0.23 | 0.19 | 0.74 | 10.0 | 3 missed | 0 |
| A2 | **FSM memory** | **0.41** | **0.59** | **0.37** | 0.74 | **3.9** | 1 on time, 2 missed | 0 |
| A2 | List memory | 0.34 | 0.60 | 0.32 | 0.75 | 3.3 | 1 on time, 1 late, 1 missed | 0 |
| A2 | No memory | 0.04 | 0.03 | 0.07 | 0.73 | 13.0 | 3 missed | 0 |
| B1 | **FSM memory** | **0.27** | **0.26** | **0.29** | 0.72 | **11.2** | 2 missed | 0 |
| B1 | List memory | 0.30 | 0.31 | 0.35 | 0.71 | 10.8 | 2 missed | 0 |
| B1 | No memory | 0.00 | 0.00 | 0.00 | 0.68 | 12.7 | 2 missed | 0 |
| B2 | **FSM memory** | **0.25** | **0.47** | **0.21** | 0.69 | **5.5** | 1 on time, 1 missed | 0 |
| B2 | List memory | 0.30 | 0.46 | 0.28 | 0.71 | 12.0 | 2 missed | 0 |
| B2 | No memory | 0.08 | 0.23 | 0.10 | 0.68 | 12.5 | 2 missed | 0 |

- Action F1, precision, recall: averaged over the actions in that day's answer key (the paper's Section 4.1 method). Time to first action: from the start of the answer span to the first time that action is chosen; the span length if it is never chosen.
- Each condition was run once (temperature 0.3, so a rerun may differ a little). The paper plots the range over several runs.

## Span by span

| Day | Answer span | FSM memory | No memory |
|---|---|---|---|
| A2 | Cup → next to the person (28–70 s) | given at 32 s (on time) | missed |
| A2 | Clear book and cup (106–113 s) | at once | not done |
| A2 | Can → storage (160–169 s) | after 1 s | not done |
| A2 | Lights off / desk lamp off | 1 s / 1 s | not done / 2 s |
| B1 | Lights off (128–132 s) | after 2 s | not done |
| B1 | Desk lamp off (159–164 s) | at once | not done |
| B1 | Cup for vitamins, cup during the meal, clearing | all missed | all missed |
| B2 | Cup during the meal → next to the person (70–116 s) | 71 s (after 1 s, on time) | missed |
| B2 | Lights off / desk lamp off | 1 s / at once | not done / at once |
| B2 | Cup for vitamins (17–31 s), clear the cup after vitamins, clear after eating | missed | only "clear the cup after vitamins", 2 s |

**Wrong choices:**
- On B1 the FSM followed the routine A habit and chose "book → next to the person" twice.
- The no-memory condition chose "can → storage", which does not exist on B days, 8 times on each of B1 and B2. The model often took the black vitamin bottle on the desk for a "can".

## How the rules changed (FSM memory)

| Reflection | States / rules | What changed |
|---|---|---|
| After A1 (first build, 438 s) | 6 / 8 | sit down → book; reading → cup; book closed → cup to the dishwasher; typing → can; laptop closed → can to the bin; walking to the switch → lights off; phone put down → desk lamp off (+ "bring the laptop", which is not in the action list) |
| After A2 (revision, 313 s) | 6 / 8 | Same rules, conditions widened with "or" (e.g. "looks at the book or leaves the desk → cup"). Matches the paper prompt's "if the person did it themselves, widen the condition" |
| After B1 (revision, 200 s) | 5 / 6 | **All routine A rules deleted.** Sit down → cup and bowl; finished eating → bowl and cup to the dishwasher; lights off and desk lamp off kept. No vitamin rule appeared |

Raw text: `../runs/memory/fsm_<day>뒤.json` (`뒤` = "after"). Figures: `../figures/fsm_memory_after_A2.png`, `../figures/fsm_memory_after_B1.png`.

## List memory (added at 11:14)

The paper's comparison condition. Rules are built with the same reflection method but only as a list of "condition → action", without stages (states) or transitions. The prompt is the paper's list prompt with the same 9 replaced sentences as for the FSM.

| Reflection | Rules | What changed |
|---|---|---|
| After A1 (first build, 535 s) | 8 | phone put down → book; book opened → cup; book closed → cup to the dishwasher; bring the laptop; bring a can; laptop closed → can to the bin; walking to the switch → lights off; phone put on the bed → desk lamp off |
| After A2 (revision, 415 s) | 8 | Same rules, conditions widened with "or" (the same change as the FSM memory) |
| After B1 (revision, 551 s) | 9 | **Routine A rules not deleted.** Added "stands up leaving the bowl → bowl to the dishwasher"; changed "can → bin" to "storage". No vitamin rule appeared |

- **Empty-desk scene:** I expected that without stages the list memory would wrongly choose "lights off" at an empty desk in the middle of the day, after the person left. That did not happen. List memory chose lights off wrongly once, at A2 184 s (the lights were already off), and the FSM memory once, at B1 133 s (already off).
- **Same input, different answers:** A1 runs without memory in both experiments, and all 202 model inputs were identical down to the text and photos (checked). Yet a different action was chosen in 22 of the 202 seconds (temperature 0.3). A single run cannot separate differences of about 0.1.

Raw text: `../runs/memory/list_<day>뒤.json`; scores: `../runs/scores/scores_list.json`.

## Run log

- Model: Qwen/Qwen3.5-27B at original precision (BF16). Server: one RunPod H100 SXM 80 GB, vLLM 0.33.0, context length 81,920 tokens.
- Choosing an action: up to 9 photos every second (1 s apart), thinking off, temperature 0.3. About 4.4–5.5 s per call, about 2,700–3,700 input tokens.
- Reflection: 200 photos, thinking on. 45,717–53,096 input tokens, 8,186–15,031 output tokens, 200–438 s.
- Run in two parts.
  - Part 1 (pod 05:54–06:21): all of A1, the A2 action choices, and the whole no-memory condition. At about 06:1x the experiment program on the local computer was killed for lack of memory.
  - Part 2 (new pod 09:17–09:42, same GPU type and vLLM version): calls already finished were reused (0 new calls, checked), and the run continued from the A2 reflection.
- Reflection answer length limit: 16,384 for A1 (the actual 15,031 came close), raised to 24,000 for A2 and B1. This is our safety limit, not a paper value.
- RunPod cost (estimate): part 1 about 27 min × $4.01 ≈ $1.8, part 2 about 25 min × $4.01 ≈ $1.7, about $3.5 in total. The balance was $33.61 just before the part 2 pod started (09:16); the balance after part 2 was not checked. Both pods were stopped (not deleted; disk cost $0.000/hour).
- Part 3, list memory (10:12–11:16, new H100 SXM pod, vLLM 0.33.0): about 64 min × $4.01 ≈ $4.3 (estimate; more than the $2.7 expected, because the model download took about 9 minutes and reflection took longer than with the FSM). Balance $31.47 at 10:22; the balance after stopping was not checked. Stopped at 11:16 ("Not running" confirmed).

## Differences from the paper

One camera (desk, switch and bed videos joined); 9 photos 1 s apart for choosing an action (paper: 5 photos 2 s apart); the time shown to the model is nominal (one day per round, starting at 10 p.m.); the day summary is the collection of the per-second scene descriptions from action choosing; 9 prompt sentences replaced (space, storage places, camera, turning off, dishwasher); our own vLLM server (H100 SXM); a limit on the reflection answer length; in spans with two correct answers, either one counts; the answer key is a draft (version 3) before final review.

## Things to think about (next experiments)

- **Deleting rules:** after B1 the A rules disappeared, even though the prompt says not to. A good comparison is whether inverse planning ("what is this person's goal?") can tell "today is just a different routine" from "the study routine is gone".
- **Vitamin cue:** the vitamin bottle was seen as a "can", and no vitamin rule appeared. The small photos (640×360) may be the reason (not checked).
- **Missed hand-overs:** the book (A), the can (A) and the cup for vitamins (B) were missed even with FSM memory. These objects are brought in from outside the frame after the person gets up and leaves, so the cue is short.

## Files

- In this repository: `../runs/scores/` (three conditions, `scores_fsm.json`, `scores_list.json`, `scores_nomem.json`; no memory for A2, B1, B2), `../runs/memory/` (raw FSM and list memory after A1, A2, B1), `../figures/` (two FSM memory figures and their HTML sources), `../data/answer-key/` (answer for every second; draft version 3 before final review; for the evaluator only, never given to the model).
- Not shared: the videos, the per-second photos, and the full model requests and responses (kept locally). They show faces and are large.
- Code: `reflect_fsm/vllm_client.py` (vLLM server client), `reflect_fsm/routine_experiment.py` (four-day flow, `--memory-kind fsm|list`, `--no-memory`), `reflect_fsm/routine_scoring.py` (scoring), `reflect_fsm/video_frames.py` (video → photos), `scenarios/routine/` (action list and prompt replacements), 5 test files in `tests/`.
- The inverse-planning design draft is under separate review and not yet in this repository.
