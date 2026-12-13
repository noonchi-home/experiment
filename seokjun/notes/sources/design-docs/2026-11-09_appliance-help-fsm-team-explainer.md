# The robot's help rules: how do we find triggers and habits?

**Look at the user's actions around appliance signals, and find the actions the robot will take over and the conditions for starting them.** The rules found are attached to an FSM (a structure linking a task's states and the transitions between them).

## 1. How do we find triggers?

**A trigger is the event at which the robot starts judging whether to take over an action.** Something does not become a trigger just because it happened right before the action.

### First find actions around appliance signals

- **For signals a machine produced, look after them.** If the user took out the laundry after the wash finished, find "wash finished → take out laundry".
- **For signals a person produced, look before and after.** Look before and after the fridge door opening, and check whether they took out water after exercising or took out a beer while watching TV.

Here the appliance signal is **the starting point for looking for actions**. Actual trigger candidates are picked from the events before the observed action.

### Candidates are filtered by these rules

**① "Would this event still happen if the robot took over?"**

- **Wash finished → take out laundry:** the wash still finishes even if the robot takes it out, so it stays a trigger candidate.
- **TV on → bring a beer:** the TV can still be turned on even if the robot brings the beer, so it stays a candidate.
- **The fridge door opened to get the beer → bring a beer:** if the robot takes over, the person does not need to open the door. It is already part of the action, so it is removed from that action's triggers.

**② Do not use actions repeated during an activity as end signals.**

Wiping one's mouth happens several times during a meal, so the plate must not be cleared by judging the meal over because the mouth was wiped. It must be an event that signals a change in the needed task stage.

**③ Guards use only values that could be known up to the moment of the trigger.**

A guard is an **additional condition** such as "Friday" or "a friend is present". If a friend arrived after the TV was turned on, the condition at the moment the TV turned on must not be recorded as "a friend is present". Information learned later is not mixed into past judgements.

**Passing this process still leaves it a candidate. Whether it is really a repeated relation is checked with the habit criteria next.**

## 2. How do we find habits?

First collect records where the same trigger occurred. **Both the cases where the action was done and where it was not must be counted.**

For example, if a beer was brought on 4 of 5 different days the TV was turned on, the action rate is **4/5 = 80%**. Records where whether the action happened could not be confirmed are not counted as failures but left out of the calculation.

### Basic criteria and the extra criteria when there is a guard

| Rule adoption criterion | Habit without guard | Habit with guard |
|---|---|---|
| days the action actually followed | 4 or more different days | 4 or more different days |
| action rate | 80% or more | 80% or more |
| guard effect | not applied | at least 20 percentage points higher than the rate without guard |
| chance probability test | not applied | one-sided binomial test **p < 0.001** |

20 percentage points is a difference in rates. Going from 60% to 80% is a rise of 20 points.

### Why is the p-value needed?

Combining many conditions such as day of week, weather and companions produces some **conditions that fit well by chance**. A one-sided binomial test is used to reduce this.

The test asks: **"Could the usual action rate alone produce as many hits under this condition as observed, or more?"** It passes when that probability, the p-value, is below 0.001.

For example, suppose the TV was on all 28 days and a beer was brought only on the 4 Fridays.

- **No guard:** 4/28 ≈ 14.3%, so it fails the 80% criterion.
- **Friday guard:** 4/4 = 100%, and it meets 4 different days.
- **Guard effect:** about 85.7 points higher, so it passes.
- **Chance probability test:** at the base action rate of 4/28, the probability of hitting all 4 times is **(4/28)⁴ ≈ 0.000416**, so it passes.

So in this example, **"TV on + Friday → bring a beer"** is adopted. The p-value is a filter that reduces chance combinations; it does not mean "the probability the rule is wrong" itself.

### What if several rules come out?

Test rules without guards first; if they fail, test one guard, then combinations of two. Among candidates that passed at the same search stage, choose **the rule with the most hit actions**, then search again in the remaining records after removing all the opportunities that rule covers.

However, relations directly linked by device operation, like **wash finished → take out the finished laundry**, are confirmed with the device rule table and can be adopted after a single observation. Choices such as picking between the dryer and the drying rack are judged by the habit criteria.
