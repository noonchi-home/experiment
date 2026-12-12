# User FSM replay: day and night AI on recorded videos (2026-12-01 to 12-02)

**Short report: [report.pdf](report.pdf)** (2 pages)

**Using paper-style prompts and scene-graph judgment text, the robot never gave wrong help over five days. The night AI learned up to 10 of the 12 answer-FSM arrows and kept them to the end.**

Every number comes from the scoring criteria (`notes/scoring.md`, fixed before scoring) and the scoring script (`code/score.mjs`).

- **Best run (group 3, ko-2)**
  - Day 2: learned 5 of the 6 answer arrows.
  - Days 3 to 5: learned 10 of 12 (83%) and kept them through day 5.
  - Both timers were right: drinking 25 s, TV 60 s.
  - No made-up help arrows.
- **Old judgment text, five days (group 2):** the FSM built on night 1 was identical to answer FSM 1. All 5 answer arrows were learned, with no extra arrows.
- **Effect of fixing the prompts (group 1)**
  - The first prompt (a) got 11–14% of its arrows right and made up 3 help arrows.
  - After the prompt fixes, runs c and e-1 learned all 5 answer arrows, and 56–100% of their arrows were right.
- **In all four five-day runs, the robot gave wrong help 0 times.**

## Why I ran this experiment

The user FSM (the robot's habit map) is built at night from the day's records and used by day to pick the person's state and trigger. Before using it on live video, I replayed recorded videos as days to see whether the day and night AI give wrong help and how many of the answer FSM's arrows the night AI learns.

## What I did

### What was run

By day, every 2 s an LLM reads the judgment text written by World State and picks the person's current state and one trigger. The code then follows the FSM and runs robot actions and timers.

At night, the LLM builds or revises the FSM from that day's record. If the FSM breaks one of the 9 build rules, the LLM is asked once more; if it still breaks a rule, the previous FSM is kept. Each night's FSM carries into the next day.

- LLM: DeepSeek `deepseek-flash` (day: thinking off, temperature 0; night: thinking on, temperature 0.3).
- Videos: five short videos filmed by a team member: drinking water, drinking water 2, leaving and coming back, TV, sink.

| Group | Run | Judgment text | What changed | Lists |
|---|---|---|---|---|
| 1. Water video as two days | a-first | old text (`kw-water.thigh`) | first code | `lists-12-01-with-refill.json` |
| | b-night-paper-prompt | same | night prompt moved to the paper's reflection prompt | same |
| | c-new-line-mark | same | only lines new since the last judgment are marked "(new)" | `lists-12-01.json` |
| | d-no-more-arrows | same | removed the paper's "when unsure, add more" line | same |
| | e-day-paper-prompt-1 to 3 | same | day prompt moved to the paper's predictor prompt; same setup three times | same |
| 2. Five videos as five days | one run | single-photo fact text (`kw-*.facts`) | day prompt fitted to 3-slot scene-graph lines; alignment bug fixed | `lists-12-02-old-text.json` |
| 3. Five videos as five days | ko-1, ko-2, en-1 | interim scene-graph text (`kw-*.graph2`) | English list names, English prompts added | `lists-12-02-scene-graph.json` |

The five days run in this order:
1. Drinking water.
2. Leaving and coming back.
3. TV, with appliance signals for TV on at 0:15 and off at 0:34.
4. Drinking water 2.
5. Sink.

### How the design got here

1. **The LLM decides the state; the code follows.**
   - At first the code moved the state on triggers.
   - Now the LLM picks the state, and the code aligns to it when the LLM names the same state twice in a row.
   - Aligning never takes a timeout arrow; this is the bug found in e-1 and e-3.
2. **The night prompt follows the paper's reflection prompt.**
   - The first, short prompt made up help the person never gave (1-a).
   - We moved the paper's wording over and removed the "when unsure, add more" line.
   - For the same reason, "refill the cup with water" was taken out of the action list.
3. **The day LLM reads scene-graph judgment text.**
   - It started from relations over several photos, moved to World State judgment text, then to `{subject}{relation}{object}` scene-graph lines.
   - This was done on the keyword side, in [noonchi PR #6](https://github.com/noonchi-home/noonchi/pull/6).

## Results

### Scores (re-scored 2026-12-03)

- **Recall** is the share of answer arrows learned.
- **Precision** is the share of the night AI's arrows that match the answer.
- Full day-by-day numbers are in `runs/scores.md`.

#### 1. Water video as two days (day 1 → day 2)

| Run | Recall | Precision | Made-up help arrows | Wrong help |
|---|---|---|---|---|
| a-first | 40% → 40% | 14% → 11% | 3 → 3 | day 2, 17 s: "refill the cup" |
| b-night-paper-prompt | 40% → 40% | 40% → 33% | 0 → 1 | 0 |
| c-new-line-mark | 100% → 100% | 83% → 56% | 0 → 1 | 0 |
| d-no-more-arrows | 40% → 40% | 40% → 29% | 1 → 1 | 0 |
| e-day-paper-prompt-1 | 80% → 100% | 100% → 83% | 0 → 0 | day 2, 31 s: "clear the cup" (alignment bug) |
| e-day-paper-prompt-2 | 0% → 0% | 0% → 0% | 1 → 1 | 0 (activity taken for "eating") |
| e-day-paper-prompt-3 | 0% → 0% | 0% → 0% | 0 → 0 | day 2, 27 s: "clear the cup" (alignment bug; "eating") |

#### 2 and 3. Five videos as five days (recall, day 1 to day 5)

| Run | Day 1 | Day 2 | Day 3 | Day 4 | Day 5 | Timers | Wrong help |
|---|---|---|---|---|---|---|---|
| 2. old text | 100% | 100% | 58% | 58% | 58% | drinking 10 s (wrong from day 2), no TV timer | 0 |
| 3. ko-1 | 0% | 83% | 75% | 58% | 58% | drinking 30 s ok, TV timer on day 3 only | 0 |
| 3. ko-2 | 0% | 83% | 83% | 83% | 83% | drinking 25 s and TV 60 s, both ok | 0 |
| 3. en-1 | 0% | 67% | 50% | 50% | 58% | drinking 50 s ok, no TV timer | 0 |

One note on the criteria. `notes/scoring.md` sets "drinking timer > 15 s from day 2" by day number. For the water video's second day the answer is "FSM 1 unchanged", which arguably has no timer limit; read that way, the 10 s timers of runs a and d on day 2 would be correct. The criteria were not changed after scoring.

### What to fix next

- **Results swing a lot under the same setup.**
  - Of the three identical runs e-1 to e-3, two (e-2 and e-3) took the person's activity for "eating", so they learned none of the answer arrows.
  - ko-1 and ko-2 ended day 5 at 58% and 83%.
- **The "clear the cup" in water runs e-1 and e-3 was wrong help.**
  - When the day AI aligned the state to "drinking ongoing", the code took the "timeout → clear the cup" arrow.
  - The person was still holding the cup (31 s; the cup went into the sink at 35 s).
  - The bug was fixed that night (12-01 22:21), and the five-day groups ran on the fixed code.
- **Many extra arrows.** On days 3 to 5 of the five-day runs, only 41–63% of the arrows are right. Without extra timer stops on triggers the answer does not have (such as "picked up cup → stop timer"), it is 46–83%.
- **Scene-graph text, day 1: the FSM is empty in all three runs.** That day's text has no `mouth_on` line, so drinking was never seen.
- **TV timer:** the old-text run and the English run never built one.
- **Old text, day 2:** the timer stayed at 10 s; the answer is longer than 15 s.
- **Limit of this benchmark:** the day answer is "do nothing" in all five videos.
  - So it only measures restraint; a robot that never acts gets a perfect day score.
  - Measuring missed help needs videos where the robot should help.

### Limitations

- Five videos, each about a minute of activity.
- Only 1-e and the Korean group-3 setup ran more than once. The night LLM has a temperature, so results vary a lot even with the same setup (1-e-1 to 3).
- Cost was recorded only for group 2 (DeepSeek $0.04).

## How to rerun

- Code: `src/brain/userfsm/` and `scripts/userfsm-replay.ts` in [noonchi PR #7](https://github.com/noonchi-home/noonchi/pull/7) and [#8](https://github.com/noonchi-home/noonchi/pull/8), merged into main.
- The code changed slightly between runs.
  - The commit of each run was not recorded at run time.
  - The 14 in-between commits (11-30 to 12-02) are in [`code/app/`](code/app/) of this folder, with their original dates. They add new files on top of noonchi commit `c70b760f`. In noonchi main they were squashed into one commit (`9253a655`), whose `scripts/userfsm-replay.ts` and `src/brain/userfsm/pick.ts` differ slightly from the last commit here.
  - The "What was run" table lists what differed.
- Rerun with the current code:

```
INFERENCE_MODE=openai PAM_LLM_BASE_URL=https://api.deepseek.com PAM_LLM_MODEL=deepseek-flash PAM_LLM_API_KEY=… \
  npx tsx scripts/userfsm-replay.ts --lists <this folder>/data/lists/lists-12-02-scene-graph.json --out out [--lang en] day1.jsonl day2.jsonl …
```

Pass the key only through the environment. The current code reads the final judgment-text shape (room places, posture relations), so it will not reproduce these records exactly.

## Files

| Path | Contents |
|---|---|
| `report.pdf`, `report.tex` | 2-page summary report (LaTeX) |
| `notes/scoring.md` | scoring criteria (Korean), fixed and reviewed before scoring |
| `code/score.mjs` | scoring script. `node code/score.mjs` rebuilds `runs/scores.json` and `runs/scores.md`. No AI calls |
| `runs/scores.json`, `runs/scores.md` | all scores: arrows per day, missing answer arrows, made-up help, unmapped names |
| `runs/1-water-two-days/*/day1-2.json` | water video as two days, 7 runs |
| `runs/2-five-days-old-text/day1-5.json` | five videos as five days, old judgment text |
| `runs/3-five-days-scene-graph/{ko-1,ko-2,en-1}/day1-5.json` | five videos as five days, scene-graph text |
| `runs/3-five-days-scene-graph/inputs/` | the judgment text group 3 read (one `{"t", "text"}` per 2 s) |
| `data/lists/` | state, trigger and action lists. They were not saved at run time, so they were rebuilt from the keyword list code (`src/brain/keyword/lists.ts`) as it was when each run happened. `lists-12-02-old-text.json` is identical to the file saved at the time |
| `README.ko.md` | the Korean original of this README |

Each `dayN.json` holds one day:
- `input`: the judgment text file it read.
- `lang`: the prompt language.
- `picked`: every 2 s, the text the day LLM saw (`text`), its raw answer (`raw`), the trigger it picked (`result`), and answers the code rejected (`rejected`).
- `happened`: the robot side (state moves, actions, timers, ignored triggers).
- `night`: the FSM built that night (`fsm`), rule errors (`errors`), number of asks (`tries`), and whether the previous FSM was kept (`kept`).

The judgment text of groups 1 and 2 is in noonchi:
- [`keyword-video-2026-12-01/kw-water.thigh.keywords.jsonl`](https://github.com/noonchi-home/noonchi/blob/main/docs/experiments/keyword-video-2026-12-01/kw-water.thigh.keywords.jsonl)
- [`keyword-video-2026-12-02/kw-*.facts.*`](https://github.com/noonchi-home/noonchi/tree/main/docs/experiments/keyword-video-2026-12-02)

The answers are in [`keyword-video-2026-12-01/answer-days.md`](https://github.com/noonchi-home/noonchi/blob/main/docs/experiments/keyword-video-2026-12-01/answer-days.md).

The group 2 record is the same as noonchi's [`keyword-video-2026-12-02/replay-5days/`](https://github.com/noonchi-home/noonchi/tree/main/docs/experiments/keyword-video-2026-12-02). It is copied here so that all user-FSM runs sit together.

No photos or videos are included.
