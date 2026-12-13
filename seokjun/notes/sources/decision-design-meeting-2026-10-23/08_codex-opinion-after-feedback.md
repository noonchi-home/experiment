# Codex revised opinion — reflecting Claude's actual feedback

Written: 2026-10-23. Written after reading Claude Opus 5.5's independent opinion and its 003 cross-review response. It does not settle the final product design or perform actual API experiments.

## 1. The proposal I keep

The first comparison target is **explicit state and memory + one API judgement model + observation and action tools that return real results + execution management outside the model**. The hard part does not end at producing sentences describing the situation. What must be tested is what the system does not know, what would change if it knew that information, whether to act now or wait, and when to change the judgement depending on execution results.

The existing explanation separating observations from the real state, and people's activities from the system's goals, is kept. Proactivity that intervenes without a command is also distinguished from proactivity that anticipates the future and prevents problems. There is no need to claim both are achieved in the first experiment.

## 2. What was clearly fixed due to Claude's points

**State the responsibilities of the model and code explicitly.** The earlier draft already had checks of current state and preconditions, but who performs them to what extent was not clear enough. So the assessment that "there were no checks at all" is accepted only partially, while clarifying the division of responsibility is accepted.

| Role | Responsibility in the first experiment |
| --- | --- |
| state and execution code | manage observation source, time and target; conflicts, staleness and missing observations; execution requests and actual results |
| API model | propose situation hypotheses and grounds, candidate actions, needed further observations, choices within the allowed range, and conditions for re-review |
| code's execution checks | check given policies, device capabilities, arguments, preconditions, time limits, duplicates and conflicts. Record reasons for rejection |
| independent per-device response path | where an externally specified device policy applies, perform the behaviour without depending on the API response |

This document does not arbitrarily invent the real conditions for shutting off gas or how to handle no response after an alert. If per-device specifications are inputs to the synthetic experiment, whether behaviour follows those specifications can be tested. "Implemented in code" and "it is a raw sensor value" are not in themselves proof of reliability. Sensor freshness, conflicts and failures, and the conditions under which the specification applies, must also be handled.

**This does not mean code computes all value judgements instead.** Putting unvalidated probabilities and costs from the model into code can compute a misjudgement precisely. At first, let the model choose within policies and constraints, and on small synthetic problems compare with a policy computed from known probabilities, effects, costs and a decision period. To call that the optimal reference, it must also be confirmed that it was actually optimised within that problem's goals and information conditions.

**Add repetition and hazard separation to evaluation.** Look at how the distribution of appropriate actions changes when repeated with the same model version, settings and input. Where several acceptable alternatives exist, do not mark an answer wrong just because the sentence or action name differs. Some models are consistently wrong, so consistency does not replace accuracy.

Missed dangerous interventions are reported separately from ordinary missed help. Unnecessary interventions take into account the length of ordinary stretches. The code's rejection rate is a diagnostic of the model's understanding of rules, not a performance metric where lower is always better. Never proposing any action lowers the rejection rate but can miss needed work.

## 3. My criteria for further observation

Further observation should be evaluated by **how much it improves actions and outcomes within a set decision period** rather than "more information". Costs include time, resources, privacy, disturbing the user and the chance of observation failure. The asymmetry of misjudgement harm that Claude emphasised and whether an action can be reversed are also reflected as comparison axes. But an action does not become appropriate just because it can be reversed.

"Stored records → sensors → cameras → user" can be a default order for thinking of candidates but is not a required execution order. If old records do not help the decision at all, choosing a valid current sensor directly may be better. The user is not sent down a path of being asked every time, but asking is not defined as always worse than every other observation either.

The proposal to have the model write a plan in advance, "if the result is A then X, if B then Y", is accepted. But **the usefulness of an observation is not judged from that text alone.** The model may fail to use a useful observation, or may attach different actions to a useless difference. These records are used for explanation and error analysis, and validity is confirmed with human-reviewed criteria or by comparing results in a synthetic environment.

Even if the current first action is the same, an observation can be valuable if later branches differ. Where possible, observe and act in parallel, checking resource, time and device constraints.

## 4. Narrowing the order of the first experiment

My earlier draft had many items to compare and weak priorities. The proposal to compare these three first is adopted.

1. **No further observation / observation allowed:** under the same history and tool conditions, does getting only the needed information improve results?
2. **Current state only / time history included:** does it tell apart cases where the current scene is the same but the past differs?
3. **Model choice only / with policy checks:** in a synthetic environment, which violations are blocked and which interventions are missed? This is not a test removing the protection path on real devices.

First check with a few episodes that observation → choice → environment response → re-judgement link up properly, then expand with separate evaluation cases and repeated runs. The initial number of cases and observations is an exploration budget, not a criterion proving general reliability. Results from changing several variables at once are not interpreted as the effect of one particular structure.

The optimal policy of a small computable world, a narrow rule baseline and actual API judgement are distinguished under the same observation, action and cost conditions. An evaluator who knows the hidden real state the model cannot see is kept separate. A full-information baseline can be a reference upper bound, but is not directly an equal competitor to a partially observing model.

## 5. When to consider training and multiple agents

If it is wrong because information is missing, fix observation and state representation first. If it knows the state and still repeatedly chooses wrong tools or actions, there are grounds to compare prompts, planning methods, review calls and fine-tuning. When introducing several roles, separate the effect of the added computation from the effect of the division of roles itself.

Using local Qwen alone does not make fine-tuning necessary. First measure the actual local model's observation choice, tool use, state keeping and latency, and confirm the effect of training with reviewed records and separate test data.

Actions the user reverted or did not revert are not turned straight into right and wrong answers. Records separating causes, including changes in situation or preference and missing feedback, are needed.

## 6. Choices still left open

The number of models, the final model, whether to train, per-device policies, observation costs, and the evaluation scale needed to claim reliability in real homes are unsettled. What advanced in this meeting is **what to compare and which errors to look at separately**. The two models agreeing does not replace actual system experiments.

The evidence and first opinions are kept in report 02, and Claude's actual feedback in original 07. My revision is an opinion written after reviewing this feedback against evidence and counterexamples.
