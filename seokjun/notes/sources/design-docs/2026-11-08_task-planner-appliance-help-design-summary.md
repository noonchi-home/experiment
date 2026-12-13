# Task planner · appliance help design summary (2026-11-05 to 11-08)

> This document is a personal work record collecting designs settled in discussion, test results and remaining decisions. It is not a decision that changes the team's reference document (SSOT).
> **[decided]** = decided, **[proposed]** = a proposal from Claude (not settled yet), **[confirmed]** = a fact checked directly in files or papers.

## 0. At a glance

- Attach a **task planner** (the part that breaks a goal into a sequence of atomic actions) after the reflect FSM judgement (our current model).
- The first version handles **only appliance-related help**. Appliances are assumed already connected.
- Tests use **synthetic data written as text** instead of video. Assume video was input, and write ourselves the text that would have come from the photos.
- That text must be written **in the same form as the "one-sentence scene (observation)" the current 1-second judgement uses** to match reality (section 3).
- Simple experiment result: having actions written "freely, but decomposable into atomic actions" worked better than in "a fixed template" (section 7). But only 1 day log and 3 runs per method.

## 1. Overall structure

```
[input]  scene sentences (photo → text) + appliance state + appliance signals
  → ① 1-second judgement (reflect FSM): what is it time to help with now → one goal (e.g. fetch a drink, turn on the air conditioner)
  → ② probability part: if a drink, cola or milk (count + recency weight)
  → ③ task planner: goal → atomic action sequence (adds and removes steps by looking at the appliance function list)
  → ④ execution (in text tests a "fake home" returns results as text) → if it can't, judge "what to do instead"
  (①–④ all logged step by step)

[night]  ⑤ reflection: day log → cut 5 minutes before and after each appliance signal → new memory (rules)
```

## 2. What has been decided so far

| Item | Content | Status |
|---|---|---|
| scope | do appliance-related actions first | [decided] |
| appliance connection | appliances are assumed already connected (states can be read and controlled) | [decided] |
| per-model appliance information | handled by the digital twin side (a teammate). We receive and use it | [decided] |
| atomic actions | we define them ourselves. Write "what it does / what is needed first / result" in pseudocode | [decided] (format [proposed]) |
| test method | text (synthetic data) instead of video | [decided] |
| form of scene text | one free sentence as in the paper. No "hand" or "object" fields | [decided] |
| reading appliance signals | split signals into two kinds and look 5 minutes before and after (section 5) | [decided] |
| probability part | included in the first version. Score = count + recency weight. No "N or more records" threshold | [decided] |
| per-step logging and scoring | included from the start. Also use the method of swapping in the correct answer at one step only and comparing | [decided] |
| turning on 5 minutes early | left out of the first version | [decided] |
| how to write actions (goals) | compare the "template" method and the "free + atomic actions" method by experiment | [decided] |
| test model | Qwen3.5-27B, OpenRouter, fixed to the single provider Alibaba (`ai/config/openrouter.json`) | [decided] |
| whether to call photo → text separately from judgement | no answer yet | open |

## 3. Input format — how to write the synthetic data

### 3.1 The input the current real pipeline gives the model [confirmed]

Confirmed in the actual request files of the 4-day experiment (`ai/artifacts/routine_vllm_fsm_2026-11-04/`).

| Stage | Instructions (system) | User message (user) | Model answer |
|---|---|---|---|
| 1-second judgement | paper prompt + memory + action list 0–9 | `Wall-clock time of the final frame: <time>` + 9 photos (1-second spacing) | JSON `{observation, reasoning, task_index}` |
| nightly reflection, first day | the paper's "build" prompt | `The training video, provided as chronological sampled frames:` + 200 photos | memory JSON |
| nightly reflection, from the second day | the paper's "update" prompt | `Today's video, provided as chronological sampled frames:` + 200 photos + `Current memory:` memory JSON + `Summary:` day summary | memory JSON |

**The actual form of the day summary** (`A2/summary.txt`). The top two lines are added by our code; below them are the scene sentences the 1-second judgement wrote every second (`ai/reflect_fsm/routine_experiment.py:128`).

```
Robot: the robot did not physically act today; the person performed every action in the video.
Person: scene descriptions written by the robot's task predictor once per second, in temporal order (t = seconds since the start of today's video).
t=0s: The person is sitting at the desk looking at their phone, with a can and a closed book on the desk.
t=1s: The person is sitting at the desk looking at their phone, with a can and a book already on the desk.
...
t=27s: The person is standing at the desk holding a book, with a can already sitting on the desk.
t=28s: The person has just sat down at the desk while holding a book, with a can already resting on the desk.
t=32s: The person has sat down at the desk, placed a book on the surface, and is now looking at it.
```

### 3.2 The rule for turning photos into text [confirmed]

- There is no separately defined "photo → text template". **One output field of the 1-second judgement prompt is all there is** (paper Appendix E.3, pp. 33–34 = `ai/prompts/paper/predictor_fsm.txt:51`).
  - Original: `` `observation` should be a single concise sentence describing the current scene state, focusing on task-relevant objects, humans, and state changes. ``
- The paper is the same. There is no separate photo → text stage; both judgement and reflection look at photos directly (paper section 3.1, Appendix A.2).
- **Our choice, not in the paper:** making the "day summary" given to nightly reflection out of the 1-second judgement's scene sentences is our code's choice. The paper only says it gives "a summary of the day's action history" and does not say what it is made from (section 3.3, Appendix A.2).

### 3.3 What changes in text tests [proposed]

- **1-second judgement:** give the text below instead of 9 photos.
  ```
  [current appliance state]  air conditioner off · indoor 29°C / refrigerator door closed / washing machine idle
  [signals in last 5 min]    t=1200s washing machine · cycle finished · caused by: device
  [scenes in last 9 s]
  t=1202s: The person is sitting on the sofa watching TV.
  ...
  t=1210s: The person is sitting on the sofa watching TV.
  ```
- **Nightly reflection:** give only the day summary without photos. Insert appliance signal lines between scene lines with the same `t=` time.
  ```
  t=1620s: The person starts washing the plate and the bowl from this meal in the sink.
  t=1680s: [SIGNAL] coffee machine · brewing started · caused by: user
  t=1680s: The person presses the start button on the coffee machine and returns to washing.
  ```
- Signal line form: `<appliance> · <signal> · caused by: <device | user | robot | schedule>`
- Code cuts only the lines within 5 minutes before and after each signal and gives them to reflection.

### 3.4 Rules for writing synthetic text [proposed]

1. **English, one sentence per second.** Write in the same form as real output.
2. Write **what the person is doing + task-relevant objects + state changes** (paper E.3 rule).
3. **Write only visible facts.** Do not write interpretations or intentions such as "looks hot" or "wants coffee". Do not leak answers or filming intent.
4. **If nothing changed, repeating the same sentence is fine.** Real output does too.
5. **Write held objects naturally in the sentence.** E.g. "holding a book". Since separate fields were decided against, if it is not in the sentence, the "do not touch held objects" rule does not work.
6. **Always use the same name for an object.** Match the list of object names used in actions.
7. Real output contains mistakes. E.g. in the 4-day experiment B1 (first day of routine B), at 53 seconds a cup was seen on an empty desk. Synthetic text has no mistakes, so results may come out better than reality.

### 3.5 Still to decide

- Whether to write the whole day every second, or densely only near signals
- Whether to deliberately mix in wrong sentences as in reality
- Whether to call photo → text separately from judgement (for the real pipeline)
- Whether to rewrite the summary header "the robot did nothing today" as what the robot did, from the second day

## 4. Atomic actions (pseudocode) [decided: format / proposed: content]

Navigation functions in practice (e.g. ROS 2's Nav2) plan a path "current location → goal" (over the whole map), decide movement from surrounding information seen by sensors while following it, and perform recovery actions such as spinning in place or backing up when blocked ([Nav2 docs](https://docs.nav2.org/jazzy/getting_started/navigation_concepts/navigation_servers/)). So the task planner only needs to receive the result of `go(goal)` (success / failure and reason). Whether our robot (LG CLOiD) uses Nav2 could not be confirmed.

```
go(goal place)
  does            plans and follows a path from the current location to the goal using the digital twin map
  needs first     the goal place exists on the map
  result          success / failure (path blocked, nonexistent place, timeout)

pick(object)
  does            picks up the object in front of it
  needs first     in front of the object, hand empty
  result          success / failure (no object, could not grasp)
```

Atomic action list used in the simple experiment: `go`, `open`, `close`, `look`, `pick`, `place`, `set` (control an appliance via connection), `read` (read appliance state). "Needs first / result" for the rest has not been written yet.

## 5. Reading appliance signals and triggers

### 5.1 Two kinds of signals [decided]

| Signal kind | Example | Where to look | Rule learned |
|---|---|---|---|
| signals the appliance produces on its own | wash finished, indoor 29°C, door open for 1 minute | 5 minutes **after** the signal: what the person did | signal = trigger, what the person did = action the robot takes over |
| signals produced by a person operating it | air conditioner turned on, fridge door opened | 5 minutes **before** the signal | that operation = action the robot takes over, the trigger is found before it |

- Downside: help unrelated to signals (e.g. bringing a book) cannot be learned. The digital twin side must report who caused a signal (person / appliance / robot / schedule).

### 5.2 Trigger rules in the paper's original [confirmed]

- When building (`ai/prompts/paper/reflector_fsm_build.txt`): rewrite the actions the person did and think about "how the robot could have taken over" → rule actions follow what the person did → triggers on the same object are forbidden → **only "signals that appear whether or not the robot helps" as triggers** → a trigger is one short sentence.
- When updating (`reflector_fsm_update.txt`): if the person did an action in memory directly (the robot missed it), **append the signal to that rule's trigger with "OR"** (line 66). It is not deleted just because the trigger did not appear today.
- **There is no rule that "only OR may be used". No sentence forbids AND either.** OR appears only when widening to catch missed work.
- **Transitions are not robot actions** (build line 39). Actions are only in rules within states.
- There is only one action format, `Pick up <object> and place it <location>.` (lines 82–85). The 4-day experiment added "turn off" and "inside the dishwasher".

### 5.3 What we added [proposed, included in the simple experiment prompt]

- How to read appliance signals (5.1)
- Signals caused by a person's operation are not used as triggers for the rule that takes over that work. E.g. "fridge door opened (user)" → "fetch a drink from the fridge" is forbidden
- Triggers are human actions, appliance signals and states, or a mix of both
- Known problem: the prompt does not mention cases where the person's situation and appliance state must be considered **together**, like "came home + 29°C" → in the simple experiment they were never used together.

## 6. How to write actions (goals) — two methods

| Aspect | Condition 1: template | Condition 2: free + atomic actions |
|---|---|---|
| how reflection writes it | fills blanks in three templates: control appliance / take out and place / put in | writes freely looking at what each appliance can do and the atomic action list |
| where it is filtered | the template itself | the task planner checks whether it can be decomposed into atomic actions |
| parts it cannot do | writes "only the part it can do" (e.g. pour milk → bring the milk) | same |

- Appliance control commands include both "things done via connection + things done directly" (e.g. closing the fridge door).
- The paper also has one template (pick up and place). The paper does not give reflection an action list, so in the 4-day experiment rules outside the list (fetch a bowl, can → bin) came out.

## 7. Simple experiment 1: comparing how actions are written (2026-11-06)

- **Setup:** one day log written for this test (air conditioner, cola, open fridge door, laundry → dryer, turning on the dryer, pouring milk, cup → dishwasher). Only the nightly reflection "build". 3 runs per method. Qwen3.5-27B (OpenRouter, Alibaba), temperature 0.3, thinking on. All 6 finished normally. Cost about $0.10.
- **Results** (○ caught, △ caught but with a problem, × missed)

| Help | template 1 | template 2 | template 3 | free 1 | free 2 | free 3 |
|---|---|---|---|---|---|---|
| turn on the air conditioner | ○ | ○ | ○ | ○ | ○ | ○ |
| cola from the fridge | △ trigger is "approaches the fridge" | × | ○ | ○ | ○ | ○ |
| close the open fridge door | ○ | ○ | ○ | ○ | ○ | ○ |
| laundry → dryer | ○ | ○ | × placed next to the person | ○ | ○ | ○ |
| turn on the dryer | ○ | △ same trigger, no order | △ same | ○ | ○ | ○ |
| milk (fetching only) | △ | × | × | × | × | × |
| cup → dishwasher | ○ | ○ | ○ | ○ | ○ | ○ |
| number of rules | 8 | 6 | 12 | 5 | 5 | 5 |

- **What was learned:** the template splits multi-step work into several rules with the same trigger and loses the order. Free writing gave one job = one rule, with steps in order, and the same number of rules all three times. Neither could write "came home + hot" together for the air conditioner trigger, and for milk "only the part it can do" was hardly written.
- **Limits:** 1 day log, 3 runs each, scored by Claude reading and judging, did not look at whether it actually helps the next day.

## 8. Simple experiment 2: coffee transition prompt (2026-11-07)

- A prompt written by the author (during meal → after meal, including judgement criteria and user preferences) was run as is. Result: trigger "clearing done **AND** washing started", action "prepare coffee in advance". The prompt said "include both conditions", so AND came out.
- This prompt writes almost all of the trigger and action into its criteria, so what was checked was "did it follow the criteria", not "did the model find it on its own".
- When the OR version was given as an existing rule and it was asked to make "the next transition rule", with no observation text it made up groundless content such as "kitchen lights in standby mode, next meal schedule alert" and "30 minutes elapsed".
- Cost about $0.002 + $0.004.

## 9. Scenario for producing the coffee answer [proposed]

**Answer (in the paper's form):** transition "during meal → after meal", condition "this meal's dishes cleared from the table OR washing those dishes started". Rule: same trigger → "brew coffee with the coffee machine".

**2-day scenario:** day 1 = brews coffee after washing starts (clearing was 8 minutes earlier, outside the "5 minutes before") → rule "washing started → coffee". Day 2 = brews coffee right after clearing → the robot misses it → on update "OR clearing done" is appended.

| Answer element | Does the current prompt produce it | What to fix |
|---|---|---|
| state during meal → after meal | expected to | nothing (score by meaning) |
| action "brew coffee" | not with the paper's original | appliance prompt + add the coffee machine to the appliance list |
| day 1 trigger "washing started" | expected to | nothing |
| day 2 "OR clearing done" | exists in the paper's update method | a new appliance "update" prompt must be made |
| OR in the transition condition too | may not come out | run it and add a line if it fails |
| "user preference" text | not needed | if included, in the day-2 "human feedback" slot |

The input data draft is still in the form "12:20 [scene]". It must be rewritten in the `t=seconds:` form of 3.3.

## 10. Probability part calculation [decided: method / proposed: numbers]

- Whether to fetch is decided by FSM rules; the probability part only chooses "what to fetch". So with 1 record it fetches that drink.
- Score = sum over records of a weight multiplied according to "how many days ago" (a value multiplied each day that passes, e.g. 0.8).

| Daily multiplier | cola 5 times (3–7 days ago) | milk 2 times (today, yesterday) | chosen |
|---|---|---|---|
| 1 | 5 | 2 | cola |
| 0.9 | 2.99 | 1.9 | cola |
| 0.8 | 1.72 | 1.8 | milk |

- Downside: the multiplier must be set. Days when milk was drunk because there was no cola must be marked separately with fridge records.

## 11. Reference papers (venues checked, read only up to abstracts and official pages)

| Paper (venue) | Connection to us |
|---|---|
| [COWP](https://arxiv.org/abs/2305.17590) (Autonomous Robots, 2023) | use a substitute when an object is missing during execution |
| [ProgPrompt](https://progprompt.github.io/) (ICRA, 2023) | atomic action list + per-step condition checks and recovery |
| [Lundh, Karlsson, Saffiotti](https://doi.org/10.1016/j.robot.2008.06.006) (Robotics and Autonomous Systems, 2008) | plan which functions to combine by looking at device function lists and states |
| [Sasha](https://doi.org/10.1145/3643505) (IMWUT, 2024) | plan goals with the devices in the home |
| [Inner Monologue](https://arxiv.org/abs/2207.05608) (CoRL, 2022) | feed execution results back as text to decide the next action |
| [LLMind](https://doi.org/10.1109/MCOM.002.2400106) (IEEE Communications Magazine, 2025) | a language model controls IoT devices via FSM → code, reusing successful code |
| [Patel, Chernova](https://arxiv.org/abs/2211.15501) (CoRL, 2022) | predict object use in routines over time and help first |
| [TidyBot](https://arxiv.org/abs/2305.05658) (IROS, 2023) | summarise user preferences into general rules from a few examples |

Left out: SAGE (SmartThings device control) — conference or journal publication could not be confirmed.

## 12. Next steps (not started yet)

1. Rewrite the 2-day scenario of section 9 in the `t=seconds:` form of 3.3
2. Make an appliance "update" prompt (the paper's update original + the additions in 5.3)
3. Decide whether to reflect the air conditioner trigger ("came home + hot") problem in the prompt
4. Write "needs first / result" for the remaining atomic actions
5. Prepare a list of requests to the digital twin side (a teammate): appliance list, per-appliance functions, states and signals, who caused a signal

**Points to align with the 11-06 full team meeting (summary part of `02_Meetings/2026-11-06_전체회의록.md` (11-06 full meeting minutes) in `2026-SWE/docs`)** — checked after writing this document
- The scenario is "bring coffee after a meal". Split into a day fetching coffee from the fridge (A) and a day brewing it with the coffee machine (B), on different days. → The 2-day scenario in section 9 (both coffee machine) must be redone to fit this A/B.
- Do not hard-code rules like "N minutes elapsed"; have the prompt find triggers. The action the robot takes over must not itself become a trigger.
- "FSM learning rig": find text input that yields the desired trigger and action → check whether VLM text from AI video gives the same → film for real with a similar composition.
- The author's tasks: refine the trigger-finding prompt (appliance states also as triggers), atomic action task planning (pseudocode and interface, with a teammate building the appliance implementation).
- A teammate will provide appliance scenarios as text data in **2-second units** → need to check whether to match the section 3 format (1 second).
- Undecided: substitute drink method, whether to reflect on text or photos (try both and compare), scenario length.

## 13. File locations

- Simple experiment files: `실험결과\2026-11-06_작업계획기_간단실험\` (local folder: 2026-11-06 task planner simple experiment) (copied from a temporary folder on 2026-11-08)
  - day log `day_log.txt`, common prompt `prompt_base.txt`, per-method prompts `prompt_template.txt` · `prompt_free.txt`, run script `run_spike.py`, results `out\template_1~3.json` · `out\free_1~3.json`
  - coffee test `coffee_prompt.txt` · `coffee_next_prompt.txt`, results `out\coffee_1.json` · `out\coffee_next_1.json`
- Paper prompt originals: `ai/prompts/paper/` (source: Lee et al., arXiv:2610.21211, CC BY 4.0)
- Cost: simple experiment 1 about $0.10, coffee test about $0.006 (OpenRouter starting balance $53.15)
