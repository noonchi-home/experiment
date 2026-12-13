# Proactive home AI — report on the independent opinions and mutual feedback of Codex and Claude

Written: 2026-10-23. **Actual independent opinions received and mutual feedback completed. The final system structure, model and whether to train are unsettled.**

## 1. What was actually done this time

After preserving the opinion Codex wrote first, only the requirements were passed to Claude. The first call timed out at 600 seconds, and an independent answer was received on a retry with the same model and settings. After that, Codex's opinion and Claude's opinion were actually exchanged, and concrete counterexamples went back and forth twice.

- Model: **Claude Opus 5.5**; the model usage records of all actual responses are `claude-opus-5-5`.
- Setting: **`--effort max`** was passed in every run command. It was confirmed that the CLI supports this option. Responses do not return the effective effort as a separate field, so the basis for the setting is the actual command records.
- Authentication: Claude subscription. No separate API key or substitute model.
- Calls: 4 attempts in total, 1 timeout, **3 responses received: independent opinion, cross-review, additional supplement**.
- Independence: the first successful call was not given Codex's draft, recommended papers or review results. No existing session was resumed, and it ran with project files, search tools and user settings loading turned off.
- Scope of checking: Codex researched originals and official award material. Claude answered from the text passed and its own knowledge and did not search externally. No DeepSeek experiments, training or real appliance control were done.

This meeting was run with the [ai-meeting skill](~/.agents/skills/ai-meeting/SKILL.md). The [actual call check record](04_actual-meeting-call-check.json) and the [full send and response record](~/ai-collab/meetings/20261023-212745-4f2393/TRANSCRIPT.md) were kept.

## 2. How the problem was understood

What is to be built is **a system that does not wait for user commands, finds what needs doing based on the home's history and current observations, checks additional information only where judgement truly needs it, and changes its decisions according to execution results**.

"Gas ON" is an observed device state. "Cooking now" is an activity interpretation obtained from that state and history. "Do not disturb normal cooking" is a goal, and "keep it but recheck under certain conditions" is an action policy. These four must be kept apart to know where a judgement went wrong.

What both saw as important:

1. **What is known and what is not:** handle not only the current scene but time history, sources, stale information and conflicts.
2. **Why to intervene:** compare the loss from neglect with the loss from unnecessary intervention, people's activities, and conflicts among tasks.
3. **What to look at more:** consider together whether current or later actions improve after observing, and the cost of observing.
4. **What may be executed:** check device capabilities and the policies and preconditions given in advance.
5. **What changed after execution:** separate command sent, actually completed, failed, stop requested and stop confirmed.

"Intervening without a command" and "predicting and preventing problems that have not happened yet" are evaluated separately. There is no need to claim both abilities were validated together in the first experiment.

## 3. Codex's opinion after feedback

**Primary proposal:** start by comparing a structure that puts one API judgement model inside a system managing state and memory, and re-judges after receiving the actual results of observation and action tools.

What I particularly value is **an experiment that can measure which information the AI chose and how later results changed because of that choice**. Rather than asking the model once "which action is right?", observation → judgement → tool result → re-judgement should be linked.

Claude's points made the division of responsibility clearer. Code manages state and device commands and checks the given policies and preconditions. The model makes situation hypotheses and candidates and chooses actions within the allowed range. If there is an externally specified independent per-device response path, it is kept from depending on API completion. This does not mean code computes all uncertain value judgements instead.

Repeated evaluation of the same input and separate reporting of missed dangerous interventions are also added. But some models are consistently wrong, so consistency does not replace accuracy. Where several actions are allowed, a differing answer is not treated as failure just for differing.

The value of further observation is not judged from the model's written explanation alone. It must be confirmed by comparing actual actions and outcomes when observation is allowed versus blocked in a fixed synthetic world, or by human-reviewed criteria. In small computable problems, it can be compared with a policy using known probabilities, costs and time ranges.

**Conditions under which my opinion would change:** I will introduce that complexity when a specific error is actually reduced by additional review, an explicit planner, training or role splitting, and the gain is confirmed under the same cost and latency conditions.

Full opinion: [Codex's revision after feedback](08_codex-opinion-after-feedback.md).

## 4. Claude's opinion after feedback

Below is Codex's summary of Claude's 003 revised opinion and 004 supplement. The originals can be read as they are via the links at the end.

**Primary proposal:** rather than which model to use, first make clear **which judgements to give the model and which limits to manage outside the model**.

Claude particularly emphasised stating code's allowed-range checks and independent response paths from the first experiment. The opinion is to give each action an allowed level according to the given policy and not let the model change it arbitrarily. It was revised so that concrete gas control behaviour is not made up in this meeting but taken from device specifications and existing policies.

The model makes hypotheses about the unseen state and their grounds, candidate actions, choices within the allowed range, and conditions for re-judgement. Code rejects choices outside the range and returns the reason. The initial proposal "the LLM writes probabilities and costs and code does the final calculation" was withdrawn.

It was supplemented to compare further observations by decision relevance, power to tell states apart and freshness, time limits, chance of failure, and time, disturbance and privacy costs together. The order "always start with record lookups" is not adopted. The goal of asking the user little is kept, but observations that can cost more than a question, such as a bedroom camera, must also be considered.

It recommended prioritising, in the first comparisons, whether observation choice is allowed, whether time history is included, and whether code allowed-range checks are present. The opinion is to look separately at repeat consistency, missed hazards, and unnecessary interventions per hour in ordinary times. Multiple agents and fine-tuning are decided after confirming failure causes, and the earlier claim to train first just because the model is local was withdrawn.

**Open items Claude left:** actual per-device behaviour, allowed levels of actions, whether to use probabilities, whether to include predictive proactivity, the final model, number of agents and training, and the evaluation scale needed to claim reliability.

Originals: [cross-review and Claude's revised opinion](07_claude-cross-review-and-revision-original.md), [supplement on observation criteria](07b_claude-observation-criteria-supplement-original.md).

## 5. What actually changed because of feedback

| Issue | Change after feedback |
| --- | --- |
| responsibilities of code and model | Codex stated more explicitly where execution checks and independent response paths sit. Claude withdrew the claim to move all choices into numeric calculation |
| gas example | Claude's concrete examples such as "shut off on no response to an alert" are not adopted as general rules. External per-device specifications are needed |
| observation choice | consider not just the first action but later policy. The fixed order of cheap observations was removed |
| evaluating observation value | per-result plans are error analysis material. Usefulness is evaluated by environment outcomes or reviewed criteria |
| user reverting | not learned straight away as misjudgement; changes in situation or preference etc. are distinguished. Not reverting is not evidence of being right either |
| local model training | fixed orders such as "train first if local" and "LoRA then DPO" were withdrawn |
| evaluation design | Codex added separate reporting of repeat consistency and missed hazards, and priorities among comparisons |

The difference on the overall structure narrowed considerably. **Codex puts relatively more emphasis on evaluation linking time history, information choice and outcomes; Claude on responsibilities outside the model, policy checks and hazard evaluation.** There is no need to read the current two plans as entirely different final architectures.

One wording was not adopted as is. Claude's last original still contains the sentence that "writing the same plan for all observation results is automatically judged self-contradiction". Codex's position is to **use this only as a flag for review**. The same plan by itself does not prove a logical contradiction or a worthless observation. The model's prior claims, completeness of the plan, the decision period and actual outcomes must be checked. The fact of acting differently from a pre-written plan must also be weighed against the possibility of legitimate replanning due to new information.

## 6. Ideas to take from papers

The first four are a suggested reading order for understanding the problem and the system. Awards and validation of long-term reliability in real homes are different kinds of evidence.

| Source | Idea to take | Confirmed standing and scope |
| --- | --- | --- |
| [POMDP — Planning and Acting in Partially Observable Stochastic Domains](https://people.csail.mit.edu/lpk/papers/aij98-pomdp.pdf) | separate visible observations from hidden states, and compare actions that gain information too | AIJ 1998, **2021 Classic Paper Award** |
| [Horvitz — Principles of Mixed-Initiative User Interfaces](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/11/chi99horvitz.pdf) | gains and disturbance of intervening, not intervening and asking, and the cost of timing | CHI 1999, PC assistant case. Not a guarantee for home control |
| [CoALA — Cognitive Architectures for Language Agents](https://arxiv.org/html/2309.02427) | structure of memory, internal and external actions, and candidate proposal, evaluation and selection | TMLR 2024. Conceptual framework |
| [ReAct](https://arxiv.org/abs/2210.03629) | repeating model choices and actual tool results | ICLR 2023. Does not guarantee optimal observation choice or proactive goal discovery |
| [Landmark-Based Approaches for Goal Recognition as Planning](https://repositorio.pucrs.br/dspace/bitstream/10923/18610/2/Landmarkbased_approaches_for_goal_recognition_as_planning.pdf) | estimating a person's candidate goals from action history | AIJ 2020, **2024 Prominent Paper Award**. Evaluated on symbolic planning domains |
| [Options — Between MDPs and Semi-MDPs](https://www.sciencedirect.com/science/article/pii/S0004370299000521) | starting, keeping and ending long-lasting actions such as cleaning | AIJ 1999, **2019 Classic Paper Award** |
| [KnowNo — Robots That Ask For Help](https://proceedings.mlr.press/v229/ren23a.html) | calibrating uncertainty and asking for needed help | CoRL 2023 **Best Student Paper**. Guarantees do not transfer automatically when turned into sensor requests |
| [Generative Agents](https://arxiv.org/abs/2304.03442) | retrieving needed memories and updating plans | UIST 2023 **Best Paper**. Evaluated on virtual characters |

Awards were confirmed with the [AIJ official record](https://aij.ijcai.org/aij-awards-list-of-previous-winners/), the [CoRL official record](https://www.corl2023.org/awards) and the [UIST official record](https://uist.acm.org/2023/). For goal recognition, the authors' public preprint was read, without sentence-by-sentence comparison with the full journal version.

Two application scopes were also checked. [SayCan](https://proceedings.mlr.press/v205/ichter23a.html) links language usefulness judgements with learned skill values and feasibility. It is not interpreted as a general-purpose safety approval mechanism. Horvitz also discusses designers setting thresholds instead of computing explicit expected values every time. So his paper is not read as grounds that "LLM probabilities must be received and computed".

For recent concrete implementations of proactive assistance, [ContextAgent](https://arxiv.org/html/2505.14668) and [ProAgent](https://arxiv.org/html/2512.06721v2) are also worth consulting. ProAgent's adjustment of observation frequency is not extended to a result that "it optimally chooses in general which sensor, gaze or target to check". Detailed scope and experimental conditions are in the [earlier research report](02_research-report-codex-opinion-after-check.md).

## 7. What to make concrete first in the next meeting

In the next discussion, settling **one episode each for windows, cooking and cleaning** and filling in the items below helps link the two opinions to actual experiments. This document does not start implementation or settle choices.

- The observations and time history the model can currently see.
- Conditions not yet known that could change the action.
- Observations that can additionally be requested, with their results, costs and chance of failure.
- Usable actions and the given policies and preconditions.
- Allowed judgements, including doing nothing, waiting, and keeping or stopping a task.
- Environment changes after execution and conditions for re-judgement.
- Which outcomes are evaluated as wrong intervention, missed intervention or valid observation.

After settling these, the current primary proposal is to separate in a synthetic environment the effects of **observation choice not allowed/allowed → no time history/with time history → no policy checks/with policy checks**. Only after confirming actual DeepSeek performance will there be grounds needed for multiple agents, local models and fine-tuning.

## 8. How to read the originals and earlier records

- [01 Codex's first independent opinion](01_codex-independent-opinion.md) and [05 Claude's first independent opinion](05_claude-independent-opinion-original.md) were kept without modification.
- **05 includes the gas policy and training order later withdrawn or revised in follow-up review. Read the current opinions based on 07, 07b and this report.**
- [06 the counterexamples Codex sent Claude](06_codex-review-sent-to-claude.md), 07, 07b and 08 let you trace what changed.
- The "Claude cannot be called" wording in 02 and 03 is a record from an earlier point. The run environment was later restored and this actual meeting was completed.

This report was written by Codex based on actual responses and source checks. Claude did not re-approve the whole report, and common opinions between models do not replace validation of product performance or real device reliability.
