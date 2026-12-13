# Making the robot's help rules by observing appliance use

9 November 2026 · the author's personal design draft · first version

**During the day, record what the person actually did. At night, pick out the parts the robot could take over and decide under what conditions to do them first next time.** The model turns observations into time-stamped facts. Code compares those facts with appliance logs to adopt or hold rules. Held candidates are rechecked when the next day's records come in.

| Order for reading a rule | Meaning | Example |
|---|---|---|
| task state and transition | what stage is it now, and what completed work leads to the next stage? | watching TV → beer placed next to the user → beer provided |
| trigger | when does the robot consider taking on this work? | the moment the TV turned on |
| guard | what additional condition must hold at that moment? | Friday |
| check just before execution | can it actually be done now, and is help still needed? | check there is beer and the user has not already started fetching it |

## 1. People and the robot use the same task flow

**There is one finite state machine (FSM) representing the task flow.** States show how far the task has progressed, and transitions are events moving from one state to the next. Robot rules are attached to **transitions the robot can take over**. Each transition records the action to take over, the trigger and the needed guards. The state list is not fixed in advance. The span between one observed transition and the next is defined as one state. For example, if an emptied plate is confirmed as evidence the meal ended, the span from then until the plate is cleared is the "after meal" state.

~~~text
[washing] ── device signals wash finished ──→ [wash done]
[wash done] ── take out laundry (person or robot) ──→ [taken out]
[taken out] ── put into dryer (person or robot) ──→ [waiting to dry]
~~~

The wash finishing is received as a starting transition signalled by the device. If the person takes the laundry out first, the flow is already in "taken out", so the robot's take-out task disappears. The next transition can use **the fact that the previous transition was completed, whoever did it**. A transition taken over by the robot completes when the actual operation succeeds. Moving, grasping and failure handling are dealt with in the sub-operations that perform that transition.

## 2. Choosing which actions to learn

1. **For device signals look after, for human operation signals look before and after.** Check what the person did after the wash finished, and what the situation was before opening the fridge and what they took out after. Operations caused by the robot or a schedule are recorded with the originator distinguished.
2. **Set the interval for collecting records separately from the deadline for accepting results.** 5 minutes around an appliance signal is an example of reading a short scene. So that laundry taken out 30 minutes after the wash finished can also be found, a longer per-device collection interval, or until the next human operation of the same device, can be set. The result deadline is a per-action setting. For example, if "this action counts as a result only if started within 30 minutes of the trigger" is set, actions after that are not counted as successes of that opportunity. **The concrete values of per-device collection range and per-action deadline are settings to decide before implementation.**
3. **Pick out the parts of what the person actually did that the robot can perform.** First bundle actions by observed purpose and outcome, and check whether they can be expressed with the robot's operation list and the objects and places registered in the home. Do not assume dryer use just from the wash finishing. The action becomes a candidate after the person is observed putting it into the dryer.
4. **Distinguish relations directly linked by device operation from the user's habits.** Required relations confirmed by the device rule table can be adopted after one observation. For example, "taking out finished laundry" is preceded by that cycle's wash completion. Relations where a choice is possible, like which drying method to pick, are judged by the habit criteria in section 4. Actions seen for the first time are also kept as candidates.

### Counting the same action under the same name

Actions are recorded as **operation / target / from → to**. The operation is chosen from the robot's defined list such as fetch, move, open, close and turn off, and the target and places from that home's lists. For example, if "moved the laundry to the dryer" and "took the laundry out of the washer and put it in the dryer" mean **the same observed result**, both are counted as `move / laundry / washer → dryer`. If the laundry was simply taken out, it is not labelled as moved to the dryer.

**Implementation proposal:** show the four fields with readable names on screen, and compare internally by the unique IDs of registered operations, objects and places. Cases that need no from/to fields, like "close the door", are marked "not applicable", and cases that need them but were not observed are marked "unknown". Even if one move is carried out with several operations, the same action success is not counted twice.

The end of an activity is also confirmed by observation. Plates are not cleared just because the person stopped eating and answered the phone. When there is directly visible evidence of ending, it can additionally check **whether the activity resumes within 30 seconds to 1 minute**. The end is not judged just from time having passed. If the end is unclear, clearing the plate is held, and the next transition — the person leaving it in the sink, then putting it in the dishwasher — is considered.

## 3. How to make trigger candidates and one opportunity

**Trigger candidates** are collected, before the person starts the action, from events that occurred within that task state and **the event that brought it into that state**. Code reads device logs, and for events that appear only in sentences the model extracts the time and grounds. If event candidates fail, check whether action start times cluster, and test the time itself as a candidate. The calculation follows "Making time candidates and counting opportunities" below.

Parts of the action are removed by the criterion "would this event still happen if the robot did the work instead?". Even if the robot moves the laundry, the wash-finished sound still rings. On the other hand, the fridge door the person opened on the way to get a drink is part of fetching the drink. This relation is not set by a fixed difference of a few seconds.

**One scene** can contain several records, such as TV on, fridge opened and drink taken out. **One opportunity** is the unit evaluating that scene for a specific trigger–action pair. When evaluating TV on, the following fridge opening is bundled as evidence from the same scene, and the item actually taken out is confirmed from observation. If the same trigger occurs several times in the same time window on the same day, they are bundled into one opportunity. The representative time is **the time of the first signal**, and guards and the result acceptance deadline are also set from the first signal. When counting days, a day counts once even if several opportunities matched that day.

| Field stored in an opportunity | TV and beer example | Criterion code follows |
|---|---|---|
| trigger time | 23:00 TV on | fix the first signal time in the bundle of the same trigger on the same day and time window as the judgement point. |
| guard values | the companion value last confirmed at 23:00 is "alone" | for each item use **the latest value among records at or before the trigger time**. If unconfirmable, "unknown". |
| result acceptance deadline | if this action's setting is 30 minutes, 23:30 | set the deadline at the judgement point. Check whether the action followed within the set interval. |
| result | did / did not / already done / not observable / robot did it instead | only "did" and "did not" are used for the hit rate. **Already done, not observable and robot did it instead are excluded from both numerator and denominator.** "Did not" is used only when it was observable up to the deadline. |

**"Already done" applies to every trigger.** If there is an observation that the action was already completed within the same cycle as the trigger time (e.g. the same time window on the same day), it is "already done". For example, if the beer for that day was already taken out before the TV was turned on, that TV signal cannot be evaluated as a help opportunity. The number of "already done" cases is kept per rule. If it happens often, it is a clue that the start signal is late, so earlier events or times before the action are re-examined.

For example, **23:00 TV on (alone) → 23:05 friend arrives → 23:10 TV on again → 23:15 beer taken out** is one opportunity for the TV rule. The first signal, 23:00, and the "alone" at that time are used. Guards are not re-chosen from the 23:10 TV signal. The friend's arrival is a separate event before taking out the beer, so it can be tested as a "friend arrives → beer" candidate.

### Making time candidates and counting opportunities

1. **Clustering:** if **3 or more of the action start times on 4 different days fall within one 30-minute window**, make a time candidate. Actions outside the range are recorded separately as "misses" this candidate does not explain.
2. **Choosing the time:** among the days clustered in the window, use **the earliest action start time** as the trigger time. Times outside the range are excluded from this calculation. Here 3 days is the criterion for making a candidate. Adopting a habit rule in section 4 separately needs matches on 4 different days.
3. **Counting opportunities:** make one opportunity for each day that time comes round in the analysis period. With a Friday guard, only Fridays are evaluated. An action already finished at that time is "already done"; if it had not been done yet and was observed until the result acceptance deadline but never started, it is "did not".
4. **Nightly update:** gather action times again every night. Even on days excluded from the hit rate as "already done", **the actual action time observed that day** remains, so if there are days that started earlier within the usual window, the next trigger can be brought forward. That day's execution results are kept by the rule applied at the time.

| Observed record | Judgement at the time |
|---|---|
| acted at 07:05, 07:00, 07:10 and 07:02 on 4 days of the first week | the four times cluster within 10 minutes. The candidate time is **07:00**. |
| the next Monday, started at 06:55 and finished before 07:00 | that day's 07:00 opportunity is "already done". That night 06:55, within the usual window, is reflected and the next candidate time is brought forward to **06:55**. |
| on another day, finished once at 05:30 | 05:30 is outside the usual window, so in the action record it is a "miss", and for that day's 06:55 opportunity it is "already done". The same day is not added as a hit-rate failure and **06:55 is kept**. |

As a denominator example, if of 28 days of opportunities the action started within the deadline on 26 and two were "did not", it is **26/28 = 92.9%**. If the other two fall under any of "already done", "not observable" or "robot did it instead", the hit rate is **26/26 = 100%**. The counts per exclusion reason are recorded too.

### Facts the model extracts and values code fills in

The model records the start and end times of observed actions. Values hard to get from sensors, such as companions, are output in a fixed JSON with time and supporting sentence when first confirmed and each time the value changes. Code bundles opportunities from these records and looks up the values known at the first signal time.

(Keys are shown in English here; the original draft used Korean keys.)

~~~json
{
  "facts": [
    {"time": "23:00", "item": "companion", "value": "alone", "evidence": "The whole living room is visible and the user is alone."},
    {"time": "23:05", "item": "companion", "value": "friend", "evidence": "A friend enters the living room and sits next to the user."}
  ]
}
~~~

**Draft fact extraction prompt**

> Output the events and actions confirmed in the observations and the values of allowed observation items in the specified JSON. Attach a time and supporting sentence to each fact, and record a new time and value each time an item's value changes. Code handles bundling opportunities and looking up values at the trigger time. Use the provided lists of operations, targets and places for action names. Leave values that cannot be confirmed as "unknown". Do not write information learned later as facts at earlier times. Code calculates repetition, frequency, guard choice and rule adoption.

| Guards allowed in advance | Example values and source |
|---|---|
| time | day of week, time window range. **Day type is weekday / weekend / public holiday**, filled in by code from the calendar. |
| place and people | location, companions. Situations overlapping the main activity, such as being on a call or having guests, are also used as guards when observed. |
| environment | weather, indoor temperature band |
| device | device states such as course, channel, mode |
| history | the previous activity, things already done today. For example, "going out in the 08:00 hour" can be observed. Do not infer a person went to work just from the calendar. |

Code combines only the items and values allowed as guards. **Object stock is a required check just before execution.**

## 4. Adopting habit rules — different criteria with and without a guard

Every night recent records (e.g. the last 12 weeks) are used. **4 matches on different days** is the minimum match requirement to start checking. No cycle needs to be assumed in advance; if the condition includes Friday, the matching days automatically become different Fridays. If short or failing a check, it is held and recalculated the next night.

| Item code checks | Rule without guard | Rule with guard |
|---|---|---|
| different matching days | **4 or more days** when the trigger occurred first and the action followed within the deadline | **4 or more days** when the trigger and guard held first and the action followed within the deadline |
| action rate | **80% or more** | **80% or more** |
| rate added by the guard | check skipped | **rate with guard − rate without guard ≥ 20 points** |
| check filtering out chance combinations | check skipped | **one-sided binomial test p < 0.001** |

**The action rate** is "did ÷ (did + did not)" under that condition. Even with 4 "did", if all are on the same day, the day requirement is met for only 1 day. Since the user's actions as a whole are not the denominator, occasionally drinking beer on weekdays does not count against the Friday rule. There is no separate "minimum 6 opportunities" condition either.

**Check candidates without guards first.** There is one guard-free candidate per trigger–action pair. If it passes days and action rate, it is adopted immediately. Comparing the effect of adding a guard here would compare it with itself, so the 20 points and binomial test are not applied. This exception covers the scope that **guard combinations are not searched for that pair**.

**Only when adding a guard** are the two checks added. The rise is the difference by whether the guard applies, among that trigger's opportunities remaining in the current search. 20 points is, for example, the difference from 65% to 85%. The base probability of the binomial test is **the base action rate over all currently remaining opportunities**, with a floor of 0.01. It calculates in one direction "could as many successes as observed, or more, arise even at this base probability". In code, the number of successes is the number of actions within the guard, and the number of trials is the number of opportunities within that guard whose results were confirmed.

**The action rate in equal-length intervals without the trigger** is also recorded for comparison. It is not included in the first version's rejection criteria. For example, even if someone drinks water often, the rate of drinking water on "coming home" itself can be 80% or more. When there are several trigger candidates, this reference value can be looked at together.

### Calculation example — the TV turned on in the 23:00 hour every night

Assume that over 4 weeks the TV was turned on in the 23:00 hour on all of 28 different days, and beer followed only on 4 different Fridays. All other opportunities were observed and there was no robot intervention.

| Check | TV on | TV on + Friday |
|---|---:|---:|
| matching days | 4 days | 4 days |
| action rate | 4/28 ≈ 14.3% | 4/4 = 100% |
| guard effect and binomial test | check skipped. Below 80% | rise of about 85.7 points. The probability of all 4 succeeding at base probability 4/28 is (4/28)⁴ ≈ 0.000416 |
| verdict | search guards | **adopted** |

The final rule is **trigger "TV on", guard "Friday", action "bring a beer"**. All opportunities are in the same time window, so adding "23:00 hour" separates no further days.

### Choosing guard combinations and re-searching remaining opportunities

1. If the guard-free rule fails, test **all single guards** from the allowed vocabulary. Only if no single guard passes, test **combinations of two**. Two at most.
2. Among candidates passing at the same search stage, choose **the candidate with the most hit actions**. On a tie, decide in this order: fewer guards, time, place and device guards before history guards, higher action rate.
3. Remove all opportunities the chosen rule covers, recalculate the base rate on the remaining opportunities and search in the same order. It may be explained by one sports channel rule, or a Friday rule and a Tuesday rule may come out separately. If nothing passes, hold.
4. Actions the user did directly while no rule exists are also recorded. When they accumulate on 4 or more different days, a new candidate is searched. Actions done outside an existing rule's range are distinguished from cases where the person did it first because the existing rule was late.

## 5. Executing the next day and correcting at night

**Detect trigger → check guard → required checks just before execution (stock, whether the user already started, target state) → once checks are done, execute without further waiting.** This is the first version's "immediate execution". It does not copy the time the person waited. A feature that calculates the robot's travel and preparation time to bring the departure forward is handled in a later version.

- Even if several rules for the same action fire at once, it executes once. Even if the same trigger comes again in the same time window on the same day, the action is judged only at the first signal. If the person starts first, the robot cancels, and when the person finishes the transition, it moves to the next state.
- Each state has a time limit in case signals are missed (e.g. 2 hours during a meal). On expiry it returns to the default state. Time expiry is not used as evidence of the meal ending or of executing help.
- Unconfirmed rules may test only actions that are easy to undo and have small cost, safety and health effects. Health-related actions such as beer and snacks run **only after the rule is confirmed**.

| User reaction | Correction |
|---|---|
| undoes the execution | record a possible wrong intervention. If repeated, re-search guards; if it continues, stop the rule and observe again. |
| starts before the robot | cancel and record a late execution. If repeated, test other start events that appeared before the action. |
| uses the provided item | record as evidence that it helped. |
| leaves it or reaction unknown | leave success unconfirmed. Opportunities the robot did instead are excluded from the numerator and denominator for learning the person's natural actions, and only the reaction record is kept. |

## 6. Validation records and next tests

**Guard search simulation — results provided by the author.** In virtual records, adding a one-sided binomial test (p < 0.001) to guard search reduced fake rules in random-action scenarios from 20–24 of 50 seeds to 1. This criterion is a first-version criterion chosen by comparison on virtual records and does not guarantee the overall error rate of searching hundreds of combinations. Since the base rate and guards are obtained from the same data, it is used as a practical filter removing chance combinations, not as a rigorous test.

In the provided results, detection of real rules was mostly kept. The sports channel, water after exercise, hand washing (no guard) and morning coffee rules were detected. **The morning coffee condition in this simulation was run with the earlier vocabulary "workday/holiday".** There are no results yet from retesting with the calendar-based "weekday/weekend/public holiday" used in the first design. The rare Friday beer habit had low detection at 6 weeks and high at 12 weeks. **The two conditions for dryer use (rain, towels) also had low detection at 6 weeks and were mostly detected at 12 weeks.** The simulation itself was not rerun while updating the document.

| Implementation check item | Pass condition |
|---|---|
| fact extraction and point-in-time lookup | even if a second TV signal comes in the same time window, the values at the first signal time are kept. "Already done", "not observable" and "robot did it instead" are excluded from both success and failure, with counts kept for each. |
| rule adoption and repeated search | guard-free candidates pass only two checks; guarded candidates pass four. Reproduce the numbers and final guard of the Friday example. |
| person–robot task flow | if the person takes it out first, the robot's take-out task disappears, and the next transition can be continued by the person or the robot. |
| replay with fixed rules | count correct executions, wrong interventions, misses and waits, and for each opportunity where the action matched, record separately the difference between when the person actually started and when the robot started moving. |

**Two things are scored separately in replay.** If the same action follows within the per-action result acceptance deadline, it is 1 "action hit". How early it moved is computed as **the person's actual action start time − the time the robot started moving in replay**. For example, if the deadline is 30 minutes, the robot moved right away when the wash finished at 19:00, and the person started taking out the laundry at 19:28, it is **1 action hit, early intervention of 28 minutes**. If the person's start cannot be confirmed, the time difference is left unmeasured. Rules with large early intervention times are flagged as candidates for timing adjustment in a later version. The first version's execution order is kept as is.

**Fridge model experiment.** The 8 November test input two scenes separately. The first output was "close the door when the alarm sounds", the second had no action rule. In the first record the user sat on the sofa at 10 seconds and the alarm sounded at 60 seconds, but the situation in front of the fridge at 60 seconds was not specified. **The 60 seconds was an assumption put into the synthetic scene.** When an actual LG device signals the door is open, and its alarm conditions, must be checked on the model in use. [First scene input](../../../preliminary/2026-11-08_fridge-door-two-scenes/a_request.json) · [First output](../../../preliminary/2026-11-08_fridge-door-two-scenes/a_content.txt) · [Second output](../../../preliminary/2026-11-08_fridge-door-two-scenes/b_content.txt)

In the next test, one rule once made is fixed and only the observation at alarm time is changed. The expected results are: close if the front of the fridge is confirmed clear, wait if in use, and wait if use cannot be confirmed. Replay of these three scenes has not been run yet. The earlier review of per-device functions and input formats is in [Appliance help task planner design](2026-11-08_task-planner-appliance-help-design-summary.md).
