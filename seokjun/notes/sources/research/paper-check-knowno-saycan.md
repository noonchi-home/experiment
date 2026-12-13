# KnowNo · SayCan source check memo

Checked: 2026-10-23. For checking the sources of the final explainer. Facts from the originals are kept separate from ideas for applying them to the project. Synthetic data and API experiments have not been run yet.

## KnowNo

- Full title: Robots That Ask For Help: Uncertainty Alignment for Large Language Model Planners. CoRL 2023; [official bibliography](https://proceedings.mlr.press/v229/ren23a.html), [original PDF](https://proceedings.mlr.press/v229/ren23a/ren23a.pdf), [authors' project](https://robot-help.github.io/).
- **Method**: text of the observation and instruction → four LLM action candidates + "another answer outside the list" → next-token likelihood per option letter → a threshold set on separate calibration data with known answers → a prediction set. The trained LLM itself does not need fine-tuning. It is not simply asking "how confident, out of 10?". [Authors' Approach](https://robot-help.github.io/), [§2, PDF p3](https://proceedings.mlr.press/v229/ren23a/ren23a.pdf#page=3).
- **Handling the set**: if only one executable candidate remains, choose it. If non-singleton, ask for help; the human picks the answer if it is in the set and stops otherwise. So an empty set is not a single candidate either and gives no ground to act. For "an answer outside the list", the human supplies the concrete action (footnote 2). [§3.2, PDF p4–5](https://proceedings.mlr.press/v229/ren23a/ren23a.pdf#page=4).
- **Conditions of the guarantee**: calibration and test scenarios are drawn from the same distribution and the human helps correctly. It also assumes an accurate text representation from perception and low-level execution success. It is a distributional probability guarantee that the answer is in the set, not a promise of being right every time. Optimality of the average set size has the extra condition that the scores model true conditional probabilities. [§3.1–3.3, p4–5](https://proceedings.mlr.press/v229/ren23a/ren23a.pdf#page=4), [§6, p8](https://proceedings.mlr.press/v229/ren23a/ren23a.pdf#page=8).
- **Multi-step**: calibration in units of whole time-ordered data; tests use only the present and past. Steps are not treated as independent samples to repeat the single-step guarantee. [§3.3, PDF p5](https://proceedings.mlr.press/v229/ren23a/ren23a.pdf#page=5).
- **Numbers**: 50 runs of sorting food models on a real UR5. KnowNo / Simple Set planning success both 76%; real task success 74% / 72%; help per step 58% / 72%, help per episode 92% / 100%. So the per-step difference is **14 points**. These results include human help. [§4.2 · Table 1, PDF p7](https://proceedings.mlr.press/v229/ren23a/ren23a.pdf#page=7).

### Interpretation and proposals for our experiment (not paper results)

- First, we can evaluate whether ASK or OBSERVE is chosen in ambiguous states. This is a design idea taken from KnowNo and must not be called a CP implementation or a reproduction of its statistical guarantee.
- Whether the API we want to use exposes the needed option scores, and whether a fixed candidate and score extraction procedure can be built, must be checked separately. Self-reported confidence=0.9 is not automatically a calibrated success probability.
- Synthetic data also needs separate scenarios for calibration and test. Mixing different frames of the same scenario into both sets risks leakage.
- If the setting is that any cup may be tidied, there need not be a single right answer. Conversely, when the person's hidden taste differs, do not force answer uniqueness onto what cannot be known from observation.
- The concrete handling of an empty set, only "an answer outside the list" remaining, and error responses (ask again / hold) must be stated as project policy. The paper does not explain the implementation branches for a singleton E in enough detail, so do not write "if one remains, always physically execute, whatever kind it is".

## SayCan

- Full title: Do As I Can, Not As I Say: Grounding Language in Robotic Affordances. CoRL 2022, published by PMLR 2023. [Official bibliography](https://proceedings.mlr.press/v205/ichter23a.html), [original HTML v2](https://arxiv.org/html/2204.01691v2), [authors' project](https://say-can.github.io/). The PMLR PDF would not open due to a web size limit, so the method, experiments and limits were checked in arXiv v2 of the same paper.
- **Method**: input is the user's goal and a list of prepared robot skills. Each skill's fit to the goal (LLM language score) is multiplied by its chance of executing successfully in the current state (affordance / value function), and the top candidate is executed. Previous choices are recorded and it repeats from the current state, ending at done. [§3 · Algorithm 1](https://arxiv.org/html/2204.01691v2), [authors' Approach](https://say-can.github.io/).
- **Scope of learning**: it is not a structure completed just by downloading a high-level language model. The experiments' low-level skills used BC/RL, and affordance used a TD-learned value function. There is a condition that execution ability and score models are already prepared. [§4](https://arxiv.org/html/2204.01691v2).
- **Experiments**: PaLM 540B and a mobile robot, 101 instructions in 7 categories. Mock kitchen planning 84%, execution 74%; real office kitchen planning 81%, execution 60%. Each is over all instructions; 74% is not a share of the successful 84% of plans. Each metric counts as success when at least 2 of 3 raters agree. [§5–5.1 · Tables 1–2](https://arxiv.org/html/2204.01691v2).
- **Comparison**: No VF, without affordance, had 67% planning success; Generative, mapping generated text to skills, 74%. These must not be mixed with execution rates. [Table 2](https://arxiv.org/html/2204.01691v2).
- **Limits**: skill variety and performance are the bottleneck, and it inherits LLM errors. Feedback enters through the current value function, so execution failures may not be reflected enough. §5.2 links Inner Monologue directly as a follow-up extension. [§5.2 · §8](https://arxiv.org/html/2204.01691v2).

### Interpretation and proposals for our experiment (not paper results)

- We can take the idea of judging separately "is tidying the cup appropriate" and "can this cup be moved to the dishwasher now".
- When showing fit × feasibility with example numbers, always mark them as made-up scores for explanation. Having an API write two scores does not reproduce learned affordance.
- For now, a simple rule checking execution preconditions from the device states, cup position and reachability in the synthetic JSON can be combined with the model's goal choice. This is application design.
- An EXECUTE judged by the current model is an execution candidate passed to Task 3. If the state changes, such as the cup being picked up again, it must be invalidated by Task 3's latest-state check.
- SayCan is research on executing a given goal. Do not describe it as having solved whether to make a goal proactively or whether to ask the user.

## Writing cautions

- The given "perceive → evaluate → decide → act and feedback" is a mapping frame for explanation. There is no claim that these two papers implement human psychology as is.
- Keep the evidence summary separate from the cup example. Instead of long translations of the originals' details, quote and summarise the key points briefly, and develop the implications for the project's examples and limits as our own explanation.
- Numbers in the text are results for that year, environment and model. Do not generalise them to the success rates of all current models or to expected success rates for our experiment.
