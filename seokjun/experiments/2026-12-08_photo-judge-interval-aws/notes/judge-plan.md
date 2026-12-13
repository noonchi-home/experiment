# Judge AI test plan: does it get the "current state" from our keywords? (2026-12-07, before review)

Run only after this document is reviewed. The scoring rules are set before running and not changed after seeing results.
Decisions and their reasons go in `decisions.md`.

## 1. Question

If the judge AI (the real app's daytime judge AI, `src/brain/userfsm/pick.ts`) picks the person's current state
("drinking", "finished drinking", "watching TV" etc.) from **our photo keywords** alone (frozen in round 3), does it do as well as when given the **answer keywords**?

- Answer keywords = keyword answers a person wrote by watching the video (`answers/<video>.json`). This is the score the judge AI can reach when the keywords are perfect (the upper end).
- Our keywords = `runtime/pilot-out/final-r3/keywords-3d/<video>.txt` (72 hit lines − 10 false lines = 62).
- The difference between the two is "the score lost because the keywords fall short".

Verdict rule (set before running): if our keyword score is **not more than 10 points lower** than the answer keyword score, "the judge AI judges well enough with these keywords".
If the lower end of the 95% range of the difference is above −10 points, "enough"; if the range straddles −10, "unknown"; if the whole range is below, "falls short". (The same frame as the judge AI size experiment.)

## 2. What changes and what stays fixed

- **What changes: one thing, the keywords** (answer keywords / our keywords).
- **Fixed:**
  - Judge AI model: `qwen/qwen3.5-35b-a3b`. The same model as the real app server's default (main `deploy/compose.yaml` line 172 `Qwen/Qwen3.5-35B-A3B-FP8`, decided in the 12-04 experiment). Called through the OpenRouter API. The GPU server is not started.
  - One provider fixed: **DeepInfra, FP8 quantization** ($0.14 per million input tokens, $1.00 output, OpenRouter list 12-07). Fallback to other providers off (`allow_fallbacks: false`).
  - Temperature 0, thinking off (`reasoning: {enabled: false}`), answer length limit 300 (12-07; 2048 at first).
  - The test app copy's (section 3) instructions, state and trigger lists, answer FSM, 2-second decision interval, 10-second observation window.
- The key is read only from the environment variable `OPENROUTER_API_KEY` and sent only in the `Authorization` header. Only keyword text and instructions leave this PC (no photos or faces).

## 3. Test app copy: keep our words and make the app read them (decided 12-07)

A copy of app main (666cefb9) with only the changes below. The full set of changes = `../code/pilot/judge-app.patch` (difference from the copy as received).

| Changed place | Content |
|---|---|
| relation list (`vocab.ts`) | add carrying (walking while holding) and looking_at (looking at) |
| signal code (`triggers.ts`) | the only values read as places are room names, not visible and unknown (unknown 2-slot lines such as `{person}{standing_at}` and `{cup_2}{moving_up}` no longer produce a fake "person appeared") |
| signal code | 6 looking-at signals: start and stop of watching TV, reading and using a laptop (start and end of `{person}{looking_at}{tv, book, laptop}`) |
| signal code and lists | beer removed: beer_can from the drinking-container group, the speech signal "asked for beer", the actions "bring beer" and "clear beer can" (decided 12-07) |
| state list (`lists.ts`) | cooking, dishwashing, using a phone and grooming removed. Left: drinking, eating, watching TV, using a laptop, reading, resting (decided 12-07) |
| instructions (`pick.ts`, English version) | relation descriptions for carrying, looking_at, standing_at without furniture, moving_up and moving_down; "cup_N numbers cups and bottles" (cans removed) |

The text given to the judge AI uses the app's words: `dining_chair` → `chair`, a cup or bottle placed from the hand onto the sink counter → `{cup_N}{inside}{sink}`, rename lines are removed.
Rooms and TV: person's room = the answer room (answers/rooms.json), object's room = the plan room of the furniture it is placed on, or the person's room if in hand, TV = on/off at the answer times of kw-tv.
The time format is the same as the app's; `(new)` is added by the app's TriggerPicker. The answer keywords are made with the same converter.

Answer shape (the instructions' "# Answer" section, runner `--answer`): full = as in the app (one sentence of scene and one of reason first), bare = the answer only, basis = only the basis lines per activity, in the vocabulary. Answer length limit 300 tokens (decided 12-07).
The food word ramen, for eating, was added to the photo AI's vocabulary (run_models.py), but the test videos have no eating scenes, so the frozen keywords this time are unchanged.

## 4. Test set

| Video | Length | Decisions (every 2 s) | FSM of the day | Answer states (original video seconds, `../data/answers/states.json`) |
|---|---|---|---|---|
| kw-water2 | 49 s | 24 | FSM 3 | unknown 0–22, drinking 23–44, finished drinking 45–46, unknown 47–48 |
| kw-tv | 46.6 s | 23 | FSM 2 | unknown 0–18, watching TV 19–33, finished watching TV 34–44, unknown 45–46 |
| kw-reenter | 93 s | 46 | FSM 1 | unknown 0–21, drinking 22–34, unknown 35–50, drinking 51–86, finished 87–88, unknown 89–92 |

- **"Finished" aligned with the app main instructions (12-07):** finished = clearing away what the activity left (putting the cup in the sink, turning off the TV). Leaving the seat or a pause between sips is not finished.
  So in the old answers (`gt-spans.json`, "finished when leaving the seat") only the finish times were moved to when the cup was cleared away. Unknown when the person is not visible.
- "Both right": pouring and the TV turning on (as in the old answers), kw-reenter 51–68 s (back with the cup on the table but not drinking yet: both drinking and unknown).
- [Current state]: the last answer state other than "unknown" up to 2 s before that decision (idle if none).
- FSMs are FSM 1, 2 and 3 of `answer-fsm.json` as they are.

## 5. Scoring

- The judge AI's answer is a list holding one state per activity. If the answer activity's (drinking or watching TV) state is in the list, that is used; otherwise it counts as "unknown".
  Decisions that answered another activity not in the answers (e.g. using_phone ongoing) are counted separately.
- **Main score: balanced accuracy** = the share right per state (unknown / ongoing / finished), averaged. This keeps a judge AI that always answers "unknown" from scoring high.
- Lateness allowance: decisions within 2 s (one decision) after the answer state changes count as right for both the state before and after.
- Answer failures (not JSON, a state not in the list, a cut-off answer) count as "unknown", with their number recorded separately.
- Each keyword set is run **3 times** (server computation can wobble even at temperature 0). The score is the mean of the 3, reported with the number of decisions where the 3 runs answered differently.
- 95% range of the difference (ours − answer keywords): pair up the same decisions and resample in 10-second blocks 10,000 times.
- Also reported (not used for the verdict): score per video, confusion table per state (answer × reply), the triggers and basis lines the judge AI picked, and the keyword text at each wrong decision.

## 6. Order of work

1. Build the converter (`../code/pilot/judge_text.py`), the scorer (`../code/pilot/judge_score.py`) and the runner (`../code/pilot/judge_run.ts`, using the app main's TriggerPicker and FsmLlm as they are). Tests first.
2. (Dropped) The instructions are not changed (section 3).
3. Trial: kw-water2 once with the answer keywords (24 calls). Check that the answer shape, thinking off and the fixed provider work, look at the token count of one call, then stop and report.
4. Main experiment: 2 keyword sets × 3 videos (93 decisions) × 3 runs = 558 calls. A separate result folder per run (`runtime/pilot-out/judge/<keywords>-run<number>/`).
5. Score, results table, record in decisions.md and commit.

## 7. Cost

- One call: about 3,000 input tokens (about 2,500 of instructions + observation text) × $0.14/million + about 200 output tokens × $1.00/million ≈ $0.0006.
- Main experiment, 558 calls ≈ **$0.35**, about $0.4 with the trial. Recalculated from the real token counts after the trial.
- **Trial actual (12-07):** $0.0102 for 24 calls (65,135 input and 5,278 output tokens, 0 thinking tokens, DeepInfra only). About $0.24 for 558 calls.
- OpenRouter balance $29.17 (checked 12-07). Cap $3: stop and report if it looks like going over.

## 8. Limits (to state with the results)

- 3 videos, one person, one home. All were already seen while fixing the keyword rules (round 3).
- The TV signal was fed at the answer times (written by a person). There is no lag of a real appliance signal.
- Rooms are the answer rooms (the same for both keyword sets; rooms are not what is compared). If a real robot gets the room wrong, results may be worse.
- "Finished" is only the 1–2 s when the cup is put in the sink, so it is measured by only 1–2 decisions. The finished score swings a lot by chance.
- The test app copy differs from the real app (section 3). Using the results in the real app needs the same changes in the team app.
- OpenRouter's 35B-A3B FP8 can compute slightly differently from the real robot server (vLLM) even with the same quantization. Response time is unrelated to robot speed and is not measured.
- [Current state] is fed from the answers, so the real flow where "one wrong decision makes the next wrong too" is not measured. The real flow where triggers move the FSM is not run this time either.
- The answer keywords were also written by a person in 0.1–0.5-second steps and are not perfect.

## 9. To decide

- (Decided 12-07) TV signals and rooms are fed in automatically (section 3).
2. **Instruction language:** the English version (the same as the real server) — recommended. Downside: results for the Korean version are unknown.
3. **Provider:** DeepInfra FP8 ($0.14/$1.00) — recommended (the same FP8 as the real server, and the cheapest among those). Downside: Darkbloom is cheaper ($0.065/$0.75) but its quantization is FP4, so it differs more from the real server.

## 10. Revised test: signal scoring + "look" (12-07, before review)

The team design (main README "FSM-Gated"): the judge AI = picks one signal and its basis lines from the keyword text; states and robot actions come from a rule table (FSM).
Added: when it seems YOLO could not see something or wrote it oddly, the judge AI writes a "look", and only then does the photo AI (VLM) look directly.
This time only stage 1: whether the judge AI writes a "look" in the right places. Stage 2, actually looking at the photo (VLM on the team GPU server), is decided after the stage 1 results.

### 10.1 What is added to the judge AI

The instructions' "# Answer" section is replaced with the following (runner `--answer look`). The rest of the instructions (task 1 state, 2 signal, 3 basis) are as in the test app copy.

```
# Looking at the photo
- The photo AI that writes the observation sometimes makes mistakes, and some things cannot be written in its words.
  If a line looks wrong (a relation that ends and starts again within a few seconds, an object that vanishes and comes back,
  an object whose kind changes, lines that contradict each other), or you need something the lines cannot show to pick
  the trigger, write "look": one short question about the latest photo. Otherwise "look": null.
- Looking at the photo is slow. Ask only when the answer could change the trigger you pick.

# Answer
- basis: for each activity you answer, the observation lines you picked its state from, copied word for word (only the {…} part, at most 3 lines per activity).
- Answer with one JSON object only (no explanation, no markdown):
{"basis": {...}, "state": [...], "trigger": "<trigger or none>", "evidence": <evidence or null>, "look": "<question or null>"}
```

### 10.2 Signal scoring (main scoring)

- Signal answers = `../data/answers/signals.json`: the test app's signal code run on the answer keywords. kw-water2 13, kw-tv 9, kw-reenter 28 = 50.
- Like the app, the runner takes the signal time = the time of the line where the change was written (TriggerPicker offsetMinutes 0).
- Right = a signal of the same name within ±2 s of the answer time (one per answer signal). A signal with no partner in the answers = a fake signal.
- Score: caught = right answer signals ÷ 50, and the number of fake signals. Reported two ways:
  ① signals the app actually emitted (picked by the judge AI + the code's safety net when it did not pick), ② only signals the judge AI picked itself.
- Verdict rule: "enough" if our keywords' ① caught is not more than 10 points below the answer keywords' (95% range of the difference, resampling 10-second blocks of the same video 10,000 times).
- State scoring (section 5) is reported alongside for reference.

### 10.3 "Look" scoring

- Places to look = where running only the signal code on our keywords differs from the answers (12-07, no cost):
  kw-water2 44–46 s (putting it in the sink missed; person disappearing comes first), kw-tv 8–9 s (looking at the TV flickers), kw-tv 37–40 s (getting up from the sofa 3 s late, looking at flickers),
  kw-reenter 13–15 s (fake getting up and sitting down), 52–53 s (reading flickers), 78 s (fake cup lifted and put down). 6 places.
- Caught = for each place to look, whether a "look" was written at least once in the decisions within 4 s from that time (how many of the 6).
- False questions = the number of "look"s written outside the places to look, and the number written when run with the answer keywords (the answer keywords have no wrong lines, so all of those are false questions).

### 10.4 Running

- 2 keyword sets × 3 videos (93 decisions) × 3 runs = 558 calls, answer length limit 300 tokens. About $0.2 by the trial's numbers (24 calls). Cap $3.
- A separate result folder per run (`runtime/pilot-out/judge/look-<keywords>-run<number>/`).
- Code that changes: `--answer look` in the runner, signal time (offsetMinutes 0), signal and "look" scoring in the scorer (tests first).
