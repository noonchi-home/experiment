# Codex's review of Claude's independent opinion

Target: the 002-reply.md actually received (project copy 05_claude-independent-opinion-original.md). Written before receiving Claude's review of Codex. The points below are not revision orders demanding agreement; judge acceptance or rejection by counterexamples and evidence.

## Worth keeping

Partial observation, the value of observation, the asymmetry of misjudgement harm, and separating urgency from reversibility fit the problem. The proposal not to settle on multiple LLMs or training from the start is also reasonable. Horvitz's discussion of costs, benefits and user attention was checked in the original, and I think this emphasis is worth reflecting more clearly in my follow-up opinion.

## Five points needing review

1. **The gas control example lacks grounds.** "Shut off if no response after a warning" and "shut off immediately if the concentration exceeds the threshold" cannot be set as common operating rules in the current problem, where devices, sensors and existing safety specifications are not given. No response may mean the alert was not heard, and a long cooking time alone does not establish neglect. The direction of making safety functions work independently of the LLM must be distinguished from arbitrarily deciding those functions' concrete behaviour in this meeting. Isn't it better to treat real device policy as externally given conditions, and state the specification explicitly in synthetic experiments too?

2. **Computing the LLM's probabilities and costs in code can reproduce wrong judgements faithfully.** For example, if the model underestimates the probability that someone is sleeping, code can compute exactly and still clean wrongly. The preconditions, time limits and command state management that code handles must be distinguished from a small experimental baseline that chooses the best action with known probabilities and costs. How to split the conditions where structured proposals and constraint checks are enough from those needing calibrated numbers and an explicit selector? SayCan presents a combination of language scores and learned skill values; it is not a paper guaranteeing that code approves the safety of every action.

3. **Information can be useful even if the current first action is the same.** Under both activity hypotheses the first action is sending the robot to the kitchen, but the task performed afterwards may differ. If a history lookup while moving improves later branches, the observation has value. "Act right away if the decision is the same whatever the check result" needs the decision time range and later policy stated. Please also include cases where observation and actual action can run in parallel.

4. **A user reverting an action is not immediately a misjudgement label.** The user may have wanted cleaning at first but stopped because a new call came in. Learning all of these as misjudgements without distinguishing initial judgement errors, changed situations, changed goals or preferences, and user mistakes piles up wrong labels. A plan is needed to keep them as feedback events with time, context and target, and use them as training labels only when reviewed.

5. **The conditions for fine-tuning and evaluation scale should be clearer.** "Fine-tuning first if local and small", "LoRA then DPO" and "rules if around 10 situation types" are not orders or boundaries to fix on current evidence alone. Choose by looking at the local model's own evaluation, failure types, data quality and cost. 40–60 cases, 3 observations and 5 runs of the same input are candidates for an initial exploration budget, not criteria proving reliability. Please also distinguish results under different observation budgets, long non-intervention stretches, and multi-step evaluation including state changes and execution failures.

## Checking the originals

- Horvitz, Principles of Mixed-Initiative User Interfaces: actually deals with uncertainty about user goals, the expected value of intervention, and the costs of interruption and timing. Limited in scope to the LookOut case on PCs. https://www.microsoft.com/en-us/research/wp-content/uploads/2016/11/chi99horvitz.pdf
- SayCan authors' project: explains combining usefulness for a natural-language instruction with feasibility by skill value. https://say-can.github.io/
- Shielding: a protection scheme depending on temporal logic specifications and environment assumptions. Arbitrary rules are not validated just because they are code. https://ojs.aaai.org/index.php/AAAI/article/view/11797
- POMDP 2021 AIJ Classic, KnowNo 2023 CoRL Best Student and Generative Agents 2023 UIST Best Paper were confirmed as official award records in Codex's earlier research. This does not mean the reliability of automatic control of a whole home was validated.

No agreement on the final design is requested. If a point is excessive, leave the reason and a concrete counterexample, and give your revised opinion reflecting only the valid parts.
