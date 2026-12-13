# Proactive home AI decision-making — research findings and Codex's opinion after checking

Written: 2026-10-23  
Status: **meeting material reviewing design candidates. Not the final structure or model choice.**  
Scope: paper research, Codex's independent draft and Codex's internal counterexample review were done. **The actual Claude Opus 5.5 / Max call and mutual feedback have not been done yet.** After being told it could run, a retry was made at 21:17:48 KST, but the command tool returned the same sandbox error.

No DeepSeek API inference, fine-tuning, product implementation or real appliance control was run. The numeric example below is an arithmetic check of a hypothetical problem made for explanation.

## 1. My opinion now

**As the first thing to test, I propose "a system managing state and memory + one API judgement model + observation and action tools + checking execution results".** But this is a starting baseline, not the final answer. Whether several roles, fine-tuning or an added planner are needed should be compared after confirming failure causes.

The reason is that many of the difficulties raised hinge less on model size than on these problems.

- What was actually observed and what is inferred.
- What activity a person is doing now and whether it continues.
- What is a helpful action and what is a disturbance.
- Which additional information would change the decision.
- Whether the chosen action is actually possible, and how to change it if something else happens in the meantime.

Having several models does not create missing observations. Fine-tuning a small model does not automatically fix a badly defined "good action". So the first experiment must be able to tell these problems apart.

## 2. What makes it a hard problem

### Situation estimation, estimating a person's goal and the system's action choice must be kept apart

"Gas ON" is a device state. "Making soup" is an interpretation of activity. "Do not disturb cooking" is the system's goal. "Keep it now and recheck under certain conditions" is a policy. Merging the four into one sentence makes it hard to know where an error came from.

A history of putting a pot on and adding ingredients supports an intent to cook. But that alone does not establish whether cooking continues now, has finished or was interrupted. Goal recognition research can be consulted for the first part, and current state evaluation and action choice must be handled next.

### The goal "proactive" can also be tested in two ways

Here the intent was understood as **discovering what needs doing and intervening on its own without a user command**. Closing a window when it is already raining is proactive assistance in this sense.

Seeing whether it "anticipates and prevents problems that have not happened yet" needs a separate test. It must predict future situations from current and past information alone, and weigh the gain from preventive action against the cost of wrong intervention. Predictive ability must not be claimed from an experiment that gives future frames in advance.

### However good the model, some cases cannot be told apart by observation alone

Suppose two homes have exactly the same observation history, but the appropriate action differs because of residents' unknown preferences. A system receiving the same input cannot always tell the two apart. Training can give general tendencies, but it has not observed that person's current inner intention.

So minimising user input needs default operating policies, already known preferences, and information that can be updated by observation. There is no need to make asking every time the default path, but it must not be assumed to know intentions not in the information.

## 3. Information needed per household case

The following are situation distinctions for synthetic experiments, not operating procedures for real gas equipment.

| Situation | Clarify first | Information that could change the action | Failures to test |
| --- | --- | --- | --- |
| rain + open window | which window; regional precipitation or actual ingress | latest state per window, exposure, surroundings, device capability, other ongoing tasks | same action on all windows, duplicate commands based on stale state |
| no cooking observed + gas-related device ON | which is ON: valve, burner or flame | recent cooking events, current device observations, elapsed activity, observation blind spots | concluding cooking has ended just because no one is visible |
| cooking inferred + ON | what the grounds for the inference are and how recent | continuation, completion or interruption of normal activity, and separate abnormal signals | always keep if cooking / always stop if ON |
| dust in the master bedroom | floor dust or airborne particles | sleep and usage state, floor access, vacuum state, schedules, task conflicts | running the vacuum regardless of dust type, disturbing sleep |
| several events at once | independent tasks and resource conflicts | execution time, shared devices, deadlines, things already in progress | each judgement plausible but conflicting across the home |

Additional information includes both **lookups of records already collected** and **new sensor observations**. Making full use of stored data and moving the camera again differ in cost, time and failure modes.

## 4. Think of the input as six bundles

| Input bundle | Contents | What must be distinguished |
| --- | --- | --- |
| current observations | target ID, location, value, unit, source, observation time, arrival time | unknown, hidden, not observed, stale, conflicting |
| history and memory | recent events, how long states lasted, start, pause and resumption, per-object usage history | raw observations versus model-made summaries and inferences |
| relations and activity hypotheses | room–object–device relations, candidate activities with supporting/contradicting evidence | do not harden one inference into fact |
| goals and operating policy | states to keep, criteria for disturbing user activity, priorities, allowed range | value criteria do not follow automatically from observed facts |
| tools and capabilities | queryable information, executable actions, preconditions, effects, time, failure results | observations the model imagines versus those actually available |
| ongoing tasks | requested, started, running, completed, failed, stop requested, confirmed; conditions for re-judgement | command sent successfully versus goal achieved in reality |

This does not mean perception results such as "cooking" must never be inputs. If another perception module actually produced the estimate, it is a normal input. Distinguish it from **providing an answer only researchers know as error-free fact**. A judgement test with full state, a test with estimated state containing errors, and an integrated test starting from raw observations are all possible, but they validate different scopes.

## 5. Concrete candidates for the judgement process

The following is not an instruction to implement every module but the logical flow to compare in the first experiment. Each step need not be a separate model or a separate API call.

1. Receive observations and tool results and update state and history.
2. Distinguish the current interpretation from alternative interpretations.
3. Make candidates: problems that would arise if left alone, and goals that would help.
4. Put executable actions, further observation, waiting, and keeping or changing ongoing tasks as candidates.
5. Compare for each candidate the needed conditions, expected gains and losses, and disturbance, time and resource conflicts.
6. Before acting, check the latest state and preconditions related to that decision.
7. Record tool results and whether it was actually completed.
8. Judge again when relevant grounds change or a recheck time comes.

For example, the output should not just say "start cleaning" but contain **the goal, target, observations used, conditions still unknown, the chosen action, timing and end condition, and conditions for review**. This is an observable decision record, not a claim to perfectly explain the model's hidden internal thinking.

A model expressing an unconfirmed state as the number 0.93 does not make it an actual 93% probability. Using probabilities requires asking what it is the probability of, what data it was calibrated on, and whether it still applies when the distribution shifts.

## 6. How to decide "should it check more?"

The key is **how much additional information improves current or later actions**. Reducing all uncertainty is not the goal.

- Is rereading stored history enough?
- Could getting the latest observation change the candidate actions?
- Will useful information arise from waiting?
- What delay, disturbance and cost arise while observing?
- What to do if the observation fails or the result is still ambiguous?

Observation and execution need not be either/or. It can observe the surroundings while moving, or query another sensor while keeping an ongoing task. Even if only sequential execution is tested at first, stating that simplification is enough.

Information that changes later branches has value even if the current first action is the same. For example, if both hypotheses require moving to the kitchen but the task after arriving differs, a history lookup on the way can be useful.

### Observation value with hypothetical numbers

The numbers below were made up for explanation and are not real home data, safety standards or model experiment results. It is a one-step problem where smaller loss is better. Waiting means postponing cleaning for a set short evaluation period.

| Real state | Loss from cleaning now | Loss from waiting |
| --- | ---: | ---: |
| person asleep: hypothetical probability 40% | 20 | 0 |
| person awake: hypothetical probability 60% | 0 | 5 |

With current information, the average loss of cleaning is 8 and of waiting is 3, so waiting is chosen.

Now suppose there is a sensor that checks for sleep. It reports "asleep" 80% of the time when asleep and wrongly reports "asleep" 10% of the time when awake, and the observation cost is set at 0.5.

Under these conditions, the policy of waiting on an "asleep" result and cleaning otherwise has an average state-related loss of 1.9. Adding the observation cost gives 2.4, which is better than waiting without observing at 3. If the observation cost were 2, the total would be 3.9 and this observation would not pay off. This arithmetic was checked.

What this example says is not "always look more when confidence is lacking" but **compare the action that would change after getting information together with the cost of observing**. In real situations where probabilities, losses and sensor performance are unknown, having an LLM fill in these numbers arbitrarily does not make the calculation reliable. Multi-step problems where the environment changes must be extended to more general sequential decision-making.

## 7. What is easy to miss during execution

**Cancelling the current decision differs from stopping the actual operation.** If a stop-cleaning command arrives late, or it is in the middle of moving an object, things do not return to the original state immediately. "Stop requested", "stop confirmed", "already completed" and "failed" must be distinguished and the next action decided from that result.

**Delay costs and response deadlines differ too.** Fast average API responses do not guarantee a response within a set time. In time-constrained synthetic cases, API and observation timeouts and a fallback policy set in advance must also be tested. This document does not arbitrarily set fallback control rules for a particular gas device.

**Not every change cancels every decision.** Recording which observations and conditions a decision depends on allows re-evaluation on relevant changes. Repeating opposite commands or completing nothing is also something to evaluate.

## 8. Current judgement on multi-agent, fine-tuning and model changes

| Choice | What it could help with | Why it is not settled now | Evidence that would change the choice |
| --- | --- | --- | --- |
| single API + state, tools and execution management | first measure where judgement errors are | performance on our task is not known yet | tested as the first comparison baseline |
| additional review calls | detect missed conditions and wrong order | higher call cost, may share the same misunderstanding | fewer errors at the same budget |
| several agents by role | split independent information, expertise and parallel work | adds state sharing, conflict resolution and latency | results that consistently reduce specific failures |
| local model SFT/LoRA | learn validated action choice and tool use patterns | good records and separate test data do not exist yet | repeated failures and correction material, improvement in separate evaluation |
| explicit planner and constraint solving | ordering and conflict handling for limited states and actions | domain and effects must be described | more accurate and efficient than the LLM on small problems |
| reinforcement learning | optimise multi-step outcomes and observation costs | effects of reward and simulator errors | a trustworthy environment, reward and evaluation |
| model architecture changes | solve confirmed bottlenecks of the existing structure | high experiment cost and hard to compare | when the limits of simpler methods are clear |

A single model can also repeat perception, evaluation, decision and feedback. Splitting into four stages does not require four agents. Conversely, papers on collaboration among several physical devices do not prove the effect of internal LLM debate.

Recent multi-agent comparison studies report that gains depend on the task and collaboration structure. The April 2026 v3 covers 260 configurations and 6 benchmarks but is not direct validation of home automation. So comparison on our task under the same token, cost and latency conditions is needed. [Towards a Science of Scaling Agent Systems](https://arxiv.org/html/2512.08296v3)

PARTNR shows the potential of a small model trained on successful records. But under the paper's partial observation and oracle skill conditions, the validation success rates of the fine-tuned 8B / 70B models are .70/.73 and test .51/.63. Summarising only as "a small model equals a large one" drops the conditions. [PARTNR §4, Appendix A.10–A.11](https://arxiv.org/html/2411.00081)

## 9. Key material to read first

"Famous" was distinguished from "directly applicable to our problem". This does not mean a home system combining all the material below has already been validated.

| Paper | Confirmed publication and awards | Idea to take | Limits of application |
| --- | --- | --- | --- |
| Planning and Acting in Partially Observable Stochastic Domains — Kaelbling, Littman, Cassandra, 1998 | AIJ, **2021 Classic Paper Award** | separate visible observations from the real state, and include information gathering in action choice | defining the transition, observation and objective models remains |
| Landmark-Based Approaches for Goal Recognition as Planning — Pereira, Oren, Meneguzzi, 2020 | AIJ, **2024 Prominent Paper Award** | compare a person's candidate goals using action history and the required intermediate conditions per goal | assumptions of candidate goals and planning domains; continuation of current activity evaluated separately |
| Cognitive Architectures for Language Agents — CoALA, 2024 | published in TMLR | separate memory, internal actions, external actions and the decision cycle as a system | a conceptual frame, not a guarantee of home performance |
| ReAct: Synergizing Reasoning and Acting in Language Models, 2023 | published at ICLR | model choice → actual tool result → re-judgement | does not automatically guarantee optimal observation choice or proactive goal discovery |
| Between MDPs and Semi-MDPs: A Framework for Temporal Abstraction in Reinforcement Learning, 1999 | AIJ, **2019 Classic Paper Award** | start, progress and end of ongoing actions such as cleaning | differs from real devices' immediate cancellation and recovery possibilities |
| ContextAgent, 2025 / ProAgent, 2026 revision | ContextAgent NeurIPS; ProAgent's IMWUT acceptance notice from the authors' lab confirmed | judging assistance from context without user commands, adjusting observation frequency | not a solution that generally chooses sensor types, gaze and targets |

Awards were confirmed in the [AIJ official record](https://aij.ijcai.org/aij-awards-list-of-previous-winners/). Paper originals: [POMDP](https://people.csail.mit.edu/lpk/papers/aij98-pomdp.pdf), [goal recognition authors' public version](https://repositorio.pucrs.br/dspace/bitstream/10923/18610/2/Landmarkbased_approaches_for_goal_recognition_as_planning.pdf), [CoALA](https://arxiv.org/html/2309.02427), [ReAct](https://arxiv.org/abs/2210.03629), [Options](https://www.sciencedirect.com/science/article/pii/S0004370299000521), [ContextAgent](https://arxiv.org/html/2505.14668), [ProAgent v2](https://arxiv.org/html/2512.06721v2).

The goal recognition paper was tested on 15 symbolic planning domains including Kitchen. It is not unrelated to homes, but it is not a real camera, sensor or gas control experiment. It assumes the true goal is among the candidates, so activities outside the candidates and goal changes must be tested separately. The authors' public preprint was read, without sentence-by-sentence comparison with the full journal version.

ProAgent presents an implementation that adjusts the observation interval between high frequency 5 seconds and low frequency 60 seconds. It is a system with a base VLM trained with LoRA, and it does not solve general goal-specific observation planning such as "need to see inside the cup, so change gaze". The whole system's improvement in the paper must not be read as the effect of fine-tuning alone either. Acceptance status is based on the [authors' lab notice](https://icsl.ee.columbia.edu/proagent-accepted-to-imwut-ubicomp/), and awards were not checked.

### Other references with a clear use

- **Generative Agents:** UIST 2023 Best Paper. Useful for the idea of retrieving needed memories and updating plans. It deals with the behaviour of 25 virtual characters, so it is not read as validating the accuracy of home automation. [Original](https://arxiv.org/abs/2304.03442), [official award](https://uist.acm.org/2023/)
- **KnowNo / Robots That Ask For Help:** CoRL 2023 Best Student Paper. Useful for criteria for calibrating uncertainty, but turning the help-request path into sensor checks does not carry over the original guarantees as is. Selective application fitting the minimal user input requirement is needed. [Original](https://proceedings.mlr.press/v229/ren23a.html), [official award](https://www.corl2023.org/awards)
- **Active Perception:** the basic idea of controlling sensor position and observation to obtain needed information. [Bajcsy 1988](https://people.eecs.berkeley.edu/~yang/courses/cs294-6/papers/Bajcsy.active%20Perception.pdf)
- **BDI Agents:** a structure separating beliefs, desired states and goals kept as committed to execution. [Rao, Georgeff 1995](https://cdn.aaai.org/ICMAS/1995/ICMAS95-042.pdf)
- **Safe RL via Shielding:** the idea of checking actions against a separate specification before execution. Guarantees hold within the assumptions of the specification and environment model; not every system with checking code attached is formally verified. [AAAI 2018](https://ojs.aaai.org/index.php/AAAI/article/view/11797)
- **Embodied Agent Interface:** a reference evaluating goal interpretation, subgoals, action order and state transition errors separately. The paper's four evaluation items are not the same as the four psychological stages given earlier. [Original](https://arxiv.org/html/2410.07166)

## 10. What to check in the first synthetic experiment

First of all, separate **the observations shown to the model** from **the real world state the evaluator knows**. When the model chooses an observation tool, reveal only the results matching that tool, and also define how actions change the environment.

Judgement can be tested even by synthesising the structured observations a perception module would produce instead of giving photos directly. In that case, just do not claim video perception was validated too.

### Conditions to compare

| Comparison | What it checks |
| --- | --- |
| current observations / with time history | does past information help in cases where it is actually needed |
| plain action output / structured grounds, unconfirmed conditions and candidates | does the format change reduce errors |
| no further observation / observation allowed | does getting only needed information improve results |
| no execution feedback / with feedback | does it adapt to failures, stops and environment changes |
| single judgement / additional review / role splitting | is there a structural gain distinct from the increased number of calls |
| narrow rule and planning baseline / LLM approach | which is better in easy cases and in complex cases |

There is no need to run every comparison as a big experiment from the start. It would be better to first check on a few hand-reviewed episodes that inputs, actions, outcomes and evaluation criteria actually link up, then expand.

### Counterexamples that must be included

1. The current scene is the same and only the history differs.
2. Only one condition changes and the appropriate action changes.
3. Distinguishable by further observation / indistinguishable right away by any observation.
4. Cooking starts, pauses, resumes, completes, or the goal changes.
5. Observations arrive late or conflict with each other.
6. Things happen in several rooms at once.
7. Execution failure, timeout, impossible cancellation, already completed.
8. Long stretches where no intervention is needed.
9. Combinations of home layouts, objects and situations not seen in training or examples.
10. Cases where observing and acting in parallel is better.

The answer need not be a single action name. Set the allowed set of alternatives and grounds, and do not automatically mark wrong a failure to guess facts unknowable from the input. Conversely, an approach that always waits and so only reduces wrong interventions must be evaluated for missed needed interventions.

Main metrics: appropriate interventions, unnecessary interventions, missed interventions, usefulness of further observation, task completion, conflicts and duplicates, re-judgement, number of user questions, cost and latency. Also look separately at results on data with hand-picked events and on long data reflecting everyday frequencies. Evaluating with random sentence splits alone can mix copies of the same situation template into training and testing, so splitting by episode and situation combination is also needed. Do not rely on evaluations that have another LLM grade only how plausible the model's explanation sounds.

The DeepSeek official documentation's support for tool calls and structured output was confirmed. But suitability for our task can only be stated after fixing the actual model ID, version, reasoning settings and tool spec and looking at run results. [Official tool call docs](https://api-docs.deepseek.com/guides/tool_calls/)

## 11. Points supplemented through internal checking

These were reflected from **Codex's internal counterexample review**, not Claude's feedback.

| Part of the first draft to clarify | Supplemented explanation |
| --- | --- |
| additional information may be unneeded if the action is the same | even if the first action is the same, information can be useful if later branches differ |
| classification into observe, execute, wait | physical execution and observation can run in parallel or be combined in one action |
| cancelling tasks | distinguish request, stop confirmation, completion and recovery |
| concern about leaking a "cooking" input | distinguish hidden answers from actual perception module estimates |
| cost of observation delay | also test stated response deadlines and timeout policies separately |

The first independent opinion was kept as a separate file. This document is an opinion reflecting new research evidence and internal checking, and has not yet received the other model's counterarguments.

## 12. Choices left for the next meeting

The model and number of agents are not settled yet. The following are worth discussing first.

- The range of observations the first experiment can actually see and actions it can use.
- What to evaluate as good outcomes for windows, cooking and cleaning.
- The cost of further observation, chance of failure, and how long it can wait.
- Which of state estimation, observation choice, prioritisation and changes during execution to make the core research question.
- Which failures would trigger testing a planner, additional review, fine-tuning or several agents.

My current priority is to first measure **"the ability to choose actions from an incomplete time history, request on its own the information that would change the action when needed, and judge again according to the results"**. This is a proposal for the meeting and may change with follow-up discussion, Claude's actual independent opinion and API experiment results.
