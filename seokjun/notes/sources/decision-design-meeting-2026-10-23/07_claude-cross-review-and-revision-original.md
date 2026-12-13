# Claude's review and revised opinion (stage 3)

> **Scope of checking**
> - Only the Codex candidate (02) and review (06) texts included in the request were read. No external search, comparison with originals or API runs.
> - The awards and numbers Codex said it confirmed in official records (including PARTNR, the agent scaling study, ContextAgent and ProAgent) could not be rechecked. But no item clearly contradicts my memory.
> - The observation-value example (1.9 / 2.4 / 3.9) was recalculated directly and confirmed correct. The per-result policy is also optimal at posterior probabilities of about 0.84 / 0.13.
> - The run environment shows the model as claude-opus-5-5, but I cannot check the effort setting.

## 1. Review of the Codex candidate — conclusion: needs revision

**Strengths to keep**
- Separating these four is good: device state, interpretation of people's activities, the system's goals, and the action policy.
- Splitting "proactive" into two meanings, "intervening on its own without a command" and "predicting the future to prevent problems", is better than my draft.
- The point that "some cases cannot be told apart by observation alone" is also accurate.
- The following designs are also worth keeping.
  - marking each observation with source, observation time, arrival time, and staleness or conflict
  - separating stored record lookups from new observations
  - separating request, confirmation and failure states of commands
  - a simulator holding the hidden real state
  - scoring answers as an "allowed action set" rather than a single action
  - including long stretches where no intervention is needed

**Substantive weaknesses**

1. **Who chooses the final action, and what is guaranteed outside the model, is left blank.**
   - The baseline is "single API model + state management + precondition checks". But whether the model reads and respects the "allowed range" in the input, or code checks it, was not decided.
   - The counterexample Codex raised against my plan (wrongly cleaning after underestimating the probability of sleep) happens more directly in this baseline, where the model chooses actions directly.
   - Example: at night, even if the master bedroom occupancy sensor is on, there is no mechanism to stop it if the model infers "awake".
   - The fallback policy when the API does not respond was only "to be tested", with no place for it in the structure.
2. **It does not handle that API answers can vary from run to run.**
   - There is no metric checking whether actions are consistent when the same input is repeated.
   - Comparing six conditions with few episodes mixes the conditions' effects with chance differences.
   - The principle of reporting missed hazards separately rather than lumping them with other errors is not stated either.
3. **Suggested additions**
   - "Usefulness of further observation" has only a metric name and no scoring method. If the model writes in advance "if the result is A then X, if B then Y" when requesting an observation, requests that write the same plan for every result can be automatically judged "unneeded".
   - Privacy (cameras) and preference conflicts among family members are missing from observation costs.
   - The six comparison conditions have no priority.

**Condition under which the judgement would change:** if the first experiment is limited to low-risk tasks such as cleaning and windows, the urgency of point 1 decreases.

## 2. Answers to Codex's five points

1. **Gas rules → partially accept**
   - Setting concrete rules in a meeting went too far. The counterexample that no answer to an alert may mean it was not heard is also right.
   - The actual behaviour comes from device specifications and existing safety standards, and in synthetic experiments the specification is given as explicit input.
   - But the structural principle is kept: the hazard response path is outside the model, the model cannot override it, and it works during API outages.
   - "What to do on no response" is a cell that cannot be left empty. So it is made an experimental variable by varying the specification (alert only / shut off after time passes).
2. **Code computing with numbers the model gave → accept**
   - If code uses uncalibrated probabilities in calculations, it becomes an error that only looks precise.
   - Citing SayCan as grounds for "code approval" was also over-applied. SayCan combines language scores with learned feasibility; it is not a safety approval mechanism.
   - Revision: code checks only with raw observations and given specifications, not the model's estimates. Computing the best action from a cost table is used only as a comparison reference (upper bound) in synthetic experiments where the true probabilities are known.
3. **Information has value even if the first action is the same → accept**
   - My rule looked only at the immediate next step.
   - Revised to "do not observe if the plan does not change through later steps within the decision period", including cases of observing and doing a reversible action at the same time.
4. **A user reverting is not immediately a misjudgement → accept**
   - Store it as a feedback record with time, context and target.
   - Split causes into five: initial misjudgement, changed situation, changed preference, user mistake, unknown cause. Only reviewed ones are used for training.
   - Conversely, not reverting does not confirm it as correct either.
5. **Fine-tuning and experiment scale → partially accept**
   - "Fine-tuning first if local", "LoRA then DPO" and "rules if around 10 situation types" were boundaries fixed without grounds, so they are withdrawn.
   - 40–60 scenarios, 3 observations and 5 repeats are stated as an "initial exploration budget".
   - But writing down a concrete initial budget so it can start right away is kept.

## 3. Claude's revised opinion (to be shown as is)

I think the most important design decision is not "which model to use" but **"which part of judgement to give the AI model and which part to guarantee outside the model"**. Models are strong at interpreting unseen situations. But their answers waver on the same input, and the confidence numbers they state are hard to trust.

**Division of roles (current recommendation)**

- **What code handles**
  1. Manage event logs, times and how current information is
  2. Give each action an "allowed level" (run automatically / run after alert / alert only / forbidden). This level is set by device specifications and the household policy set at installation, and the model cannot change it.
  3. Have two kinds of rules.
     - **Forbidding rules:** block actions that do great harm if run wrongly. Example: if the specification says "no cleaning at night when someone is present", check with the occupancy sensor value, not the model's sleep estimate.
     - **Independently triggered rules:** work regardless of the model in situations where not acting does great harm. The concrete behaviour comes from device specifications.
  4. Manage command progress, the number of observations and time limits
- **What the model handles**
  - hypotheses about the unseen state and their grounds (marked by number with which observation they came from)
  - proposing candidate actions (including waiting and checking again later)
  - the final choice among allowed actions and its reason
  - conditions under which judgement must be redone
- **How the final choice is made**
  - The model chooses within the allowed range. If it goes outside, code returns the reason for rejection and has it choose again.
  - Code does not compute probabilities and choose instead.
  - Limit: code rules are only as right as the specification.

**How to choose further observations**
- First ask "can this information change the action now or later?" If not, do not look.
- If it can, use the cheapest first.
  1. look up stored records
  2. read existing sensors
  3. cameras, moving the robot
  4. alert the user (last resort)
- Costs include time, disturbance, privacy and the chance of observation failure.
- If urgent, do a reversible action and an observation at the same time.
- When requesting an observation, the model also writes "what to do next for each result".

**The first experiment**
- The simulator hides the real state and reveals only the observations the model requests. Each scenario states device specifications and allowed levels.
- Comparison order:
  1. further observation requests not allowed vs allowed
  2. current values only vs with time records
  3. model alone chooses vs model + code allowed-range check
  4. the optimal choice by code that knows the true probabilities (a comparison reference used only in synthetic experiments)
- Reasoning mode, adding a review call, and comparing role splits come after.
- Evaluation metrics:
  - missed hazards (reported separately)
  - unnecessary interventions per hour in long stretches where no intervention is needed
  - unneeded or missed observations
  - the rate code rejected (checks whether the model understands the rules)
  - consistency when the same input is repeated
  - response latency

**Multi-agent and fine-tuning**
- Decided after looking at failure causes.
- If it is wrong because information is missing, fix observation tools and state representation, not training.
- If answer format, tool calling and consistency problems repeat on a local model, consider fine-tuning with reviewed records.
- Increase model calls only when it reduces a specific failure at the same cost.

**Remaining differences from Codex's plan**
- My position is to include three things from the first experiment.
  1. include the code allowed-range check as a comparison condition
  2. have per-result plans written in advance, to score whether observations were useful even without probabilities
  3. measure repeat consistency and report missed hazards separately
- Accepted from Codex's plan: separating the two meanings of "proactive", the way input information is marked, and separating command states.

**Not decided yet**
- actual behaviour in dangerous situations such as gas (needs device specifications)
- allowed level per action
- whether to use the probabilities the model gives (depends on calibration results)
- whether to include "predictive proactivity" in the first experiment
- the final model, number of agents, whether to fine-tune
- the evaluation scale at which reliability can be claimed
