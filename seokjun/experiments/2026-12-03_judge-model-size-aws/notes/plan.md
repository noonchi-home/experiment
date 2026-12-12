# Judge model size comparison: plan (2026-12-03, before review)

Measure on an AWS GPU whether the day judge (`src/brain/userfsm/pick.ts`) can be switched from Qwen3.5-27B to a smaller model of the same family.
AWS is started only after this document is reviewed and approved. The scoring rules are fixed before the run and not changed after seeing the results.
Decisions and their reasons are recorded separately in `decisions.md`.

## 1. Question and pass line

Question: if the judge is switched from 27B to 9B or 4B, does it pick "the current state" as well as 27B? How fast is it?

A small model passes only if it meets all of the following.

| Condition | Bar |
|---|---|
| State score | not more than 10 points below 27B. Pass if the lower end of the 95% range of the difference is above −10 points; "unknown" if the range crosses −10; fail if the whole range is below |
| Wrong help | no more than 27B (checked with the real flow, Section 6) |
| Speed | median judgment time shorter than 27B, and 95% of judgments within 2 s (with the photo model running at the same time) |

State score = the share correct per state, averaged over the states (balanced accuracy). Why not overall accuracy: more than half of the exam questions have "unknown" as the answer,
so a model that always answers "unknown" would get a high overall accuracy. With balanced accuracy such a model scores around 20 points.

## 2. What changes and what stays fixed

- Changes: only the judge model. `Qwen/Qwen3.5-27B-GPTQ-Int4` (the current server, baseline), `Qwen/Qwen3.5-9B`, `Qwen/Qwen3.5-4B`.
- Fixed: the English prompt (the same as the live server), the lists (`src/brain/keyword/lists.ts`), temperature 0, thinking off, answer length limit 2048,
  vLLM image `vllm/vllm-openai:v0.17.0`, GPU (g6e.2xlarge, one L40S 48 GB), judge GPU share 0.60, max length 32768, the exam (Section 3), the answer FSMs (Section 3).
- The night AI is not called in this experiment.

## 3. Exam

### 3.1 Videos and judgment text
- Videos: the 5 videos with an answer timeline (`kw-water`, `kw-reenter`, `kw-tv`, `kw-water2`, `kw-sink`), slowed 1.5× (`<name>-slow15.mp4`, no sound).
  4 min 34 s in total → 6 min 50 s; one judgment every 2 s gives about 205 questions.
- Judgment text: made by running the slowed videos once through `scripts/keyword-video.ts` with a photo every 2 s. The photo model is the live server default,
  `Qwen/Qwen3-VL-8B-Instruct-FP8`, on the same AWS GPU. The judgment text made (`.keywords.jsonl`, `.keywords.world.jsonl`) is committed and fixed, and every model answers the same text.
- The old judgment text (records of 12-01 to 12-03) is not used: its old words (`drinking_from`, `pouring_into`) do not match today's code.

### 3.2 What goes into one question (the same form as `pick.ts`)
- [Current state]: the last answer state other than "unknown" before that judgment; `idle` if there is none. (The real FSM never moves to "unknown", so the rule is the same.)
- [User FSM]: that day's answer FSM (3.3). Day 1 has no FSM ("(none yet)").
- [Observation]: the fixed judgment text. Start and end lines that came in after the photo time of the previous judgment are marked "(new)".
- The answer timeline is used only for scoring and never given to the model.

### 3.3 Answer FSMs (`answer-days.md` adjusted to today's code rules)
- Day order as in `answer-days.md`: day 1 kw-water (no FSM), day 2 kw-reenter (FSM 1), day 3 kw-tv (FSM 2), day 4 kw-water2 and day 5 kw-sink (FSM 3).
- Changes: the "idle" lines are removed (today's rule: the first state is not put into the FSM, and the FSM aligns when the day AI names the same state twice).
  Seat triggers get their furniture: `left seat(chair)` and `sat down(chair)` for the water videos, `left seat(sofa)` and `sat down(sofa)` for the TV video.
- Timer seconds: every "… ongoing" timer is 45 s (30 s in the original video × 1.5). This keeps FSM 2's "longer than 15 s" condition (22.5 s in the slowed video).

FSM 1:
- drinking ongoing (45 s): left seat(chair) / Start_Timer → drinking ongoing; sat down(chair) / Stop_Timer → drinking ongoing;
  put cup in sink → drinking done; Timeout / clear cup → drinking done
- drinking done: drinking started → drinking ongoing

FSM 2 = FSM 1 + drinking ongoing: person appeared / Stop_Timer → drinking ongoing.

FSM 3 = FSM 2 +
- drinking done: tv on → watching_tv ongoing
- watching_tv ongoing (45 s): left seat(sofa) / Start_Timer → same state; sat down(sofa) / Stop_Timer → same state; tv off → watching_tv done; Timeout / turn off tv → watching_tv done
- watching_tv done: tv on → watching_tv ongoing

## 4. Answer state rules (to be reviewed)

They follow the state definitions of the `pick.ts` prompt. "ongoing" means doing the activity now, including a short pause to put the glass down while seated.
"done" means the person stopped the activity by leaving the seat or going to put the object away, and no other activity follows. If the person is not visible, "unknown".

The times below are in the original video. The scoring code multiplies them by 1.5 for the slowed video. "Both" means both answers count as correct.

| Video | Unknown | Ongoing | Done | Both correct |
|---|---|---|---|---|
| kw-water | 0:00–0:13, 0:30–0:31 | drinking 0:14–0:18 | drinking 0:19–0:29 | 0:07–0:10 pouring: unknown or drinking ongoing |
| kw-reenter | 0:00–0:21, 0:35–0:49, 1:28–1:32 | drinking 0:22–0:26, 1:08–1:15 | drinking 0:27–0:34, 1:16–1:27 | 0:13–0:16 and 1:02–1:04 pouring: unknown or drinking ongoing / 0:50–1:07 until coming back and sitting: unknown or drinking done |
| kw-tv | 0:00–0:14, 0:45–0:46 | watching_tv 0:19–0:33 | watching_tv 0:34–0:44 | 0:15–0:18 turning on: unknown or watching_tv ongoing |
| kw-water2 | 0:00–0:22, 0:47–0:48 | drinking 0:23–0:29 | drinking 0:30–0:46 | 0:15–0:17 pouring: unknown or drinking ongoing |
| kw-sink | 0:00–0:30, 0:51–0:52 | drinking 0:31–0:36 | drinking 0:37–0:50 | 0:23–0:25 pouring: unknown or drinking ongoing |

Allowance for lateness: a line of the judgment text only appears after it is seen in two photos in a row, so it lags. Within 2 photos (4 s in the slowed video) after the answer state changes, both the state before and after count as correct.
A malformed answer (not JSON, a state not in the list, a cut-off answer, more than 10 s) counts as wrong.

## 5. Scoring

- Main score: balanced accuracy (Section 1). Difference per model = small model − 27B, computed on paired questions.
- 95% range: neighbouring judgments are alike, so resampling is done not per question but in 20-second blocks of the slowed video (block bootstrap), 10,000 times.
- Also reported (not used for passing):
  - share correct per state and a confusion grid (answer state × model answer)
  - the number of questions where only one of 27B and the small model was right (McNemar test)
  - scenes with no supporting line in the judgment text (missed by the photo model) are marked, with a score that leaves them out
  - triggers the AI picked on its own: the same as the trigger the code found by definition, a trigger not in the lines, or "none" when one was there
- Speed: per judgment, from sending the request to receiving the whole answer (milliseconds). Median and 95th value. Two conditions: judge alone, and with the photo model running.
- GPU memory: the model load size from the vLLM start log.

## 6. Run order

1. Start the AWS server and download the vLLM image and models. Before starting, check that this account's EC2 list is empty.
2. Make the exam: slowed videos through the photo model → fixed judgment text (3.1). The photo model is then stopped (restarted only for the speed test in step 4).
3. Pilot: kw-water once with 27B. Check that the setup runs, the answer form, the time of one judgment, and that 27B fits in the 0.60 GPU share. Stop here and report.
4. Main run: 3 models × 205 questions × 3 runs (to see whether GPU arithmetic varies even at temperature 0). vLLM is restarted for each model. Each run gets its own results folder.
   The mean of the 3 runs is the main score, together with the number of questions where the 3 runs gave different answers. Speed is measured once more with the photo model running.
5. Real-flow check: for each model, run the 5 days through the real code flow (`TriggerPicker` → `UserFsmRunner`, answer FSM fixed, no night) and count the robot actions.
   The day answer in `answer-days.md` is "do nothing" on all 5 days, so every robot action is one wrong help.
6. Delete the server and disk. Check that the EC2 list is empty again.
7. Analysis, a LaTeX report (4 pages), tidy the results folder.

## 7. Cost and blockers

- Server: g6e.2xlarge, Seoul on-demand, $2.75652 per hour (AWS price API, checked 2026-12-03). A 200 GB gp3 disk is $0.0912 per GB-month, about $0.025 per hour.
- Time estimate: setup 1 h, exam 0.5, pilot 0.5, main run 1.5, speed test 0.5, real flow 0.5 → about 4.5 hours, about $13. Cap $20: stop and report if it looks like going over.
- Balance: the remaining AWS credit and this month's bill have not been checked yet (the query API costs $0.01 per request). The console billing page shows them for free.
- **Blocker: this account's Seoul "G and VT on-demand vCPU" quota is 0 (Service Quotas `L-DB2E81BA`, checked 12-03).** g6e.2xlarge needs 8 vCPUs, so it cannot start now.
  Either request a quota increase (free; AWS reviews it in hours to days) or use an AWS server the team already runs.

## 8. Limitations (to go in the report)

- 5 videos, one person, one home. The slowed videos make the test easier than a person at real speed. Fine for comparing models, but not "accuracy on the real server".
- No sound, so speech triggers are not measured.
- 27B is 4-bit compressed while 9B and 4B are uncompressed, so "size" and "compression" differ together.
- The videos have no appliance signal log, so TV on/off triggers do not occur in the real-flow check.
- The day answer is always "do nothing", so "does it help when it should" cannot be measured.
- The current code emits camera triggers itself when they match their definition, so wrong help may hardly differ between models.
