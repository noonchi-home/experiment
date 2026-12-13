# Internal technical review of Codex's independent draft

Reviewed: 2026-10-23  
Target: `decision-design-meeting-2026-10-23/01_codex-independent-opinion.md`  
Nature of the review: a source-based check inside Codex. **It does not replace Claude's opinion or Claude's cross-review.** No implementation or API runs.

## Verdict

**The core direction is sound, and the 5 items below are boundary conditions to make concrete before the design is settled.** The draft already states the POMDP's model assumptions, the one-step approximation in the formula, the difference between awards and product validation, and the difference between module separation and multi-agent systems, so no factual contradiction was found there. In particular, not making questions to the user the default path fits the requirement of being proactive with minimal questions.

This does not mean implementing the five items as new large modules. They are concrete additions to reflect in the draft's explanation and later evaluation cases.

## 1. Don't read "the current action is the same" as "extra information is worthless"

**Target:** §5's "if the same action is appropriate under every currently possible reading, there is no need to remove all uncertainty."

The sentence itself is right. But if it narrows to a criterion comparing only the current first action, it misses the sequential problem.

**Counterexample:** under both hypotheses the first action is sending the robot toward the kitchen. But the next task differs by hypothesis. If a device history that can be queried while moving decides the next branch, getting the information now can pay off even though the first action is the same.

**Proposed fix:** "If the same **follow-up policy, or action within the current decision scope,** is appropriate under every relevant reading, there is no need to remove uncertainty irrelevant to that decision. Even if the first action is the same, information that changes later branches can have value."

The original evaluates not only beliefs about the state but policies that branch on future observations. The draft's one-step VOI explanation already notes that it is an approximation, so narrowing that sentence's scope is enough rather than changing the overall direction. [POMDP original §4.1, PDF pp. 10–13](https://people.csail.mit.edu/lpk/papers/aij98-pomdp.pdf#page=10)

## 2. Act, observe and wait are a high-level decision classification and are not always physically exclusive

**Target:** §4 flowchart's "compare act / observe more / wait / keep, change or cancel the task".

**Counterexample:** a robot can observe inside a dusty room while moving into it. A camera query can run in parallel while the vacuum keeps charging. Implementing it so that each decision picks exactly one of "changing the environment" and "gathering information" causes needless delay.

**Proposed fix:** keep the classification but state that "an action can have both environment-changing and information-gaining effects, and where allowed, observation and work can run in parallel." If the first version executes single actions in sequence, declare that as **a simplification of the evaluation environment**.

POMDP original §1 does not separate information-gathering actions from world-changing actions in essence, and explains that in general actions have both effects. Active perception includes control that changes a device's position and view. [POMDP §1, PDF pp. 2–3](https://people.csail.mit.edu/lpk/papers/aij98-pomdp.pdf#page=2), [Active Perception §II](https://people.eecs.berkeley.edu/~yang/courses/cs294-6/papers/Bajcsy.active%20Perception.pdf#page=1)

## 3. Distinguish invalidating a decision, requesting cancellation, actually stopping and recovering

**Target:** §4 decision contract, §6 keeping, stopping and cancelling tasks in progress.

**Counterexample:** the robot has started moving a cup and is already holding it when evidence arrives that the user will use it again. Cancelling the existing "put it in the dishwasher" goal does not return the cup to its spot. A command already sent may not be cancellable or may run on until an interruptible point. Handling it with a single "cancelled" state makes the action in progress and the internal record disagree.

**Proposed fix:** in execution management, conceptually distinguish `cancel_requested / stopped / completed / failed`, and also accept non-cancellable or already completed results as feedback. Follow-up work after cancellation is a new decision. Also put results like "cancellation requested but already completed" into the mock tools.

The draft already says not to cancel every decision on every state change, so that explanation should stay. The addition above means **the effect of a cancellation has to be actually confirmed**; it is not a proposal to expand state version checks.

Options model actions with a start, a course and an end. The mathematical frame in which a running option can be interrupted does not mean every real device action stops and reverts immediately. The latter is a separate condition of the device interface and execution layer. [Options original · abstract](https://www.sciencedirect.com/science/article/pii/S0004370299000521)

## 4. A "cooking" input is not always answer leakage

**Target:** §2 "putting it into the input as if it were the answer from the start means a person has already made the important judgement", §9 the hidden cooking state in the synthetic experiment.

**Counterexample:** if Task 1 uses an action recognition model and actually outputs "cooking activity estimated, evidence a pot and recent stirring motions, observed at time t, uncertain", Task 2 using that result is normal module wiring. Forbidding it may force the decision engine to redo perception already done.

**Proposed fix:** distinguish "inputting the true cooking status, known only to the experiment author, as an error-free fact" from "an activity estimate produced by the perception module with its source, evidence, time and chance of error". Evaluation can be split into (a) tests of judgement alone given the full state, (b) tests given an estimated state, and (c) integrated tests starting from raw observations. Only state what each test checks.

This also fits the "perfect vs imperfect input" distinction already throughout the draft. The issue is not the field's name itself but **the path by which the information was produced and the scope of the experiment's claim**. A POMDP does not restrict observations to a particular modality and states the relation between the observation model and the state. [POMDP §3](https://people.csail.mit.edu/lpk/papers/aij98-pomdp.pdf#page=6)

## 5. Distinguish delay cost from response deadlines

**Target:** §4 sequential decision flow, §5 the delay cost of observation, §8 API experiments.

**Counterexample:** some device policies require a set response or alarm handling within a time limit. While the API is slow to respond or an observation result does not arrive, the system may stay in a "need more information" state. Merely recording average response time as a metric or adding a delay cost to the utility does not guarantee deadline behaviour.

**Proposed fix:** even in the first synthetic experiment, include timeout results for observations and API requests, and distinguish the predefined policy, hold and alarm paths used when a deadline passes. The point is not to invent here a rule that always turns off a particular device, but **to specify that, when an external time constraint exists, the system does not depend only on model calls completing**.

The Simplex original states the condition that the state must be evaluated and control handed over fast enough. Formal guarantees must not be carried over to general systems where the preconditions are not met. [Simplex §2.2.1, PDF p. 14](https://www.sei.cmu.edu/documents/1146/1996_005_001_16463.pdf#page=14)

## Parts not judged excessive or wrong

- **State freshness:** the draft says not to cancel on every state change but to look at changes related to the conditions a decision depends on. A suitable limit.
- **Probability:** the explanation not to read an LLM's self-reported confidence as a calibrated probability is right.
- **Minimal questions:** observation, memory search and waiting are considered first, and user confirmation is not the default path. It matches the request.
- **Awards:** POMDP 2021 and options 2019 AIJ Classic Paper Award match the official list.
- **Implementation choice:** evaluating a single API first and deciding the number of agents and fine-tuning based on failure evidence is a reasonable experiment proposal. It does not claim the papers proved that particular combination superior.

This review is not a full literature review re-checking every latest model API and latest experimental number in the draft. It focused on the basic decision assumptions and smart-home counterexamples.
