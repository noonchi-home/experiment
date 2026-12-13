# Shared meeting status

## Goal

Review the observe, judge and act structure of a proactive home AI that keeps user input to a minimum. The first experiment uses synthetic data and the DeepSeek API, with local Qwen and others considered later. The final structure or model is not settled now. Get independent opinions first, exchange real feedback, and report the two revised opinions.

## Done

- Codex's independent draft was preserved first.
- Claude Opus 5.5 was specified with CLI --effort max. 001 timed out at 600 seconds. The 002 independent opinion, the 003 cross-review and revised opinion, and the 004 supplement on observation criteria were actually received.
- The first successful call had no Codex opinion or material. Tool and existing-settings loading were restricted and it ran in a separate context.
- Codex reviewed with originals and counterexamples and wrote a separate opinion reflecting Claude's points.

## Common ground confirmed in both sides' current opinions

Partial observation and time history, the value of observation, separating states, activities, goals and policies, given device specifications and execution checks outside the model, and outcome feedback are important. Multiple agents and fine-tuning are decided by looking at failure causes and comparison experiments. Computing unfounded model probabilities in code does not create reliability. A user reverting an action is not immediately a misjudgement label. A fixed order of observation costs and automatic judgement of observation value from the model's branch plans alone are not adopted.

## The facilitator's judgement and remaining differences

Codex does not adopt as is Claude 004's wording "the same plan means automatic judgement of self-contradiction". It is used only as a flag for further review, and the prior claims, the decision period and the actual results must be checked. Whether an action differing from the plan is legitimate replanning must also be distinguished. The whole final report was not re-approved separately, so it is not labelled a jointly approved document.

## Unsettled · not run

Actual per-device behaviour, costs, goals and tolerance levels, data and evaluation scale, and the final model, number of agents and whether to train are unsettled. No DeepSeek API experiment, local model training or real device control was done. These open items are the meeting's result, not a sign that the independent opinion and feedback procedure was skipped.
