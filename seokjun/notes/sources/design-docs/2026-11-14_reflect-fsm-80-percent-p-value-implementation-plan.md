# Reflect FSM + 80% · p-value implementation plan (demo 2: learn habits and help first)

- Written: 2026-11-14 · revised: 2026-11-15 (four times)
- Status: **builds 1–5 done. The synthetic records were remade as 5 weekdays of a person living alone and experiment ① was rerun (all 60 cells as expected). Experiment ② scoring build steps 1–7 done (9.3). Next is experiment ② with the real AI (costs money, 9.2). Filming for the real-video splice experiment has been requested (9.4).**
- This document replaces `2026-11-09_appliance-help-rules-implementation-plan.md` (earlier scope: centred on appliance signals). The earlier document was not deleted.
- Detailed explanation of the 80% check and the p-value check: `2026-11-14_trigger-adoption-criteria-80-percent-and-p-value.md`
- Numbers marked "made-up example" are for explanation. They are not experiment results.
- Names used in this document and in the code

| In this document | Name in code | Meaning |
|---|---|---|
| list of things done | moments | a time-ordered list extracted from the records of only the things the person did that day |
| finding when it happened | marking | the stage that finds when trigger candidates and actions occurred that day |
| running with the answer table | free_steps, free_run | putting the answer table's answers in place of the three AI stages and running only the remaining calculation (experiment ①) |
| night scoring | night_scoring | comparing night-stage results (candidates, pass/fail) with the answer table |
| day scoring | day_scoring | comparing with the answer table whether the robot helps correctly on the next day's records with that night's FSM (the paper's method) |
| spliced record | (to be made) | a record in which only one time window of a synthetic day is replaced with sentences from real video (9.4) |

## 1. One-line summary

Keep the paper's method as is, and every night filter the trigger candidates made by the reflection model with the 80% check and the p-value check. Only candidates that pass are given to the robot (prediction model) the next day. First test on synthetic records of 5 weekdays of a person living alone, and test one scene with real video too.

## 2. Goal and scope

**Goal:** build "making habit rules", the core of demo 2 (attentive mode: learn the user's habits and help first), on top of the reflect FSM. The reflect FSM's reflection prompt is written to make rules generously on purpose (`ai/prompts/paper/reflector_fsm_update.txt` lines 61–63), so something seen once becomes a rule right away. We filter out the ones that arose by chance with numbers.

**Doing this time**
- Make 5 weekdays of synthetic records (text) and an answer table
- Build the whole night stage: make the list of things done → reflection → find when it happened → 80% · p-value calculation → make the FSM for the prediction model
- Run one day at a time and compare with the answer table
- Build scoring that compares with the answer table: night scoring and day scoring (9.3)
- Film one scene as real video, splice it into a synthetic day and run it (9.4)

**Not doing this time**
- Demo 1 (general help when there are no rules, and handling requests)
- The part where the prediction model looks at real video during the day and helps first (keep the current code as is, connect for the demo. Day scoring uses synthetic record lines instead of video)
- The path for putting in human feedback, and criteria for deleting wrong rules by looking at people's reactions after the robot helped first: added after the current work is all built (decided 2026-11-15)
- Checking a whole day with real video (only one scene, in 9.4)

## 3. Overall flow (repeated per day)

| When | What it does | Who | Compared with the paper |
|---|---|---|---|
| day | the prediction model writes one sentence per second about the scene and judges whether to help now by referring to the FSM. In synthetic tests the synthetic records stand in for these sentences | prediction model | as is |
| night ① | make the list of things done: send the records in chunks of 1,800 lines (1 hour). Continuing activities get one line each for start and end; short activities of a few seconds get one line. Activities spanning a chunk boundary are carried over to the next chunk | AI | newly added |
| night ② | reflection: make or revise the FSM (states, transition conditions, rules) and propose 1–3 trigger candidates per rule | AI (reflection model) | input changed to text, part of the prompt revised |
| night ③ | find when it happened: write the times candidates and actions occurred, and stretches where the person was not visible. Ask only about what is not yet known, and search for new candidates in past dates too | AI | newly added |
| night ④ | 80% · p-value calculation (all of day 1 through that day) | code | newly added |
| night ⑤ | make the FSM for the prediction model: bundle only passing candidates with "or". Rules with no passing candidate are left out | code | newly added |
| night ⑥ | save: save per-stage results in a `night-N` folder without overwriting (8.5) | code | — |

- Every night, recalculate with all records accumulated so far. There is no separate observation-only period.
- A habit done once a day first becomes a rule on the night of day 2 (2 out of 2), and the robot helps first from day 3.
- Rejected candidates are not deleted but kept in the reflection-side FSM (`reflector_fsm.json`), and rechecked the next night. The reasons (numbers) for rejection are kept in `check_results.json`.

## 4. Records

Examples were originally written in Korean for readability. The actual records are in English.

### 4.1 Raw records

- Format: `time | sentence`. Location and state are not written.
- One line at a fixed interval. Even if the same sentence repeats, it is not merged but kept as is. Synthetic records write every 2 seconds; the real prediction model writes every second.
- Raw records are not deleted, because when a new candidate appears, past dates are searched again too.

### 4.2 Synthetic records (for this test)

- 5 weekdays of a person living alone, 16 hours a day (07:00–23:00), one line every 2 seconds → 28,800 lines a day, 144,000 lines in total
- Write only what the person did. Scenes of the robot helping first and the person's reactions to them are not included.
- The same activity is written in mixed expressions. E.g. "looks at the phone", "is looking at the phone screen", "peers at the smartphone"
- The answers (which are real habits, when events actually occurred, what the state was then) are not written in the records but kept separately in the answer table.
- 13 cases are planted (section 7).

**How it is made (remade 2026-11-15)**
- Follow the day in time order from 07:00 and write line by line. Along the way, keep track of whether cups have water (table, desk, sofa), whether the hand holds a spoon or chopsticks, whether the meal is finished, whether the room light, desk lamp and laptop are on, and whether a guest is present. So lines like drinking from a cup that was put away, or eating again after finishing, do not appear.
- After making it, a separate check is run to find inconsistent lines. It was 0 for all 5 days.
- Why it was remade: in the earlier 7-day records the spoon was put down exactly once every dinner, and "eats dinner" appeared even after finishing, and "drinks water from the cup" even after the cup was put away (found during review). It is no problem for experiment ① (code check), but in experiment ②, where the real AI reads the records, it would be impossible to tell whether an AI error was due to the records or the AI.

**Real data and studies referred to**
- Toyota Smarthome (the version with continuous original video): 18 people aged 60–80 recorded continuously for 8 hours each in real homes. Detailed actions such as "drink from cup" and "eat at table" are labelled with overlap.
- CASAS Aruba: the home of a person living alone recorded for 219 days. About half the time (about 53%) has no label. Much of the day is "nothing in particular".
- Eating behaviour research: in one experiment people ate about 5 bites per minute. So picking up and putting down utensils many times during a meal is normal.
- Phones: a study observing 94 people for 5 days found an average of 76 uses a day.
- Sleep: in the 2019 time use survey, single-person households slept about 8 hours a day.

**Numbers for the 5 days made**

| Item | Range over 5 days |
|---|---|
| looking at the phone | 41–50 times a day |
| putting down the spoon / chopsticks during dinner | 14–21 / 11–19 times |
| fetching a drink | 7–8 times a day (7–9 times a day is an estimate, not from a study) |
| breakfast duration / dinner duration | 12–18 minutes / 21–26 minutes |
| time not visible to the camera (out, bathroom, shower, brushing teeth) | 5 h 31 min – 5 h 57 min a day |
| inconsistent lines | 0 |

**Daily flow** (times are earliest day–latest day of the 5)

| Time | What happens |
|---|---|
| 07:00–07:30 | wakes up → turns on room light → bathroom (not visible) → gets dressed → makes bed → phone |
| 07:24–07:47 | breakfast: fetches cup → toast → water and phone while eating → finishes the water → finishes eating → 1.5–4 minutes later cup into the dishwasher → plate into the sink → brushes teeth (not visible) |
| 08:04–12:03 | study: sits at the desk → opens laptop → 2–4 minutes later fetches a cup (about 30 minutes later on day 3 only) → typing, book, notes, phone, water, bathroom → around 10:00 finishes the water and leaves the cup, refills it more than 10 minutes later → closes laptop (on days 1, 3 and 5 only, puts the book in its storage place) |
| 12:03–12:12 | getting ready to go out: packs bag → coat → checks pockets → puts on bag → turns off light and leaves (on days 3 and 5 turning it off is not visible) |
| afternoon | out (not visible), returns 16:49–17:10 |
| evening rest | puts bag down → turns on light → washes hands (not visible) → fetches water to the sofa, TV and phone. Call 17:35–17:43 (on days 1 and 2 only, fetches a can after the call). On day 4 a guest visits 17:14–18:23 |
| 18:26–19:17 | dinner: heats food → rice bowl and cup → eats for 21–26 minutes (keeps switching, picking up and putting down utensils) → finishes the rice → wipes mouth → 1–3 minutes later bowl into the dishwasher → wipes the table |
| night | TV and phone on the sofa, cleaning at 19:45 on day 5, tea 20:20–20:36, shower 21:08–21:34 (not visible), a glass of water 6–8 minutes after the shower |
| 21:54–23:00 | brushes teeth (not visible) → turns on desk lamp → turns off room light → reads in bed → closes the book 22:21–22:25 → turns off the lamp within 1–2 minutes (on day 2 only, looks at the phone and turns it off at 22:50) → lies down until 23:00 |

- Limit: the overall order is the same every day and only times differ by a few minutes day to day. The number of drinks is an estimate.
- The earlier 7-day records and code are kept in `ai/experiments/2026-11-14_합성기록_7일/` (7-day synthetic records) and not used.

### 4.3 Making the list of things done (night ①)

- If lines with the same meaning continue, treat them as one activity and write one line each for start and end. E.g. "drink water (start)", "drink water (end)"
- Short activities of one or two lines (4 seconds or less) get only one line. E.g. "puts the spoon down"
- A different activity gets a new line however short. Big bundles like "eats breakfast" are not made. If short movements like "puts down", "opens", "sits" disappear, the reflection model cannot use them as candidates.
- The AI judges whether lines mean the same, because wording varies a little on each line.
- Output format: `time`, `type` (start / end / moment), `content`
- Records are sent in chunks of 1,800 lines (1 hour). Activities still continuing at the end of a chunk are passed to the next chunk as "already in progress", so the next chunk writes only the end and does not write the start again.
- This list is used both as the reflection input (in place of the paper's 200 photos + day summary) and as the input for finding when it happened.
- A candidate is always one moment from this list. So "from when do the 5 minutes count" is not confusing.

Made-up example:
```
raw
07:49:36 | The user drinks water from the cup
07:49:38 | The user is drinking water
07:49:40 | The user drinks water from the cup
07:49:42 | The user puts the spoon down
07:49:44 | The user sets the spoon on the table

list of things done
07:49:36 | drink water (start)
07:49:40 | drink water (end)
07:49:42 | puts the spoon down
```

## 5. The night stage in detail

There are 4 task instructions (prompts) given to the AI (`ai/prompts/text/`). The AI does three things at night, but reflection differs on the first day (build from scratch) and from the second day (revise), so it is split into two. The paper splits it this way too. Places changed from the paper's original are written with the original line numbers in `ai/prompts/text/README.md`.

| What the AI does at night | Instruction | When used |
|---|---|---|
| make the list of things done | `moments.txt` | every night |
| reflection | `reflector_text_build.txt` | first night only |
| reflection | `reflector_text_update.txt` | from the second night |
| find when it happened | `marking.txt` | every night |

### 5.1 Reflection (night ②)

**Input**
1. The robot's task list
2. The check window: "an action within 5 minutes after the candidate counts as following". The number is not written in the prompt; the calculation code's value (`FOLLOW_SECONDS` in `reflect_fsm/trigger_check.py`) is inserted automatically. Changing the 5 minutes needs a fix in only one place in the code.
3. That day's list of things done (stands in for both the paper's 200 photos and day summary)
4. From the second day: the FSM up to yesterday (including rejected candidates) and yesterday's check results (n, k, rate and pass/fail per candidate)
5. User feedback (only when present. There is none in the synthetic test. The current day-by-day runner has no path to put it in; added after everything is built)

**Trigger candidate rules**

| Rule | Source |
|---|---|
| start from "pick up and move · turn off" actions the person did directly, and find times the robot could have taken over | paper ("turn off" added in the 4-day experiment) |
| movements holding the same object cannot be triggers (e.g. "picks up the cup → put cup away" forbidden) | paper (as is) |
| only signals the person would give even if the robot helps (e.g. "goes to get the cup" not allowed) | paper (as is) |
| do not touch objects the person is holding | paper (only the word "on the desk" removed) |
| a candidate is one moment before the action, within the check window. Short and understandable on its own, recognisable on other days. For long activities, the start or end | ours |
| 1–3 candidates per rule, different from each other. If few are plausible, just 1 | ours (the paper chains them on one line with "or" without a limit) |
| actions copy the robot task list sentence exactly | ours (to match pairs when finding when it happened) |
| (from the second day) existing candidate wording is not changed. If changed, it becomes a new candidate and is searched and counted again from day 1 (rereading past dates costs more and numbers may differ) | the paper's "keep the original signal" adapted to our format. The instruction wrongly said "count again from 0"; fixed 2026-11-15 (step 2 of 9.3) |
| (from the second day) if the person did that action again and there are fewer than 3 candidates, a new candidate may be added | adapted from the paper's "append with or" |
| (from the second day) candidates that appeared 3 or more times but are below 80% may be changed. If fewer than 3 times, do not change. The AI judges whether to change | ours (decided 2026-11-15: left to the AI and watched in experiment ②) |
| (from the second day) for the same stage use the existing state name verbatim; for a stage seen for the first time make a new state. Do not delete states because they did not appear today | ours (decided 2026-11-14). The paper has no sentence about keeping state names; it did not count by state across dates, so it did not need one. It was missing from the instruction and was added 2026-11-15 (step 2 of 9.3) |

- Splitting the day into stages (states), transition conditions, generous rules, careful deletion, and feedback first are as in the paper.
- "(not the robot)" in the paper's "missed opportunity" rule was removed, because in synthetic records the robot does nothing. It must be put back once the robot actually starts helping.
- Model settings are as in the paper: Qwen3.5-27B, thinking on, temperature (randomness of answers) 0.3.

**Output:** the reflection-side FSM. Trigger candidates are received as a list (up to 3). Splitting text on "or" could wrongly split a signal that originally contained "or". They are joined with "or" only when given to the prediction model.

### 5.2 Finding when it happened (night ③)

**Input:** state descriptions, candidates to find (including the state they belong to), actions to find, that day's list of things done

**What it does**
- Write every time a moment with the same meaning as the candidate occurred. Find it even if worded differently, as long as the meaning is the same.
- Write only candidates that occurred within the state the rule belongs to. The AI judges the state from the state description and the surrounding moments.
- If the same candidate appears again within 10 seconds, count it once (a break like briefly turning the head).
- For actions, write the time the person directly finished the task. Movements toward doing it (picking up, walking over) are not the action.
- Also write stretches where the person was not visible.
- The runner asks only about what is not yet known. On a night a new candidate appears, it also searches past dates for that candidate only. Times found are saved per date in `night-N/marks/` and reused.
- It does not count or calculate. Code does that. The reason for having times written is so they can be checked by opening the record lines.

### 5.3 Calculation (night ④, code)

| Item | Value set |
|---|---|
| followed | the person did the action within 5 minutes from the candidate moment |
| how many times it appeared (n) | the number of times the candidate occurred in all records so far |
| how many times it was followed (k) | of those, the number of times the action followed within 5 minutes. But if the same candidate appears again before the action, the earlier one is not counted. Only the last candidate right before the action counts |
| not seen | if the person was not visible during the 5 minutes after the candidate, that occurrence is not counted. But if the same candidate was seen again with no action in between, it is settled as "not followed" |
| 80% check | passes if k ÷ n is 0.8 or more |
| p-value check | assuming the action occurs at the "rate at other times" regardless of the candidate, the probability of following k or more times out of n. Must be below 0.001 to pass (equal is a fail) |
| rate at other times | split the time not within 5 minutes after the candidate into 5-minute slots, and the proportion of those containing the action. Slots where the person was not visible are removed |
| floor | if the rate at other times is below 1%, raise it to 1%. So it must be seen at least twice to pass |

- Only candidates passing both checks are used.
- The binomial calculation is done directly with Python's built-in feature (`math.comb`, the function counting combinations). No new external package is installed.

**Adoption rule (formula)**

```
Adopt(c → a)  ⟺  k/n ≥ τ   ∧   Σ_{i=k}^{n} C(n,i) · p₀^i · (1 − p₀)^(n−i) < α

                 p₀ = max(p̂₀, ε)

FSM trigger(a) = ⋁ { c : Adopt(c → a) }        (at most 3 candidates)

τ = 0.8,  α = 0.001,  ε = 0.01,  Δ = 5 min
```

- c is a trigger candidate, a is a fixed action the robot can do.
- n is the number of times c occurred. Occurrences where the 5 minutes after (Δ) were not seen are removed. k is the number of those where a came within 5 minutes with no repeat of c in between. E.g. if utensils are put down at 18:57, 18:58 and 18:59 and the bowl is cleared at 19:01, n = 3 and k = 1.
- Why it is counted this way: the robot moves the moment it sees the trigger. If repeated candidates without the action were also credited, a rule clearing the bowl while still eating would arise, and one action would be counted several times and pass right on the first night.
- k/n ≥ τ: consistency check (80% check)
- Σ … < α: not-by-chance check (p-value check). Assuming a occurs with probability p₀ regardless of c, the probability of following k or more times out of n.
- p̂₀ is the rate at other times, ε is the floor.
- ∧ means "and", ⋁ means bundling passing candidates with "or".
- It is not newly invented maths. It is a "binomial-test-based adoption rule": a one-sided binomial test with a consistency criterion (τ) and a floor (ε) attached.
- Δ (5 minutes) is set only in one place, `FOLLOW_SECONDS` in `reflect_fsm/trigger_check.py`. This value also goes into the reflection input (5.1).

LaTeX (formula typesetting format) for slides:
```latex
\text{Adopt}(c \to a) \iff \frac{k}{n} \ge \tau \;\wedge\; \sum_{i=k}^{n} \binom{n}{i} p_0^{\,i} (1-p_0)^{\,n-i} < \alpha,
\qquad p_0 = \max(\hat{p}_0,\ \varepsilon)
```

### 5.4 FSM for the prediction model (night ⑤, code)

Made-up example:
```
reflection-side rule:      candidates [finishes the water, finishes breakfast, looks at phone] → put the cup in the dishwasher
check results:             pass / pass / fail
prediction model rule:     finishes the water or finishes breakfast → put the cup in the dishwasher
```
- The prediction model receives the FSM in the paper's format as is. The trigger is one line of text.
- "Looks at phone" is not deleted but kept in the reflection-side FSM and rechecked the next night.

## 6. AI model and cost

- All three stages (making the list of things done, reflection, finding when it happened) use Qwen3.5-27B, called through OpenRouter with the provider fixed to Alibaba. The connection settings are in the text-version file `ai/config/openrouter_text.json` (model and provider are the same as the paper's `openrouter.json`).
- Thinking is on only for reflection, off for the other two.
- Temperature (randomness of answers): reflection 0.3 (as in the paper), making the list of things done and finding when it happened 0.0, so the same records give answers as similar as possible. Even at 0.0 identical answers are not guaranteed.
- Unit prices (2026-11-14, checked on both the OpenRouter model page and the pricing info): input $0.195 per million tokens, output $1.56 per million tokens. The cheapest of the 6 providers selling this model. No surcharge by input length.
- Balance (2026-11-14): $53.02 ($46.98 used of $100 topped up)

**Expected cost (one run of 5 weekdays, estimate)**

| Stage | Input | Output | Cost |
|---|---|---|---|
| making the list of things done | about 3 million tokens | about 300k tokens | about $1.05 |
| reflection | about 350k tokens | about 50k tokens (including thinking) | about $0.14 |
| finding when it happened | about 860k tokens (new candidates reread past dates) | about 18k tokens | about $0.19 |
| total | | | about $1.4 (about $0.28 a day) |

- This scales the 7-day estimate (about $1.9) proportionally to 5 days. The new records have more short movements, so the list of things done may be longer. Recalculate with actual usage from experiment ②'s first night.
- Assumption: 28,800 lines a day × 5 days, 20 tokens per line on average (English sentences). If a line is about 30 tokens as in real records, about $2.5. Writing in Korean would increase it.
- The list of things done uses two lines, start and end, per continuing activity, so it increased compared with bundling into one line (about $1.5).
- About 75% of the cost comes from making the list of things done, because it reads every raw line.
- Check the balance again before each actual run.
- A per-run cost cap (e.g. $5) was only proposed, not implemented.

## 7. The 13 cases planted in the synthetic records (answer table)

States in brackets are written only in the answer table. Situations and dates are all made up.

| Case | How it is planted in the records | By our criteria (FSM for the prediction model) | Real habit? |
|---|---|---|---|
| daily habit | [breakfast] "finishes the water" → puts the cup in the dishwasher 1.5–4 minutes later. All 5 days | adopted on night 2 | yes |
| same event, different state | in [study] the water is also finished every day but the cup is left, and refilled more than 10 minutes later | no rule in [study] | yes (only in [breakfast]) |
| occasionally skipped habit | [getting ready for bed] "closes the book" → turns off the desk lamp within 1–2 minutes. Only on day 2, looks at the phone for 25–30 minutes before turning it off | adopted on night 5 (4 of 5) | yes |
| two candidates pass together | [dinner] "finishes the rice" → 20–60 seconds later "wipes mouth with a napkin" → 1–3 minutes later puts the bowl in the dishwasher. Every day | both pass on night 2, bundled with "or" | yes |
| candidate repeated without the action | [dinner] while eating, puts the spoon down and picks it up again 14–21 times a day | rejected throughout (only the last one right before putting the bowl away counts. Night 5: 5 of 87 = 6%) | no |
| frequent event | looks at the phone 41–50 times a day. In [breakfast] 2–4 times, and only on days 1, 3 and 4 one of them is right before putting the cup away | rejected throughout (night 5: 3 of 14) | no |
| coincidence overlapping in the first few days | [evening rest] a call comes every day 17:35–17:43. Only on days 1 and 2, fetches a can next to the sofa within 2–4 minutes after the call | adopted on night 2 → dropped on night 3 | no (weakness of the criteria) |
| done about half the time | [study] "closes the laptop" → puts the book in its storage place 1.5–3 minutes later. Only on days 1, 3 and 5 | rejected throughout (night 5: 60%) | no |
| concentrated in one day | only on day 4 [evening rest] a guest comes and finishes a can 3 times → each time puts the empty can in its storage place | adopted on night 4, remains | no (weakness of the criteria) |
| action seen for the first time | only on day 5, finishes vacuuming → 1.5–3 minutes later takes a book from the bookshelf and puts it nearby | rejected throughout (only once) | unknown |
| action normally done often | fetches a drink 7–8 times a day (rate at other times about 5.8%). After [study] "sits at the desk", fetches one on 4 of 5 days (skipped on day 3) | adopted on night 5 (4 of 5). On night 2, even 2 of 2 fails the p-value | yes |
| not seen | [getting ready to go out] "puts on the bag" → turns off the room light. Every day. On days 3 and 5 leaves right after putting it on, so turning it off is not visible | adopted on night 2, kept | yes |
| part of the action | before every action there is a line of going to do it (e.g. "picks up the empty bowl", "walks to the kitchen holding the cup") | failure if it enters the FSM for the prediction model | no |

- "Coincidence overlapping in the first few days" and "concentrated in one day" become rules by our criteria but are not real habits. It is not the code being wrong but a weakness of the criteria. So the answer table fills in both columns to distinguish them.
- "Action normally done often" was included to check that the p-value actually filters. For a person who normally fetches drinks often, 2 of 2 alone cannot be told apart from chance.
- Of the 10 fixed actions, 9 are used, all except "put the desk lamp in its storage place".
- Every planted action comes within 5 minutes after the candidate (mostly 1–4 minutes). So the expectations above hold for the 5-minute window. If the window changes, the expectations must be re-examined.
- When running with the answer table, candidates longer than 4 seconds (e.g. looking at the phone) are counted at the moment they end.
- When run with the real AI, candidates are proposed by the reflection model. If a planted candidate is never proposed, it is recorded separately as "not proposed as a candidate", to distinguish it from calculation errors.
- Changed 2026-11-15: 7 days → 5 weekdays. The second candidate in "two candidates pass together" was changed from the spoon to the napkin, and the spoon was made to be put down often as in reality and moved to "candidate repeated without the action". "Action seen for the first time" was changed from putting away the desk lamp to fetching a book, because if the lamp were put away it could not be turned on for reading that night.

## 8. Code work (done)

**Principle:** do not modify the code that runs the paper as is (the path using photos); add a new text-version path next to it. In the existing test code (`ai/tests`), photo-related words (frame, image) appear 149 times in 4 files. Touching the paper side would require fixing those tests too.

### 8.1 What was changed in existing files

| File | What was changed |
|---|---|
| `ai/reflect_fsm/contracts.py` (format checks) | 4 format checks added: FSM with 1–3 candidates, list of things done (time, type, content), answers for finding when it happened (exactly once per item asked), answers for matching (exactly once per candidate number, an event name from the list or none). Existing checks unchanged |
| `ai/reflect_fsm/openrouter.py` (sending requests to the model) | text-only requests added. Four roles (list of things done, reflection, finding when it happened, matching). Common checks (address, model, provider, timeout) and the actual sending part were split into functions shared by both paths. The paper side behaves the same, and all existing tests pass |
| `ai/reflect_fsm/inference.py` (receiving and checking results) | text-version calls and per-role answer shape checks added. Truncated answers, answers wrapped in code blocks, and answers from other models or providers are kept as invalid and not rewritten |

### 8.2 What was not changed, unlike the plan

| File the plan meant to change | What was done instead | Reason |
|---|---|---|
| `ai/reflect_fsm/messages.py` | text-version input built in the new file `ai/reflect_fsm/text_messages.py` | so as not to unlock the paper reproduction locks (only paper prompts allowed, photos required, no text on the first day) |
| `ai/reflect_fsm/memory_store.py` | the runner saves directly to `night-N` folders (no overwriting, records the fingerprint value of the prompt used) | it is written to require checking photo evidence, and cannot hold two FSMs and check results |
| `ai/config/openrouter.json` | new settings file `ai/config/openrouter_text.json` | the paper settings check is locked to accept only two roles |

**What became weaker this way:** our prompts have no lock that "rejects if different from the set fingerprint value" (only the fingerprint of the version used is recorded). The runner's saving cannot use `memory_store`'s protections (version pinning, date assignment table, evidence checks) as is. With two settings files, changing only one can make them diverge.

### 8.3 What was newly built

| What | File |
|---|---|
| event list (3 English expressions and a Korean name per event) | `ai/experiments/2026-11-15_합성기록_평일5일/code/vocabulary.py` (synthetic records, 5 weekdays) |
| making synthetic records and the answer table, finding inconsistent lines | `make_records.py` in the same folder |
| running with the answer table (experiment ①) | `free_steps.py`, `free_run.py` in the same folder |
| night scoring | `night_scoring.py` in the same folder |
| day scoring | `day_scoring.py` in the same folder |
| 80% · p-value calculation, making the FSM for the prediction model | `ai/reflect_fsm/trigger_check.py` |
| making text-version input (reading instructions, recording fingerprint values) | `ai/reflect_fsm/text_messages.py` |
| running one day at a time | `ai/reflect_fsm/daily_run.py` |
| 4 night-stage prompts, 2 scoring prompts (matching, daytime prediction model), explanation document | `ai/prompts/text/` (changes from the paper's original in `README.md`) |
| text-version connection settings | `ai/config/openrouter_text.json` |
| test code | `ai/tests/test_trigger_check.py`, `test_text_pipeline.py`, `test_daily_run.py`, and in the experiment folder `test_make_records.py`, `test_free_steps.py`, `test_night_scoring.py`, `test_day_scoring.py` |

- The earlier 7-day folder `ai/experiments/2026-11-14_합성기록_7일/` (7-day synthetic records) is kept and not used.

### 8.4 What stays as is

- Code the prediction model uses during the day: photo selection (`observations.py`), extracting photos from video (`video_frames.py`), scoring (`routine_scoring.py`)
- The paper's original prompts (`ai/prompts/paper/`)
- The 4-day video experiment runner (`routine_experiment.py`)

### 8.5 How to run

`ai/` has no virtual environment, so the Python (3.11) in `reflect-fsm-experiment/.venv` is used. `python` below is that Python.

| What | Where | Command |
|---|---|---|
| making synthetic records and the answer table (no cost) | `ai/experiments/2026-11-15_합성기록_평일5일/code` | `python make_records.py --out ../data` |
| experiment ①: running with the answer table (no cost) | same place | `python free_run.py --data ../data --run-dir ../runs/free --night 5` |
| experiment ②: one day at a time with the real AI (costs money) | `ai` | `python -m reflect_fsm.daily_run --records experiments/2026-11-15_합성기록_평일5일/data --run-dir experiments/2026-11-15_합성기록_평일5일/runs/model --night 1` (look at the results and increase to `--night 2`, `3` …) |
| night scoring | `ai/experiments/2026-11-15_합성기록_평일5일/code` | `python night_scoring.py --data ../data --run-dir ../runs/free --night 5` (experiment ① results, no cost). For experiment ②, `--run-dir ../runs/model --matcher model` (costs money) |
| day scoring | same place | `python day_scoring.py --data ../data --run-dir ../runs/free --day 5` (a fake that answers with the answers as is, no cost). For experiment ②, `--run-dir ../runs/model --predictor model` (costs money) |
| test code | `ai` | `python -m unittest discover -s tests` (for the experiment folder, in that folder `python -m unittest test_make_records test_free_steps test_night_scoring test_day_scoring`) |

- Scoring results are kept in `<results folder>/scoring/`. Night scoring produces the matching table (`matches-night-N.json`) and the comparison table (`night-N.json`); day scoring produces the list of daytime AI answers (`day-N-answers.jsonl`) and scores (`day-N.json`).

**Saved every night** (`<results folder>/night-N/`)

| File | Content |
|---|---|
| `moments.json` | that day's list of things done |
| `reflector_fsm.json` | the reflection-side FSM (including rejected candidates) |
| `marks/dayT.json` | times newly found that night (in day T's records) |
| `check_results.json` | n, k, rate, rate at other times, p-value and pass/fail per candidate |
| `predictor_fsm.json` | the FSM given to the prediction model (passing candidates only) |
| `done.json` | a marker that the night finished, with a summary. Nights with this are not rerun |
| `work/` | raw inputs sent to the AI and answers received |

## 9. Order

### 9.1 Building (done by Claude) — done

Only unit tests were used to check. Only whether calculations are right was checked, with small examples whose answers were known by hand. The 7 days of synthetic records were neither made nor run at that point.

| Order | What | Check (unit tests) | Status |
|---|---|---|---|
| 1 | answer table and synthetic record generator | with a small example of a few minutes and a 7-day schedule in memory, whether planted events go in as the answer table says and the line spacing is 2 seconds | done |
| 2 | calculation code and making the FSM for the prediction model | short examples with answers known by hand. E.g. 2 of 2 passes with p-value 0.0001, 1 of 1 fails at 0.01, unseen occurrences are not counted, only the last of candidates repeated before the action counts, only passing candidates are bundled with "or" | done |
| 3 | text-version path (8.1, 8.2) | all existing tests pass, new tests pass | done |
| 4 | the 4 instructions | changes from the paper's original written with line numbers. Whether the check window is inserted automatically from the calculation code value | done |
| 5 | day-by-day running and running with the answer table | with a short 2-day example: saving, resuming, searching past dates only for new candidates, linking chunk boundaries, matching expectations when run with the answer table | done |

- Item 1 (synthetic record generator) was remade for 5 weekdays on 2026-11-15 (4.2). The remade generator has 36 tests: line format, finding inconsistent lines, real-world numbers (phone, utensils, drinks, meal times), the position of each planted case, and whether per-night passes counted by the calculation code match section 7.

### 9.2 Experiments (together with the author)

| Order | What | Check | Cost |
|---|---|---|---|
| ① | running with the answer table, 5 weekdays | put answer table values in the AI slots (making the list of things done, reflection, finding when it happened) and run only the code. Check that per-night pass/fail for the 13 cases matches the table in section 7. Differences are the code's fault. **Done (2026-11-15, redone with 5 weekdays): 12 candidates × 5 nights = all 60 cells match.** With the earlier 7-day records, all 84 cells matched too | none |
| ② | one day at a time for 5 days with the real AI: night 1 → check → night 2 → … → night 5 | the items below every night. Since ① checked the code, differences from the table in ② are the AI's fault. **Scoring starts after it is built in 9.3** | about $0.28 a day + scoring (9.3) |
| ③ | rerunning all 5 days from the start (only when needed) | a table compared with the answer table when prompts or criteria change | about $1.4 per run |

**What to check every night (②)**
- List of things done: whether start and end times match the actual events in the answer table, whether short movements were missed (not scored automatically; looked at by eye if something goes wrong elsewhere)
- Reflection: whether states and candidates make sense, whether there are 3 or fewer candidates, whether part of an action was proposed as a candidate
- Finding when it happened: whether the times found match the answer table
- Calculation: whether pass and fail match that night's expectation in the section 7 table
- What reflection changed: whether disappeared, new and weak candidates were changed by the rules, changed state names and descriptions, disappeared rules
- Next day (day scoring): whether the robot helps correctly on the next day's records with that night's FSM

### 9.3 Building scoring for experiment ② (decided 2026-11-15)

In experiment ①, the answer table filled the AI slots, so names matched to the letter. In experiment ②, the AI writes candidates in its own words and names states itself, so they cannot be compared directly with the answer table. So scoring is built separately. The chosen approach is "night scoring + day scoring (asking only when something starts or ends)".

**Night scoring: were the rules made correctly at night**
- Matching: an LLM (Qwen3.5-27B, same as the other AI stages) pairs each candidate sentence the AI wrote with one event in the answer table. If no event matches, "none". E.g. "Person finishes the water" → finish_drinking (finishes the water)
- Candidate wording does not change, so only newly appearing candidates are matched. Matching results are saved to files and checked by a person together every night, because the scoring LLM can also be wrong, and being the same model that wrote the candidates it can make the same mistakes.
- States are not matched by the LLM. Code matches them by which state the answer table had at the times the candidates were found. If spanning several states, it is marked "mixed states".
- Comparison table: a "matches expectation / differs" table in the same shape as experiment ①. Also marks whether found times match the answer table, whether "part of the action" was proposed as a candidate, and whether a planted candidate never appeared.
- Table of what reflection changed: compared with the previous night, disappeared candidates, new candidates, whether weak candidates were changed by the rule (3 or more times, below 80%), changed state names and descriptions, disappeared rules. Done by code alone without calling the AI.
- The list of things done is not scored automatically.

**Day scoring: does the robot help correctly the next day with those rules (the paper's method)**
- Score night N's FSM with day N+1's records. Days 2–5, 4 days. Night 5's FSM cannot be day-scored because there is no day 6 record.
- When to ask: when something starts or ends in the answer table. About 580 times a day (the list of things done made from the answer table has 524–622 entries a day). The paper asked every second. So unnecessary help in the middle of a continuing activity is not caught.
- What goes into the prediction model: 5 record lines (from now back to 8 seconds ago), the FSM for the prediction model, the robot task list, the current time. The answers are not included. The instruction is the paper's (`ai/prompts/paper/predictor_fsm.txt`) adapted to read record lines instead of photos.
- Answers: code makes "what the robot should do at each question" from the answer table. The rule is binary (section 11, decided 2026-11-15).
- Scores: the same scores as the paper (per-task precision, recall and their combined score) plus, per habit, "helped correctly / missed / helped unnecessarily". The paper's scores reuse the existing 4-day experiment scoring code (`ai/reflect_fsm/routine_scoring.py`), counting per question rather than per second.
- Built so only the question interval needs changing to extend later to asking every 10 seconds.

**Cost (estimate)**: night scoring is under 1 cent per night. Day scoring is about $0.0005 per call (assuming about 1,900 input tokens and 80 output tokens) × about 580 a day × 4 days = about $1.2. Separate from experiment ②'s night-stage cost (about $1.4). The AI is not called while building.

**Build order**

| Order | What to build | How to check | Status |
|---|---|---|---|
| 1 | revise the plan (this section) | open and show it | done |
| 2 | revise the reflection instruction: correct "count again from 0" to the facts, and add "keep existing state names verbatim". Also mark in the explanation document's table | show the changed sentences. Existing tests pass | done |
| 3 | night scoring ① matching: LLM instruction (`ai/prompts/text/matching.txt`), calling code, asking only about new candidates each night and saving to `scoring/matches-night-N.json` | unit tests (fake LLM answers) | done |
| 4 | night scoring ② comparison table, table of what reflection changed | run on experiment ① results (5 weekdays): all 60 cells match. Whether hand-made "changed examples" are all caught | done |
| 5 | day scoring ① making answers (decide the answer rule first) | short examples with answers known by hand | done |
| 6 | day scoring ② text version of the prediction model instruction | whether all changes from the paper's original are in the explanation document's table | done |
| 7 | day scoring ③ running (asking, saving, resuming if cut off) and scoring | run with a fake prediction model that answers with the answers as is: 100% | done (100% for days 2–5) |

**Not doing this time**
- Forcing candidate and state names to be kept by code: first see how often it actually happens in experiment ②. If it happens, that night may need rerunning (about $0.28 per night).
- The path for human feedback, recognising reactions after the robot helps: added after the current work is all built (decided 2026-11-15).

### 9.4 Real-video splice experiment (decided 2026-11-15)

**Purpose:** check with one scene the front part that synthetic records cannot check. The front part is the flow "real video → sentences written by the prediction model → list of things done → reflection → rules". So far the record sentences were made by generation code, but in reality the prediction model writes them looking at video. Whether signals and actions survive in those sentences is the biggest unconfirmed point.

**Filming (requested from a teammate, sent 2026-11-15):** film one desk scene 4 times, 4–5 minutes each.
- Setup: on the desk a laptop, phone, notebook and a cup of water (half full). Decide a spot for the empty cup (a tray or basket) and keep it in frame. The camera is fixed so the person, desk and cup spot are in one frame, and the person is alone.
- Signal: drink the water to the end and put the empty cup down on the desk. Action: within 1–3 minutes after the signal, put the empty cup in the set spot.
- Fake signals: looking at the phone (1 and 3), stretching while seated (2 and 3), writing in the notebook, typing on the laptop. All are movements that also appear often in the synthetic study time, so they should normally fail the 80% check.

| Video | Order (min:sec) | Signal → action |
|---|---|---|
| 1 | 0:00 typing (a sip of water) → 1:00 phone → 1:30 signal → typing → 2:30 action | 1 minute |
| 2 | 0:00 notebook (a sip of water) → 1:00 signal → 1:10 stretch → typing → 3:00 action | 2 minutes |
| 3 | 0:00 typing (a sip of water) → 0:50 stretch → 1:20 signal → 1:40 phone → notebook → 2:50 action | 1 minute 30 seconds |
| 4 | 0:00 typing (a sip of water) → 1:00 signal → typing, notebook → 4:00 action | 3 minutes |

- After filming, receive the actual times of the signal and action for each video. They are for scoring and not given to the model.

**Splicing**
- The prediction model turns each video into one sentence every 2 seconds, using the paper-side prediction model and the code that extracts photos from video.
- Those sentences go into the study time (around 10:00) of synthetic days 1–4, the spot where "finishes the water but leaves the cup" originally was. The rest of the time stays synthetic.
- Stages (states) are not set in advance. At night the AI sets them from the day's flow, and the real scene is expected to fall within the study stage thanks to the synthetic records around it. Scoring uses the answer table's time window ([study]).
- Run the night stage with the real AI one day at a time up to night 4.

**What to look at**
- Whether "finishes the water → puts the cup in the set spot" passes from night 2 and stays through night 4
- If fake signals (phone, stretch) were proposed as candidates, whether they fail the 80% check
- Whether "finished drinking" and "put the cup away" appear in the sentences the prediction model wrote. If not, the later stages cannot be looked at.

**What changes and what to build**
- In this experiment, the real video stands in for the "same event, different state" case in [study].
- The robot task list has no "put the cup in the set spot". It is added only to this experiment's list. The shared list (`ai/scenarios/routine/tasks.json`) is used by other experiments, so it is not changed.
- To build: turning video into sentences, a tool to splice into synthetic records, fixing the answer table with filmed times.

**Cost and cautions**
- Photos make it more expensive than sending text only. When the video arrives, check unit prices and balance by length and calculate. The night stage is 4 days × about $0.28 a day.
- Video showing a teammate's face goes to an external AI company (Alibaba via OpenRouter). Get the teammate's consent.
- It is a narrow test looking at one scene. It is not evidence that a whole day with real video would also work well.

## 10. Completion conditions

**Build complete (9.1)** — confirmed 2026-11-15
1. Existing test code still passes: 215 of 218 in `ai/tests` pass. The 3 errors (`test_prompt_sources.py`) are existing errors because the paper PDF (`ai/papers/2610.21211v1.pdf`) is not in this folder.
2. All new unit tests pass: 47 new tests in `ai/tests`, 32 in the experiment folder.

**Scoring build complete (9.3)**
1. Existing tests still pass (excluding the 3 existing errors from the missing paper PDF).
2. All new unit tests pass.
3. Running night scoring on experiment ① results (5 weekdays) gives "match" in all 60 cells.
4. Running day scoring with a fake prediction model (answering with the answers as is) gives 100%.

- Confirmed up to steps 1–3 (2026-11-15): 220 of 223 in `ai/tests` pass (the 3 errors are the existing errors above), all 44 in the experiment folder pass.

**What to look at in the experiments (9.2, together with the author)**
1. In ①, whether per-night pass/fail for the 13 cases all match the section 7 table — rechecked with 5 weekdays on 2026-11-15: 12 candidates (11 cases) × 5 nights = all 60 cells match. The other 2 (same event different state, part of the action) are done by the AI, so ① cannot check them; they are looked at in ②.
2. In ②, a table comparing four things (list of things done, reflection, finding when it happened, calculation) with the answer table every night. Parts the AI got wrong are written in the table as they are, not hidden.

## 11. Remaining decisions

**Set this way when building, but needing confirmation**
- The record language is English, because actual reflect FSM records (prediction model output) are in English. Writing in Korean would increase cost.
- Whether a candidate occurred within its rule's state is judged by the finding-when AI.
- The rate at other times is counted over the whole day (slots where the person was not visible are removed). Whether to count only within the state is not decided.
- The record chunk size is 1,800 lines (1 hour).
- If the same candidate appears again within 10 seconds, it counts once.
- The threshold for a short activity is 4 seconds (one or two lines).
- The reflection input says "the robot did nothing today". This is for the synthetic test; once the robot actually starts helping, it must be changed to include what the robot did in the input.
- The overall order of the synthetic records is the same every day and only times differ by a few minutes. Weekends were not included (decided 2026-11-15: 5 weekdays only). The figure of fetching a drink 7–9 times a day is an estimate, not from a study.
- The answer rule for day scoring is binary (decided 2026-11-15). "Should help" runs from when a real habit's signal appears until the person moves to do it themselves, and only when the person actually did it within 5 minutes that day. If the person becomes invisible right after the signal (going out), only the signal moment is "should help". Everything else is "should not help", so if the robot helps with a habit not planted in the answer table, it counts as "helped unnecessarily".

**Not decided yet**
- 5 minutes: a provisional value. Comparing 2, 3 and 5 minutes on synthetic records just gives answers according to the time windows we planted, so it is not grounds. Measure how many minutes "signal → action the person did directly" usually takes in real records, then decide.
- The idea of a different window per habit: habits take different times, e.g. 3 minutes for tidying a cup and 30 minutes for laundry. But if the AI were to widen the window while looking at check results, it would drift toward widening until rules pass, and the p-value would lose its meaning. If done, it is safer to have code set it from measured actual times.
- Whether to force candidate and state names to be kept by code: decided after seeing how much they actually change in experiment ②.
- Grounds for 80%, 0.001 and the 1% floor
- Criteria for deleting wrong rules by looking at people's reactions after the robot helped first, and the path for putting in human feedback (after the current work is all built)
- How to prevent "concentration in one day". The current criteria cannot.
- Demo scenario wording: "the first week / after a week" does not fit the day-by-day approach. The robot helping first can start from day 3.
- Checking a whole day with real video (one scene in 9.4)
