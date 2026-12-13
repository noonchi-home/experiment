# Cup proactive action judgement design — personal research and design draft

| Item | Content |
| --- | --- |
| Written | 2026-10-23 |
| Project | Proactive Agentic Home |
| Target | Task 2 — situation-based goal and action judgement engine |
| Document type | personal research and design document. Not part of the four-member team's meeting minutes |
| Scope of record | discussion with Codex, paper research, and what was reflected from earlier Claude review |
| Status | research and design draft. Does not mean the team's final agreement or completed implementation |
| Runs | for the cup experiment in this discussion, no DeepSeek calls, local model training or robot control have been done yet |

## 1. Purpose of the discussion

Research **proactive decision making**: discovering the need for help in observed daily situations without waiting for the user's command. The first experiment targets a single cup, and also examines the ability to choose further observation when information needed for judgement is lacking.

The core question:

> Given the cup's usage history over time and the surrounding situation, can the AI decide whether to clear the cup now, leave it, or what to check further?

The earlier explanation "safety rules → interpretation → proposal → approval → feedback" was an outline splitting roles. This discussion made concrete, with the cup case, the inputs, inferences, action choices and evaluation methods needed inside each role. That whole layered structure was not settled.

## 2. Separating settled conditions from proposals

### 2.1 Stated conditions

| Condition | Content |
| --- | --- |
| research topic | proactive judgement that does not receive commands each time |
| burden on the user | avoid approaches that require entering information or answering questions each time |
| first target | the situation of judging whether to clear a cup |
| first data | all synthetic data |
| initial model use | plan to experiment using the DeepSeek API |
| judging additional information | want the AI to choose what to check further when information needed for the decision is lacking |
| final approach | decided through continued discussion. Local model, training and multi-agent structure currently unsettled |

### 2.2 Initial experiment directions proposed by Codex

The following are proposals to review, not specifications finally adopted.

- First test judgement with **time-stamped text and JSON** assuming results observed by sensors.
- Compare separately, with the same model, the effects of current state, time history, activity memory and further observation.
- Build the first baseline with model calls without separate fine-tuning, and judge whether to train after seeing repeated failures.
- It can start with a single model outputting structured situation assessment and next action.
- The model interprets meaning and chooses actions, and code handles observation management and execution condition checks.

### 2.3 Still to decide

| Open item | What is needed to decide |
| --- | --- |
| meaning of "clearing" | how far it includes: moving to a collection spot, moving to the sink, washing |
| scope of allowed help | how to handle cups with contents, other people's cups, cups likely to be reused |
| judging end of use | which observation combinations and label criteria to evaluate with |
| observation tools | synthetic tools actually provided, such as checking inside the cup or looking up records, and their return format |
| waiting and re-evaluation | on which events or time intervals to judge again, maximum number of observations |
| memory representation | which to compare among event history, similar cases, and per-activity-stage memory |
| final model | type, size and hardware of the local model and performance compared with the API |
| training and structural changes | whether SFT/LoRA, a dedicated intervention-timing model or multi-agent is needed |

## 3. Defining the judgement problem

The input is not just current observations but **the observation history so far, daily-life memory, the scope of allowed help, and possible actions**. The output is the next choice to carry out now.

```text
observations so far + past memory + role and constraints + action and observation tools
                         ↓
        assess usage stage, likelihood of reuse, unconfirmed information
                         ↓
           leave it / observe more / move the cup
                         ↓
            receive new observations and execution results and re-evaluate
```

The API itself does not continuously monitor the environment. The experiment program calls the model on new observations or at set times. An event-specific command such as "clear the cup now" is not provided then. **The time the model is called and the time the model actually chooses to intervene are different.** A call's result may be no intervention.

### 3.1 Separating observed facts from inferences

| Category | Example |
| --- | --- |
| observed fact | liquid visible inside the cup, the person puts the cup to their mouth, closes the laptop |
| value computed from observations | time since last drink, how long the same cup has been sitting |
| inference | likelihood the drink is finished, likelihood they stepped away briefly |
| criterion for help | whether helping tidy up after use has ended is allowed |
| decision | whether to leave it now, look more, or move it |

`The cup is empty` and `use of the cup is over` are not treated the same. The former is an observable object state; the latter often has to be inferred from context. Inputting `use ended=true` or `ok to clear=true` from the start can reveal the answer to the judgement being evaluated.

### 3.2 Candidate inputs for the cup experiment

| Input bundle | Candidate information | Role in judgement |
| --- | --- | --- |
| object | ID, location, contents, whether a person is holding it, observation time | the cup's current state and feasibility |
| time history | events and times of filling, drinking, putting down, moving | clues separating before use, in use, paused, ended |
| person and surrounding activity | presence, bringing a water bottle, continuing work, closing the laptop, leaving the room | clues of reuse or activity change |
| past memory | reuse and tidying records actually observed in similar situations | context about personal daily flow |
| observation quality | source, time, occlusion, unreadable, observation interrupted | separating unknown facts from stale facts |
| role and devices | scope of help, move destinations, supported actions, observation tools | the range of help that can be chosen |

The aim is not to put every home sensor in each time. The first experiment is built around information relevant to the cup judgement. Performance on synthetic text input is not interpreted as validating actual video recognition performance.

## 4. The judgement process in the cup case

The following is **an illustrative hypothetical case**. It is not an actual API response or a settled answer.

The provisional condition is "help moving an empty cup whose use has ended to a designated collection spot is allowed". Pouring out contents and washing are not included. Not moving a cup with contents is also a condition of this example, not settled as a rule for all homes.

| Event | Time | Observation |
| --- | --- | --- |
| E1 | 10:00 | a drink is poured into cup_07 |
| E2 | 10:10 | the person drinks from cup_07 |
| E3 | 10:12 | puts the cup down on the desk |
| E4 | 10:13 | closes the laptop, picks up a bag and leaves the room |
| E5 | 10:14 | the cup is still there and its inside is not visible |

1. **Organise observations:** link the same cup's events in time order. Do not arbitrarily fill in the contents as "empty".
2. **Interpret the situation:** consider together the hypothesis that the activity is over and the hypothesis that they stepped out briefly and may use it again.
3. **Check missing information:** the contents relate to the current move condition, but reuse intent is not resolved by checking inside alone.
4. **Next choice:** compare waiting with checking inside. Right after leaving the room, checking inside is not designated the only correct answer.
5. **Re-judge after observation:** even if empty, re-evaluate reuse. If the result is unreadable, keep the state unknown.
6. **Check after action:** confirm whether the simulated move was carried out and the subsequent state. Distinguish call success from actual state change.

A plan is considered to include in the model's judgement record the chosen action, the observation IDs used as grounds, competing hypotheses, unconfirmed information and the purpose of further checking. This explanation does not prove the model's internal thinking; it is a reviewable output record.

### 4.1 Criteria for choosing further observation

Further observation is evaluated by **whether later choices could differ depending on the result**, and whether the time, count and delay of observing are worth it.

- If under current conditions a cup with contents cannot be moved, checking inside can be useful.
- If the person is holding the cup so it cannot be moved right now, waiting may be more appropriate than checking inside.
- It must not repeatedly check the same information or keep trying to check intentions that observation cannot reveal.
- Asking the user whenever uncertain is not made the default behaviour.

### 4.2 Same current state, different time context

| Current observation | Different context | Judgement to test |
| --- | --- | --- |
| empty cup on the desk | just taken out and a drink is being prepared | does it avoid clearing a cup before use |
| empty cup on the desk | just drank and then brought a water bottle | does it reflect the reuse clue |
| empty cup on the desk | evidence of activity change and ending after use together | does it discover the allowed tidying opportunity |
| empty cup on the desk | no record of who used it when | does it recognise lack of grounds |

The table above is a proposal for building counterexamples. In cases where the model cannot tell the hidden answer apart by observation, a single action is not forced.

## 5. Roles of the model, code and memory

| Component | Responsibility proposed for the initial experiment |
| --- | --- |
| data processing code | ID linking, time ordering, computing elapsed time, preserving missing observations |
| judgement model | interpreting usage context, judging the need for help, choosing observe, wait or move |
| external memory | providing past observations and similar cases. Excludes the future of the current test episode |
| execution check code | checks that the target exists, the action is supported, and current required conditions |
| synthetic environment | returns observation results of the chosen tool and subsequent states from actions |
| evaluator | compares with answer criteria and records wrong interventions, missed interventions, observation cost and delay |

The earlier layers 1 and 2 can correspond to the model's situation assessment and choice, layer 3 to execution condition checks, and layer 4 to subsequent observations and result records. The gas-related layer 0 is not in the scope of this cup experiment.

The approach "code chooses the final action with a harm cost table" was not settled. Direct model choice and choice using probability and cost criteria are comparable designs. Confidence numbers output by the model are not treated as validated probabilities. If numbers are used, define what they are probabilities of and evaluate calibration with separate data.

An observation that the user put the cup back is not in itself a label that "the AI's earlier judgement was wrong". Possible causes such as changed preferences, changed situations and execution failure must be evaluated with follow-up evidence.

## 6. Reference papers and scope of application

Detailed paper explanations, metrics and code checks are kept in [Cup proactive judgement papers and experiment design](../cup-proactive-judgment-paper-and-experiment-design.md). Below is a summary of their role in this design discussion.

| Paper | Part to refer to | Limits to keep in mind |
| --- | --- | --- |
| [An Agentic Framework for Proactive Robots with Procedural Assistance Memory](https://arxiv.org/html/2610.21211v1) | choosing action/NO_ACT with per-activity-stage memory and recent observations. Updating external memory instead of judgement weights | the main evaluation is one person's short desk routine. The robot executor is trained separately. Not a result validating selective further observation |
| [Proactive Physical AI through Continuous Observation and Timely Intervention](https://arxiv.org/html/2610.16967v1) | training an intervention-timing model, separate from response and action generation | not direct validation of cup tidying; the current check covers a recent preprint |
| [Proactive Robot Assistance via Spatio-Temporal Object Modeling](https://proceedings.mlr.press/v205/patel23a.html) | learning from object placement history in synthetic homes to predict proactive moves | predicting future locations differs from whether tidying is allowed now. Limits on current human activity and object state |
| [ContextAgent](https://arxiv.org/html/2505.14668) | an SFT/LoRA approach judging proactive services and tool calls from context | distinguish the ICL comparison group using only example prompts from the trained main model |
| [Horvitz, Principles of Mixed-Initiative User Interfaces](https://www.microsoft.com/en-us/research/publication/principles-mixed-initiative-user-interfaces/) | comparing the gains and costs of acting, not intervening and asking under uncertain intent | a theoretical reference from a scheduling case. Turning questions into automatic observation of the cup is a separate design |

The reflect FSM's CoRL 2026 label was confirmed only on the author page and arXiv; separate official conference listings, awards and independent reproduction were not checked. Being highly related to recent papers is not interpreted as being a solution validated in ordinary homes.

Codex proposed the reflect FSM as the first reference candidate for representing activity context. The combination of papers was not settled, and **the ability to choose further observations remains a separate thing to validate**.

## 7. Proposed synthetic data and evaluation design

### 7.1 Progressing episodes instead of single scenes

Separate the full state of the synthetic environment from the observations currently revealed to the model. When the model chooses an observation tool, the environment returns the result at that time. The model is not allowed to make up observation results itself.

```text
provide observations so far → choose next action → observation or simulated action
       ↑                                                  ↓
       └────────── environment returns new results ───────┘
```

State must change with time and actions. Do not attach the same future record to both the case where the cup was moved and where it was left, and evaluate it as if it were an execution result. Also consider changes between observation and execution, duplicate execution, and the observation budget.

### 7.2 Labelling principles

- For cases with sufficient observations, mark the allowed actions and the window of appropriate intervention timing.
- For cases indistinguishable by observation alone, mark the set of acceptable choices or the need for additional information.
- Do not use hidden intentions known to the generator as answers the model must guess.
- Use only records obtained from earlier episodes in memory, and do not put in the future of the current test.
- Have label criteria reviewed independently so the same model does not make the situations, answers and evaluation all by its own standard.
- Split by episode and routine so identical templates with only reworded sentences do not mix into training and testing.

### 7.3 Comparison conditions

| Condition | Information provided | Effect to check |
| --- | --- | --- |
| A | current state | judgement possible from the current scene alone |
| B | A + time-ordered usage history | effect of time context |
| C | B + past activity memory | effect of daily-flow memory |
| D | C + further observation tools | effect and cost of selective information gathering |

Compare with the same model, scope of help, physical action list and judgement output format. State the difference in information and cost of the observation tools added only in D. Simple time and state rules are also considered as a comparison group.

### 7.4 Evaluation items

| Item | Question to evaluate |
| --- | --- |
| too-early intervention | does it try to clear a cup still in use |
| missed help | does it keep leaving it when there was an appropriate tidying opportunity |
| intervention delay | how late is the actual choice from the allowed time |
| observation choice | does it request information that affects the decision |
| observation cost | how many unnecessary or repeated checks are there |
| use of grounds | does it use another cup's history, stale observations or nonexistent facts as grounds |
| consistency | how much does the choice vary when the same input is repeated |
| state updates | does it change judgement according to execution and observation results |

Include brief absences, reuse, several cups, occlusion and gaps, conflicting observations, changes in daily habits, and long non-intervention stretches. Include cases where tidying is needed so that a model that always waits is not evaluated as performing well. The concrete number of cases and numeric pass criteria are undecided.

## 8. Current position on model training and multi-agent

Using a local model and whether to train further are separate choices. Moving from the API to a local model does not automatically make it good at cup judgement, and the proposal not to train further at first is not a conclusion that the final product will be built without training.

| Repeated failure | Improvement to consider first |
| --- | --- |
| needed observations are missing from the input | improve observation, tools and history setup |
| facts are present but the time flow is misinterpreted | compare time representation, memory structure and models |
| consistently wrong interventions even with enough information | consider SFT/LoRA with judgement cases |
| performance differs between intervention timing and action content | consider separating a dedicated intervention-timing model |
| there is evidence that splitting roles reduces actual failures | consider a multi-agent comparison experiment |

There are currently no cup experiment results to judge which improvement is needed. Model type, weight training and structural changes are not settled first.

## 9. Claude review and record of what was reflected

In an earlier `#` request, **Claude Opus 5.5 / XHigh was actually called** to review Codex's draft. The response was `revise`, and it covered the provided original question, source notes and draft. Claude did not read external papers directly or run experiments. Checking external sources was done by Codex.

| Review point | Reflected or judged |
| --- | --- |
| ContextAgent's ICL description | corrected that ICL is a comparison group, different from the main SFT proposal |
| interpreting recent papers' performance | recorded the baseline under the same conditions and the meaning of metrics together |
| precedents for synthetic data and feedback | stated HOMER's synthetic data and the reflect FSM's optional user feedback |
| model confidence | separated recording from calibration validation. Self-reported numbers are not made a required execution criterion |
| need for a cost table | using validation data does not mean a cost table is required, so kept as a comparison hypothesis |
| ambiguous cup case | stated that waiting is also possible and added a reuse counterexample |

The final revised document did not receive Claude's re-approval with the same content. This documentation organises the existing review record, and no new Claude call was made.

## 10. Order for next discussion and work

The following is a proposed order, not a table settling owners, deadlines or completed runs.

| Order | Next task | Output to leave |
| --- | --- | --- |
| 1 | define the scope of clearing and allowed help | one page of experiment conditions |
| 2 | define key counterexamples and ambiguous cases | episode list and label criteria |
| 3 | define formats for observations, memory, actions and further observation | draft input and output schema |
| 4 | build the judgement prompt and synthetic environment | a runnable baseline and a way to save raw records |
| 5 | compare conditions A–D with the same model | metrics, failure cases, repeated run results |
| 6 | choose improvements according to failure causes | follow-up experiment plans such as memory changes, model comparison, training |

### Related documents

- [Detailed paper explanations and cup experiment design](../cup-proactive-judgment-paper-and-experiment-design.md)
- [Notes on directly related papers](../research/cup-proactive-action-related-papers-20261023.md)
- [Claude review original](../research/cup-proactive-judgment-review-20261023/claude_review.md)
- [Codex's record of reflecting and judging the review](../research/cup-proactive-judgment-review-20261023/codex_review_resolution.md)
- [Evidence of the actual call](../research/cup-proactive-judgment-review-20261023/review_evidence.json)
- [Earlier discussion on whether to train a local model](../learning-need-review-2026-10-23/answer.md)
- 18 October team meeting minutes (kept in the local project's meeting-minutes folder; not published here)

## Terms

| Term | Meaning in this document |
| --- | --- |
| episode | a case where one cup's use, observation and judgement progress in time order |
| no intervention / NO_ACT | the choice not to take a physical action at the current time |
| policy | the way of choosing the next action given observations and conditions |
| baseline | the first basic method for comparing the effect of improvements |
| ICL | providing examples in the prompt without changing model weights |
| SFT / LoRA | training the model or additional parameters with input–output cases |
| probability calibration | checking and adjusting how well the model's stated confidence matches actual hit frequency |
