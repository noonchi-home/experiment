# Trigger adoption criteria: the 80% rate and the p-value

- Written: 2026-11-14
- Purpose: a summary for asking other AIs (ChatGPT, Gemini) whether these criteria are right
- Note: the example numbers are made up for explanation (not actual measurements). The p-values were actually calculated from those numbers.
- Number notation: 10⁻⁶ = 0.000001, 3.4×10⁻⁸ = 0.000000034

---

## 1. What is being built

A robot that helps people at home learns people's habits so it helps before the person does it.

- **The actions the robot can take are a predefined list of 10.** E.g. pick up a cup and put it in the dishwasher, turn off the room light, pick up a book and put it in its set place. Actions not on the list (e.g. watering plants) are not made into rules however often they are seen.
- **First week**: no help tailored to personal habits. Only two things instead:
  - General help judged from the currently visible state alone. E.g. if a cup is left on the table with no one there, infer whether to clear it.
  - Things the user requested.
  - Meanwhile, records of when the person did what accumulate.
- **After a week**: find "trigger (the event that starts an action) → robot action" rules in the accumulated records. Bundle the rules into an FSM (a robot memory that splits the day into stages and attaches help rules to each stage) and help first. After that, recalculate every night with the records up to that day.
- **Context conditions are not used.** Conditions such as day of week or who is present were removed in this version. A trigger is a single event; two events are not combined.
- **The one week of training records is made as synthetic data.** Event names are chosen only from a fixed list, so the same event is always recorded under the same name.

This document covers the two checks (80% rate, p-value) used in the **trigger-finding stage** after one week.

## 2. Record format (example)

```
Day 1
08:21  event: finishes drinking and puts the cup down
08:23  event: looks at phone
08:24  action start: put cup away (gets up and picks up the cup)
08:25  action end: puts the cup in the dishwasher
...
```

- **Event**: something that happens to the person, or the person's movement. It need not be something the robot can do.
- **Action**: the person directly doing something on the robot's action list.
- **Part of an action cannot be a trigger.** E.g. getting up to clear the cup is recorded as the start of the action, not an event.
  - Criterion: "Would this event still happen if the robot did this work instead?" If not, it is part of the action.
  - Reason 1: the person has already started moving, so the robot is late.
  - Reason 2: once the robot starts taking over, the person no longer makes that movement, so the trigger itself disappears.
  - Getting up for another reason (e.g. to go to the bathroom) remains a separate "gets up" event.

## 3. Procedure for finding triggers

1. Find every time in the week's records the person did a list action. E.g. 7 times the cup was put in the dishwasher.
2. Each time, collect every event within the **5 minutes** just before the action started. These are trigger candidates. Each candidate is checked separately.
3. For each candidate, count two numbers over the whole week.
   - **n**: the total number of times the candidate event occurred
   - **k**: of those, the number of times the action followed within 5 minutes
   - The 5 minutes before the action are looked at **only when picking** candidates; **when counting**, every occurrence of the candidate is looked at. So the action does not always follow a candidate.
4. Run two checks.
   - **Check A (80% rate)**: k ÷ n ≥ 0.8
   - **Check B (p-value)**: the value calculated in section 5 < 0.001
5. A candidate passing both becomes a trigger. The rule is "when the trigger is seen, the robot does that action".

Not decided:
- The earlier design bundled the same candidate into one if it repeated within 60 minutes of the first signal. Whether to use this again is not decided.
- If two candidates both pass, which to choose as the trigger is not decided.

Example (action = put cup away):

| Candidate event | n | k | Rate (check A) | p-value (check B) | Result |
|---|---|---|---|---|---|
| finishes drinking and puts the cup down | 7 | 6 | 86% pass | 6.9×10⁻¹² pass | **trigger** |
| gets up (*) | 20 | 6 | 30% fail | 3.4×10⁻⁸ pass | rejected |
| phone rings | 30 | 2 | 7% fail | 0.036 fail | rejected |

(*) Assumes that getting up to clear was also recorded as a "gets up" event. With the handling in section 2 this does not arise in synthetic data, but it is kept as an example showing the difference between the two checks.

## 4. Check A: the 80% rate

- **What it asks**: when the candidate occurs, how often does the person do the action? That is, how often the robot would be right if it acted on this trigger.
- **Calculation**: k ÷ n. Passes at 80% or more.
- **Unconfirmed cases**: opportunities where whether the action happened could not be confirmed (records cut off etc.) are not counted as failures but removed from n (earlier design). That requires recording "seen but not done" separately from "not seen".
- **What it does not look at**: how many times it was seen. 1 out of 1 is also 100%.

## 5. Check B: the p-value

### 5.1 What it asks

"Suppose this action happens at random times regardless of the candidate. Could it still follow the candidate k or more times?"

- If the result could hardly arise by chance, "the candidate and action are linked".
- The p-value is **not** "the probability the action follows the candidate (k/n)". k/n is a value where higher is better.
- The p-value is "the probability of this result if the action happened at random times". The smaller it is, the less likely chance.

### 5.2 The number needed: p0 (rate at other times)

p0 is the probability that a random 5-minute window contains the action. Code counts it from the records. This counting method is newly proposed this time and not yet settled.

1. Split the time that is not within 5 minutes after the candidate into 5-minute slots.
2. p0 is the proportion of those slots containing the action.
3. **Floor**: if p0 is below 1%, raise it to 1% (the earlier design's floor of 0.01).

Example (assuming 16 waking hours a day):
- A week is 192 slots a day × 7 days = 1,344 slots.
- Removing the 20 slots of 5 minutes after "gets up" leaves 1,324.
- 6 of the 7 cup put-aways followed getting up, so the remaining slots contain only 1.
- p0 = 1 ÷ 1,324 ≈ 0.08%, and with the floor applied, 1% is used.

### 5.3 Formula (one-sided binomial test)

```
p-value = P(X ≥ k),  X ~ Binomial(n, p0)
        = Σ (i = k … n)  C(n, i) × p0^i × (1 − p0)^(n − i)
```

It passes if below 0.001. Equal is a fail.

### 5.4 Examples

**Gets up** (n = 20, k = 6, p0 = 1%)
- By chance it would follow 20 × 1% = 0.2 times. It should be almost 0 times.
- Actually 6 times.
- p-value ≈ 3.4×10⁻⁸, about once in 30 million, so it passes.
- Meaning: getting up and putting the cup away are linked. You have to get up to put the cup away, so this is true in reality too.
- But the rate is 30%, so it fails check A. "Linked" and "done every time" are different.

**Phone rings** (n = 30, k = 2, p0 = 1%)
- By chance 0.3 times; actually 2 times.
- p-value ≈ 0.036, arising by chance about once in 28.
- So it fails.

### 5.5 Why the strict 0.001 threshold

For each action several preceding events are tested as candidates. With many tests, some pass by chance. So the threshold is strict. No separate correction method is used.

## 6. How the two checks differ

Both checks use the same n and k.

| Check | What it looks at | What it does not look at |
|---|---|---|
| 80% rate | whether it mostly happens after the candidate (consistency) | how many times it was seen, how often the action normally happens |
| p-value | whether it is unusually frequent compared with other times, whether it was seen enough times | consistency (can pass even at 30%) |

Cases passing only one:

| Case | 80% | p-value | Which filters it |
|---|---|---|---|
| gets up → put cup away, 6 of 20 (p0 1%) | 30% fail | 3.4×10⁻⁸ pass | 80% only |
| an action seen for the first time, 1 of 1 (p0 1%) | 100% pass | 0.01 fail | p-value only |
| an action normally done often, 4 of 5 (p0 20%) | 80% pass | 0.0067 fail | p-value only |

## 7. Examples of various situations

p0 = 1% unless stated otherwise.

| Situation | n | k | Rate | p-value | Result |
|---|---|---|---|---|---|
| ① every day without fail: finishes drink → put cup away | 7 | 7 | 100% | 10⁻¹⁴ | becomes a rule |
| ② occasionally skipped: same habit, forgot one day | 7 | 6 | 86% | 6.9×10⁻¹² | becomes a rule |
| ③ done about half the time | 7 | 4 | 57% | 3.4×10⁻⁷ | not a rule (80%) |
| ④ seen for the first time: finishes book → tidy book | 1 | 1 | 100% | 0.01 | not a rule (p-value) |
| ⑤ seen two days in a row: same book habit | 2 | 2 | 100% | 0.0001 | becomes a rule |
| ⑥ coincidental overlap: phone rings → put cup away | 30 | 2 | 7% | 0.036 | not a rule (both) |
| ⑦ concentrated in one day: 3 times only on the day guests came | 3 | 3 | 100% | 10⁻⁶ | becomes a rule (problem) |
| ⑧ normally done often: drinks water 40 times a day so p0 20%, sits at desk → bring a cup | 5 | 4 | 80% | 0.0067 | not a rule (p-value) |
| ⑧-2 the same person watched longer | 10 | 9 | 90% | 4.2×10⁻⁶ | becomes a rule |
| ⑨ recording mistake: did it all 7 times but 2 wrongly recorded as "not done" | 7 | 5 | 71% | 2.1×10⁻⁹ | not a rule (80%) |
| ⑨-2 those 2 recorded as "not seen" and removed from n | 5 | 5 | 100% | 10⁻¹⁰ | becomes a rule |

- ①②: a real habit is caught even if a day or so is skipped.
- ③④⑥: filtered as intended.
- ⑤: becomes a rule after seeing only two days. Fast, but chance rules may also increase.
- ⑦: something concentrated in one day becomes a rule. Neither check looks at dates.
- ⑧: for actions normally done often, even useful rules are blocked at first and pass only after watching longer.
- ⑨: without distinguishing "seen but not done" from "not seen", real habits are missed.

## 8. Properties confirmed by calculation

### 8.1 For an action done once a day, the p-value is effectively "at least 2 times"

- If p0 is about 3.16% or less, every candidate with n ≥ 2 and k/n ≥ 80% passes p < 0.001. The closest case is 2 out of 2, where the p-value is p0². This was confirmed by calculating every n = 2–200.
- For an action done once a day, p0 is almost always the floor of 1%.
- Then all the p-value adds to the 80% is "seeing it once is not enough". In this case, replacing it with a rule "at least 2 times" gives the same results.
- There are two cases where the p-value does separate work:
  - when seen too few times (once)
  - when the action is normally done often (when p0 is large, ⑧)

### 8.2 The floor effectively sets the minimum count

Assuming the action followed every time (threshold 0.001):

| Floor | 1 of 1 | 2 of 2 | 3 of 3 | 4 of 4 | Minimum count |
|---|---|---|---|---|---|
| none (0.08% as is) | 0.0008 pass | | | | 1 |
| 1% (current) | 0.01 fail | 0.0001 pass | | | 2 |
| 5% | 0.05 fail | 0.0025 fail | 0.000125 pass | | 3 |
| 10% | 0.1 fail | 0.01 fail | 0.001 fail (equal is a fail) | 0.0001 pass | 4 |

With a 10% floor the minimum becomes 4, similar to the earlier "4 different days" criterion.

### 8.3 Changing the threshold from 0.001 to 0.0001

| Case | p-value | 0.001 threshold | 0.0001 threshold |
|---|---|---|---|
| p0 1%, 2 of 2 | 0.0001 | pass | fail (equal is a fail) |
| p0 1%, 3 of 3 | 10⁻⁶ | pass | pass |
| p0 5%, 3 of 3 | 0.000125 | pass | fail |
| p0 5%, 4 of 4 | 6.3×10⁻⁶ | pass | pass |
| finishes drink, 6 of 7 | 6.9×10⁻¹² | pass | pass |
| phone, 2 of 30 | 0.036 | fail | fail |

- Effect: any candidate must be seen one more time to become a rule. Habits done all week and coincidentally overlapping events give the same results; only candidates occurring a few times a week change.
- Good point: for a person who does it only about 6 times in 10, if the trigger occurred only twice in a week, the chance of having done it both times by luck is 36% (0.6²). At the 0.0001 threshold, 3 in a row are needed, reducing it to 22% (0.6³).
- Bad point: real habits also need to be seen once more. Triggers occurring only twice a week (e.g. guests who come twice a week) do not produce a rule in the first week and are pushed to the next.

### 8.4 What neither check sees: concentration in one day

As in ⑦, rules arise even from records concentrated in one day. The earlier "4 or more different days" criterion prevented this. Whether to drop that criterion is not decided.

### 8.5 For actions done often, even useful rules are blocked or delayed

As in ⑧, even with a rate of 80% or more, an action normally done often is blocked by the p-value. For this reason the earlier design document did not include "comparison with the rate when there is no trigger" in the rejection criteria. The document says: "even if someone drinks water often, the rate of drinking water on 'coming home' itself can be 80% or more."

### 8.6 Fixing p0 at 50%

This checks "isn't something done about half the time just coming out high by luck". With one week (at most 7 times for once a day), it can never pass the 0.001 threshold.
- 7 of 7: 0.0078
- 6 of 7: 0.0625

### 8.7 Once a rule exists, scenes of the person doing it directly stop

Since the robot does it first, scenes of the person doing it directly are no longer recorded. From then on it cannot be counted by "did the person do it directly". It must be judged by the person's reaction instead. E.g. leaving the cup the robot cleared means right; taking it back out means wrong. The earlier plan also said rules that already exist are kept or not based on reactions. How many reactions should revise or delete a rule is not decided.

### 8.8 Recalculating every night

Each day also brings a chance of a day that passes the threshold by luck. Something done about half the time could become a rule by chance some day.

### 8.9 Assumptions of the binomial test

The binomial test assumes each opportunity does not affect the others and the action probability p0 is always the same. The following cases may not fit these assumptions.
- Opportunities occurring several times on the same day
- Action probabilities that differ by time of day. E.g. putting the cup away happens only in the morning, but p0 is averaged over the whole day. Then any morning event could look linked.

## 9. Relation to the earlier design

- **Earlier (with context)**:
  - Rules without conditions: 4 or more different days, rate 80% or more.
  - Rules with a condition (e.g. Friday): on top of the above two, at least 20 points higher than the rate without condition, and one-sided binomial test p < 0.001. The base probability is the base action rate over all remaining opportunities, with a floor of 0.01.
  - Example: the TV was turned on at night all 28 days and beer was drunk only on the 4 Fridays. Base rate 4/28, Friday 4/4. p = (4/28)⁴ ≈ 0.000416, so the Friday condition was attached.
  - The p-value was used only for rules with conditions.
- **This time (no context)**:
  - The p-value is used on the trigger itself, not on conditions.
  - The base probability changed from "rate without condition" to "rate without trigger (p0)". The formula is the same.
  - Whether to drop the 4-different-days criterion is not decided. It blocks records concentrated in one day and guarantees a minimum amount of evidence.

## 10. Numbers set without grounds

| Number | What it does | Source |
|---|---|---|
| 80% | judges consistency | earlier design. No recorded reason |
| 0.001 | judges chance | earlier design. No recorded reason |
| floor 1% | minimum p0. Effectively sets the minimum count | earlier design. No recorded reason |
| 5 minutes | range for collecting candidates, range within which the action must follow | decided |
| 4 different days | prevents single-day concentration, minimum evidence | earlier design. Whether to keep it undecided |
| 60-minute bundling | counts repeated signals once | earlier design. Whether to use it undecided |
| 16 hours a day | example p0 calculation | example assumption in this document |

For reference, there is a virtual test run with the earlier design. It watched 200 virtual people made from set assumptions for 12 weeks; it is not actual measurement. With realism set to "moderate", lowering 80% to 70% raised the number of helps per person over 12 weeks from 90.2 to 98.4, and wrong interventions from 50.4 to 69.3 (`ai/experiments/2026-11-12_채택기준_현실성시험/결과표.md` (adoption criteria realism test / results table)).

Plan: put cases with known answers like ①–⑨ above into synthetic data, and for each criterion (0.001 vs 0.0001, floor, etc.) compare how many real habits are caught and how many fake rules arise, to choose the numbers.

## 11. Questions to ask

1. Is it right to use both the 80% rate and the p-value (one-sided binomial test)? For actions done once a day, the p-value is effectively the same as "at least 2 times"; is there still reason to keep both?
2. Is it statistically sound to count p0 (rate at other times) as "the proportion of 5-minute slots not within 5 minutes after the candidate that contain the action"? Is there a better comparison baseline? E.g. per-time-of-day rates, comparison with other candidates.
3. Is there a way to look at "seen enough times" and "consistent" at once? E.g. checking whether the lower bound of the rate's confidence interval is 80% or more, or a Bayesian approach.
4. Can the problem of testing many candidates (multiple comparisons) be handled with the single 0.001, or is correction needed?
5. How to set the 1% floor, the 0.001 (or 0.0001) threshold and 80% with grounds? Is comparing on synthetic data with known answers an appropriate way to choose?
6. To prevent single-day concentration (⑦), is it better to look at "number of different days" separately, or to count by day?
7. How to handle cases where the binomial test's assumptions break, such as opportunities occurring several times on the same day or action probabilities differing by time of day?
8. If two candidates both pass, which to choose as the trigger? E.g. the earlier one, the one with the higher rate, the one with the smaller p-value.
