# Codex independent opinion — action decision-making for a proactive home AI

Written: 2026-10-23  
Status: **independent draft written before receiving Claude's opinion. Not a settled final design.**  
Checking: papers, official award material and API documents were researched. No actual DeepSeek inference, training or appliance control experiments were done.

## 1. The nature of the problem as I judge it

This task is broader than "a classifier that outputs an action name fitting the observed situation". It is **sequential decision-making that estimates the current situation from incomplete observations, discovers what to do first, compares further observation with actual action, and manages the priorities and execution results of several tasks**.

There is plenty of research dealing with this. Important starting points are not only recent LLM papers but research on POMDPs, active perception, temporal action abstraction and goal management. In particular, the representative POMDP paper and the options paper won the 2021 and 2019 AIJ Classic Paper Awards respectively. [AIJ official award record](https://aij.ijcai.org/aij-awards-list-of-previous-winners/)

My primary proposal is to make **explicitly managed state and memory + one API judge + observation/execution tools + execution management** the first comparison target. Multi-agent setups and fine-tuning are not ruled out. Which error is the bottleneck must be confirmed, and then the gain from adding them measured. This priority is my design proposal, not a result in which papers validated our whole home system as is.

## 2. The core difficulties the examples reveal

| Situation | Easy assumption to fall into | Information that actually must be distinguished | Possible direction of judgement |
| --- | --- | --- | --- |
| raining and a window is open | always close every window | which window, whether rain gets in or things are exposed, observation time, whether it can be opened or closed, conflicts with other goals | act on windows where conditions suffice, needed observations, wait |
| gas-related device ON, no cooking activity observed | no one visible = not cooking | meaning of valve, burner and flame, cooking utensils, recent activity, elapsed time, device state | distinguish normal cooking from possible neglect, obtain needed information, apply the given device policy |
| cooking and gas ON | turn off just from ON / always keep while cooking | evidence of normal cooking, progress, abnormal signals, reliability of observations | keep normal activity, watch for state changes, judge separately if abnormal |
| lots of dust in the master bedroom | dust = robot vacuum immediately | floor dust or airborne particles, whether someone is sleeping, floor condition and accessibility, vacuum state | clean, adjust timing, a different kind of response, further observation |

This table is a proposal for state distinctions in synthetic experiments, not a control procedure for real gas equipment. "Cooking" is itself the result of interpreting observations. Putting it into the input as an answer from the start means a person has already made the important judgement.

Three difficulties are especially large.

1. **Some situations cannot be told apart by observation alone.** Even if the current photo is the same, the right action differs if past events differ. If even the history is the same and only hidden intent differs, there are cases where observation alone cannot narrow the answer to one.
2. **A useful action can obstruct another goal.** Cleaning is needed but can disturb sleep. Several goals can be linked, as with windows, ventilation and indoor environment.
3. **The home changes even during judgement.** The user returns, device states change, tasks have already started. The whole system is hard to evaluate by the accuracy of single responses alone.

## 3. What information to give the judge

There is no need to fix first on an implementation that "sends all possible data every time in a long prompt". Separate information to store from information to retrieve for this decision.

### Observation records

Attach to each record the target ID, place, measured value and unit, observation time, arrival time, source, and whether it was observable. If there is confidence measured by the sensor, keep it too, but separate it from confidence written by a language model.

Example: a window contact sensor measures open; a camera observes water drops around a particular window; a weather service reports precipitation for an area. The three are not copies of the same fact. Make sure duplicate records from the same sensor are not counted as several independent pieces of evidence to inflate confidence.

### State and relations

Manage relations home → room → furniture and devices → objects, objects' location, ownership and usage relations, and current device states. There is no need to install a graph database. Starting with JSON is fine as long as relations are explicit.

Distinguish "observed", "not observed", "unknown because hidden", "current state unknown because old", and "observations conflict".

### Time and activity

Store the order of recent events, how long states lasted, the start, pause and resumption of activities, and repeated usage patterns. Do not compress "the person stepped out of the kitchen briefly" and "no activity for a long time after cooking ended" into the same state.

There is no need to attach exact probabilities to every activity from the start. It can begin by structuring confirmed facts, possible interpretations, supporting and contradicting evidence, and unconfirmed conditions. This does not mean formal Bayesian probability estimation has been implemented.

### Goals, policies and capabilities

What counts as a "good outcome" is not determined automatically from the home state alone. The goals the system maintains, conditions for reducing disturbance, priorities and allowed device actions are needed. There is no need to ask the user in each situation; they can be provided through system policy and settings and records already obtained.

Also input observation and action lists and preconditions, so it does not demand information sensors cannot actually provide or choose actions devices cannot do.

### Ongoing tasks and results

Manage active goals, execution requests, running/completed/failed/cancelled, the evidence used for that judgement, and conditions for re-judgement. Distinguish "command sent successfully" from "goal achieved in reality".

As an explanatory frame treating memory modules and action selection at the system level, CoALA is especially direct. CoALA organises memory, internal and external actions, and the cycle of candidate proposal, evaluation, selection and execution. It is a conceptual framework, not research proving home automation performance. [CoALA §4, TMLR 2024](https://arxiv.org/html/2309.02427#S4)

## 4. How to make the internal decision concrete

The following is a hypothesis for initial experiments. Each box need not be a different LLM.

```text
new observation · meaningful event · re-evaluation time
             ↓
update current facts · history · ongoing tasks
             ↓
problems that would arise if left alone now / candidate goals that would help
             ↓
candidate actions and needed preconditions
             ↓
compare execute / observe more / wait / keep, change or cancel a task
             ↓
check execution conditions · freshness · conflicts
             ↓
run tools and record results
             └──── update state, then next judgement
```

The output I consider most important here is not a single action name but the following **decision contract**.

- Which candidate goals were considered and why.
- Which observations were used as grounds.
- Which unconfirmed conditions could change the decision.
- What action is chosen now, and its target, timing and end condition.
- What change would invalidate or trigger review of this decision.

Candidate comparison separates "is it allowed" from "is it good to do". Actions whose preconditions do not hold are excluded, and the remaining actions are compared on fit to the goal, loss from delay, disturbing user activity and resource cost. Just because an LLM was made to write a 0–1 score, the score is not interpreted as a calibrated probability of success.

Pre-execution checks can be done in separate code, but having been written in code does not make the content right. The checks' scope, assumptions and omissions must be tested. The idea of checking a learning system's actions in a separate execution layer connects to shielding, but formal guarantees hold only within the conditions of the specification and environment model. [Safe Reinforcement Learning via Shielding, AAAI 2018](https://ojs.aaai.org/index.php/AAAI/article/view/11797)

## 5. The key to deciding "should it look more?"

A policy of always observing more whenever information is lacking may not be good. The important question is **whether knowing that information could change the best action**.

For example, when deciding whether to clean, whether the floor can be cleaned matters, but finding out the colour of an unrelated object more precisely helps little. Conversely, if the same action is reasonable under every currently possible interpretation, there is no need to remove all uncertainty.

Further information needed for judgement is compared in three kinds.

1. **Retrieving already stored information:** searching recent activity, device history, past events.
2. **Getting new observations:** camera direction, sensor queries, rechecking the current state.
3. **Looking again after some time:** cases where no information arises now but the next event helps tell things apart.

An observation request needs the target, the attribute to check, possible results, the decision that would change per result, and time and count limits. Do not assume that asking the same sensor the same question repeatedly produces an answer.

In a narrow synthetic world, the following formula can be used as a computational baseline.

```text
net value of an observation
= average value when choosing the best action for each result after observing
  - value of the best action now
  - cost of observing
  - loss caused by the delay
```

This is a one-step approximation close to a static environment. If the environment changes during observation or several steps follow, a more general sequential model is needed. A POMDP is the representative framework for choosing actions considering a belief state over the observation history and future observations. [Kaelbling, Littman, Cassandra 1998, §3–4](https://people.csail.mit.edu/lpk/papers/aij98-pomdp.pdf)

In the first API experiment there is no need to solve this formula exactly for the whole home. Instead, check whether the model consistently proposes "missing condition → possible observation → action that would differ by result", and compare with explicit calculation on small synthetic problems. Confirmation from the user is not made the default path.

## 6. Handling several things at once

Judging the window, kitchen and master bedroom well each on its own does not guarantee acting well across the whole home. At least the following need separate comparison.

- Which of several candidates to execute first.
- Whether they can run at the same time, and whether devices, spaces or goals conflict.
- Whether to continue, pause or cancel an ongoing task.
- Which grounds of an existing decision a new observation breaks.
- Whether it sends the same command twice or alternates opposite commands.

There is no need to cancel every decision whenever any home state changes slightly. Recording the targets and conditions a decision depends on and re-evaluating on relevant changes is a candidate approach.

Cleaning is not a one-moment action but an ongoing task. The idea of options, which treats it as an action unit with startable states, a policy while running and an end condition, helps. But the original research is a temporal abstraction framework for reinforcement learning; applying it to our execution management does not reproduce its learning algorithm. [Sutton, Precup, Singh 1999](https://www.sciencedirect.com/science/article/pii/S0004370299000521)

## 7. Which of multi-agent, fine-tuning or model changes is needed

On current evidence alone, it cannot be concluded that any one is necessary.

| Approach | Problem it addresses | What it cannot solve | Evidence to consider adopting |
| --- | --- | --- | --- |
| single API judge with state, memory and tools | measure the judgement process first and locate errors | cannot reveal facts not in the input | first baseline structure |
| additional review calls by the same model | detect omissions, conflicts and ordering errors in candidates | can share the same misunderstanding | actually reduces errors within a fixed cost |
| LLM agents in several roles | divide areas, expertise and observations that can be handled independently | shared state and final priority problems remain | net gain over the single structure at the same budget |
| local model SFT/LoRA | specialise repeated judgement, tool choice and output format | cannot fix wrong policies, labels or missing sensors | enough correction records, repeated failures in separate evaluation |
| simulation-based reinforcement learning | learn policies considering multi-step outcomes and observation costs | wrong reward or world model problems | a trustworthy simulator and explicit goals and failure evaluation |
| changing the model architecture itself | confirmed bottlenecks existing models and systems cannot solve | very high research and training cost | failure of simpler methods and empirical grounds for the alternative |

**Splitting modules and having several independent agents are different choices.** Even if perception, memory, judgement and execution management are split, the core judgement model can be one.

Recent comparison studies also report that multi-agent gains depend on task structure. The April 2026 revision compares 260 configurations across 6 benchmarks and analyses differences by parallel decomposition and sequential dependency. It does not directly test home judgement, so it is not generalised to "multi-agent is always good/bad". [Towards a Science of Scaling Agent Systems, v3](https://arxiv.org/html/2512.08296v3)

The potential of fine-tuning can be seen in PARTNR. But the validation result that a fine-tuned 8B is similar to 70B (.70/.73) must be distinguished from the test result (.51/.63). Training a small model on actually validated records is a candidate direction, but its effect on our synthetic home data is not yet confirmed. [PARTNR §4.2, Appendix A.10–A.11](https://arxiv.org/html/2411.00081)

## 8. What to separate in the first DeepSeek experiment

Current official documentation states that DeepSeek supports thinking mode, tool calls and JSON output. It is confirmed that these features can implement an observation request → tool result → re-judgement loop, but performance on our task has not been measured. The actual model ID, version, effort and tool spec at run time must be recorded. [Model docs](https://api-docs.deepseek.com/quick_start/pricing/), [Tool calls](https://api-docs.deepseek.com/guides/tool_calls/)

Rather than comparing every structure at once, separate the following.

1. **Current observations only / with history:** the effect of information from time.
2. **Direct action choice / structured state, candidates and unconfirmed conditions:** the effect of the judgement format.
3. **No further observation / observation allowed:** the effect of active observation.
4. **Execution results not reflected / reflected:** the effect of re-judgement.
5. **Single judgement / additional review / role splitting:** the effect of structure at the same token, cost and latency budget.

The observation "more modules gave better performance" alone cannot be called the effect of multi-agent. It must be separated from the effect of more model calls.

## 9. A badly designed synthetic experiment fails to test the hard judgements

In a synthetic environment, keep the real state only researchers know separate from the observations shown to the model. For example, whether cooking is actually happening may be on the answer side, while the API is given event and sensor records from which it can be inferred. An experiment that says "not cooking" from the start and asks whether to turn off is an easier problem.

Important evaluation cases:

- pairs where the current scene is the same but the history differs, so the choice must change.
- counterexamples changing only one condition: the dust is the same and only whether the person is asleep differs.
- cases indistinguishable with current information but distinguishable with a particular observation.
- cases hard to tell apart right away with any observation.
- several events happening at the same time.
- observation delays, duplicates, conflicts and gaps.
- execution failures, delays and mid-way state changes.
- long stretches where doing nothing is appropriate.

It is also important not to hint to the model at each event that "now do something". The judgement cycle must run even in states that need no help, to measure over-intervention.

When an observation is requested, synthetic information matching that request must actually be returned. Distinguish experiments that reveal future answers in order regardless of choice from experiments where information depends on actions.

Evaluation records not only action appropriateness but unnecessary interventions, missed needed interventions, valid further observations, handling completion and cancellation, duplicates and conflicts, and cost and latency together. Alternatives allowed by policy are put in the answer set, and failing to guess inner intentions unknowable from the input is not automatically marked wrong.

## 10. What to take from well-known papers

| Material to read first | Confirmed standing | Idea to bring to this task |
| --- | --- | --- |
| Planning and Acting in Partially Observable Stochastic Domains (1998) | 2021 AIJ Classic Paper Award | facts, uncertainty and observation history; integrating information gathering and action |
| Cognitive Architectures for Language Agents (CoALA, 2024) | published in TMLR | system structure of memory, internal/external actions, candidate proposal → evaluation → selection |
| ReAct (2023) | published at ICLR | repeating model judgement and actual observation tool results |
| Between MDPs and Semi-MDPs / Options (1999) | 2019 AIJ Classic Paper Award | starting, keeping, pausing and ending long-lasting actions |
| Generative Agents (2023) | UIST Best Paper | retrieving needed memories and updating plans |
| KnowNo (2023) | CoRL Best Student Paper | uncertainty calibration. Whether to adopt a structure centred on asking the user is separate in our case |
| ContextAgent (2025) | published at NeurIPS | a context structure for judging the need to intervene without a command |
| PARTNR (2025) | published at ICLR | home and object state representation, conditional results on collaboration and small-model training |

Award sources: [AIJ](https://aij.ijcai.org/aij-awards-list-of-previous-winners/), [UIST 2023](https://uist.acm.org/2023/), [CoRL 2023](https://www.corl2023.org/awards). Additional originals: [ReAct](https://arxiv.org/abs/2210.03629), [Generative Agents](https://arxiv.org/abs/2304.03442), [KnowNo](https://proceedings.mlr.press/v229/ren23a.html), [ContextAgent](https://arxiv.org/html/2505.14668).

Awards, conference publication, theoretical guarantees, improvement on a particular benchmark and long-term operation in real homes are different kinds of evidence. The first two are most worth reading first to understand the problem and the system, and the later papers supplement implementation and evaluation ideas.

## 11. Weaknesses of my opinion and conditions for change

- Starting with a single judge makes bottlenecks easy to find, but if many independent events arise quickly in several rooms or the model's context is insufficient, role splitting may be better.
- Structured state also leads to wrong decisions if perception results are wrong. Evaluation with perfect input and with imperfect input must be separated.
- In narrow problems, explicit planners and rules may be more accurate and cheaper. There is no need to replace that part just because an LLM is used.
- The work of "setting policies" is itself hard. How to resolve the conflict between minimising user input and meeting individual expectations, with which default policies and existing records, remains open.
- The whole combination I proposed has not been run yet. Adding up the successes of individual studies does not guarantee that the integrated system succeeds.

In the next meeting, it would be good to first make one episode concrete for each of windows, kitchen and cleaning — "given observation history → situation interpretation → further observation or action → feedback" — and start by discussing which information can actually be observed and which outcomes count as good judgement.
