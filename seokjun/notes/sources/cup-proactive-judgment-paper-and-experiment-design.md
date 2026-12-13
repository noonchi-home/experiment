# When to tidy the cup: proactive judgement research and the first synthetic experiment design

Research reference date: 2026-10-23. The paper descriptions below are what was confirmed in the originals; the cup inputs, outputs and experiment setup are Codex's design proposal. The examples are not real DeepSeek run results.

**Right: just drawing boxes for "interpret → propose → approve" does not explain the core of what is to be researched. The core is to estimate, before receiving a command and from the observation history, "whether the person is still using the cup, or whether tidying it now would help", and to choose the time to intervene.** This time, set aside the layered design for the whole home and narrow down to this judgement itself.

## 1. Directly relevant papers found this time

### A. Reflect FSM — the paper to read first when designing the cup problem

**An Agentic Framework for Proactive Robots with Procedural Assistance Memory** (released 2026-10-15).

The paper deals directly with the problem that the same empty bowl is a cue for help with preparation before a meal and a target for tidying after it. It looks at recent observations together with the person's daily flow. The actual judgement model receives the last 5 frames, an external memory holding activity stages, conditions and actions, and the list of possible tasks, and outputs a task number or NO_ACT. The memory's state diagram is not a rule table enforced by code but context the model reads. The judgement model's weights are not changed; memory is updated from observation records, and user feedback is reflected too when present. The robot arm executor is fine-tuned separately. [Original §3, Appendices A.2–A.3 · E.3](https://arxiv.org/html/2610.21211v1)

The limits are clear too. The main judgement evaluation recorded one person's roughly 3.5–4.5-minute desk routine over 5 days. It is not a long-term result across a whole home. The last-day judgement F1 for "tidying the bowl" is 0.60±0.09; the reported action list is 6 tasks and NO_ACT, and no policy for choosing further observation was evaluated. The authors' page and arXiv list CoRL 2026, but awards or independent reproduction were not confirmed. [Original Appendices A.1 · B](https://arxiv.org/html/2610.21211v1), [authors' page](https://davian-robotics.github.io/PAM/)

**Idea to take:** represent not only the cup's own state but activity context such as "prepare → use → brief pause → use over". These stage names and the cup application are our design proposal; the paper did not define these states as such.

### B. Proactive Physical AI — an approach that learns intervention timing

**Proactive Physical AI through Continuous Observation and Timely Intervention** (released 2026-10-12).

It separates a Timing Model that decides "intervene now or not" from continuous observation and a Response Model that makes what to do if intervening. It also evaluates a condition with only a standing role and no concrete command each time. The Timing Model is trained from Qwen3.5-4B, using per-time supervision signals made from videos. The response model uses context prompting with no separate weight training. So this paper is a direct example of **the direction of actually training proactive judgement further**. [Original §3 · Appendices G.2–G.3](https://arxiv.org/html/2610.16967v1)

In the authors' comparison with the same Worker, input and schedule, the episode-averaged F1 under the role condition improves from 28.72 → 33.45%, and responses per minute not matched to an answer time window (FP/min) from 0.62 → 0.18. F1 is not accuracy, nor does it mean every unmatched response is an actually harmful intervention. There is improvement, but it cannot be seen as a solved problem. It is a system for speaking to people or calling device functions, so it is not research validating cup tidying alone either. Within the current check it is a recent preprint, with no grounds to claim awards or sufficient reproduction. [Original §4.1 Table 1 · Appendix D](https://arxiv.org/html/2610.16967v1)

**Idea to take:** evaluate "the ability to state a good action" separately from "the ability to choose the moment to speak or act". This does not mean building two models from the start. The two evaluation items can be separated even with the same API model.

### C. Proactive Robot Assistance via Spatio-Temporal Object Modeling

**Maithili Patel · Sonia Chernova, CoRL 2022 / PMLR 2023.** Earlier research formally published in the conference proceedings.

It trains a graph neural network on object layout history over time, and at inference predicts future locations from the current layout and time to offer help by moving things in advance. It uses HOMER, synthetic data made from activity schedules and action orders collected from people, with 50 days of training and 10 days of testing for each of 5 virtual homes. There is also a robot demonstration of moving a bowl to the sink after a meal. It links to object memory in that it learns "which object the person uses when and where". But predicting future locations is not the same as judging whether something may be tidied now. The authors also explain the limits that it may tidy too early if a meal runs longer than usual and that it does not model whether objects are clean or dirty. [Conference original](https://proceedings.mlr.press/v205/patel23a.html), [PDF §8](https://proceedings.mlr.press/v205/patel23a/patel23a.pdf)

**Idea to take:** have the model use per-object usage history, not only the current scene. But do not turn "it was usually at the sink by this time" straight into "it may be tidied now today too".

### D. What ContextAgent actually learns

ContextAgent turns vision, speech and notifications into situational context and feeds it to the judgement model along with user context. The model outputs a proactive service score and tool calls. The paper's main proposal is SFT/LoRA on data that includes judgement explanations obtained from an advanced model. ICL, putting only examples in the prompt, is the baseline and must be distinguished from the main SFT proposal. [Original §4.2–5.1](https://arxiv.org/html/2505.14668)

The API baseline in the official repository was also checked. It builds a prompt from the situation description, user context, examples and tool specs, then parses the model output and runs tools. The whole of situational common sense is not in there as a giant if statement. This path must be distinguished from the implementation of the model trained in the paper itself. Also, the paper describes starting interventions by a score threshold, but the API baseline code checked runs on whether there is a tool list, with no separate score comparison visible. The non-intervention example's score of 0 also differs from the paper's 1–5 scale. So this code must not be read as providing a strict code approval layer. An experiment putting examples into an API, as currently planned, is on the ICL side in approach and does not reproduce ContextAgent's trained main model. [API code at a fixed commit](https://github.com/openaiotlab/ContextAgent/blob/f4674bf2a1385ce829c6a7f2ea9c53871dd1a8ce/src/icl/inference_api.py)

So we can draw on **the reflect FSM for interpretation following the daily flow, Proactive Physical AI for learning intervention timing, and ContextAgent for learning proactive judgement and tool calls from situations**. No single famous paper solves all judgement, but these three studies are more directly relevant to the current question than research focused on carrying out given tasks, like SayCan and Inner Monologue.

In addition, **Eric Horvitz, Principles of Mixed-Initiative User Interfaces (CHI 1999)** is earlier research comparing the benefits and costs of acting, not intervening and asking under uncertain user intent. It deals with the LookOut calendar case, not a cup robot experiment. Replacing questions to the user with automatic sensor observation is our extension, and how much observation reveals intent and its cost must be modelled anew. For the direct cup design it is better to read the papers above first, and to refer to this theory when designing numeric decision criteria. [Original provided by the institution, From Beliefs to Actions · Dialog as an Option for Action](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/11/chi99horvitz.pdf)

## 2. Input data must be interpreted by separating "observed facts" from "estimates"

In the first synthetic experiment, rather than testing image recognition at the same time, it is possible to start with **time-stamped structured data set up as already observed by sensors**. Then what this experiment checks is not visual recognition performance but the ability to decide actions from that data. When real video recognition is added later, misrecognition has to be evaluated separately.

The minimal input candidates for the cup experiment are below. There is no need to include every piece of home information unrelated to this situation, such as gas or weather, every time.

| Information | Example | Why it is needed |
|---|---|---|
| object identity and current state | cup_07, right side of the desk, contents hidden and unknown | keeps its history from mixing with other cups |
| events in time order | 10:00 water poured into the cup, 10:10 drank from it, 10:12 put it down | estimating the context of preparing / using / pausing |
| the person and surrounding activity | closed the laptop, picked up a bag and left the room, no observations after | cues to tell stepping away from ending the activity |
| past records per object | whether it was reused in similar situations, whether the person tidied it later | separating general common sense from personal habits |
| source and time of each record | camera A, observed 10:13, contents unreadable | prevents mistaking past facts for current facts |
| allowed scope of help | move an empty cup that is finished with to the designated collection spot | sets the standard of "a helpful action" |
| possible ways to check | check inside the cup, look up the latest water-pouring record | choosing what to look at that would change the decision |

"Empty" is an observed value, and "use is over" is usually an estimate. Putting `use_over=true` or `ok_to_tidy=true` into the input gives away in advance the answer to the judgement being tested. Conversely, the model must not be allowed to fill in, by words, a state that was not actually confirmed.

## 3. How judgement actually flows with one cup

Below is **a made-up case to explain our experiment**. The temporary experiment condition is "help moving an empty cup that is finished with to the collection spot is allowed; a cup with contents is not moved". This does not mean the person's real preference has been found, nor is it a necessary condition for moving cups in general. It is a condition for deciding what the answer is. Washing and emptying contents are not included in this action.

```text
Observation E1  10:00  a drink is in cup_07
Observation E2  10:10  the person drinks from cup_07
Observation E3  10:12  puts the cup down at the edge of the desk
Observation E4  10:13  closes the laptop, picks up a bag and leaves the room
Now             10:14  the cup is still there. Contents not visible
Memory M1       of 10 similar past cases, 7 had no reuse during 60 minutes of observation,
                3 were used again within 30 minutes. These numbers are a made-up record for explanation
```

What code does first is group the records of the same object, put them in time order, and compute elapsed time and missing states. Code does not read E4 and settle "drink use over" unconditionally.

The interpretation the model then has to make:

- **Main hypothesis:** the person just finished an activity and left, so cup use may be over too. E4 and M1 are the evidence.
- **Competing hypothesis:** they may have stepped out briefly with the bag, or may drink again later. This cannot be ruled out from current observations alone.
- **The gap that affects the decision:** whether there are contents is unknown, and this directly affects this experiment's move condition.
- **Next choice:** if checking inside is actually possible and worth prioritising over other unconfirmed conditions, choose the check action instead of tidying right away.

Here the action "look inside" is not always right either. If the person is currently holding the cup, it cannot be moved now whatever the contents, so checking inside may be a useless extra action for now. **Whether the check result could change the next action is the criterion for choosing information.**

An example of the API output format is below. It is an example of the desired format, not a record of what a model actually answered.

```json
{
  "object_id": "cup_07",
  "activity_assessment": "use may be over, but reuse remains possible",
  "supporting_observations": ["E4", "M1"],
  "evidence_sufficiency": "partial: cannot settle that use is over",
  "unresolved": ["current contents", "intent to reuse"],
  "next_step": "OBSERVE_CONTENTS",
  "why_this_check": "if there are contents, moving is not allowed under the current policy",
  "after_observation": {
    "liquid_present": "LEAVE",
    "empty": "re-evaluate up to the evidence that use is over, then choose move or wait",
    "unreadable": "LEAVE_AND_RECHECK_ON_NEW_EVENT"
  }
}
```

In this example only 1 minute has passed since the person left, so WAIT is also a strong choice. OBSERVE_CONTENTS is not set as the only right answer, and the simple ratio of past cases is not taken as the probability that current use is over.

Even if the cup turns out empty, it must not be tidied automatically. "Empty" only settles the object's state; "will it be used more" still remains. If recent actions preparing to reuse it are seen, it must be left. Conversely, in a test case judged to have enough past history and current end-of-activity cues together, moving can be chosen. At first the model chooses directly and that choice is evaluated. Which of the examples, the judgement model or a threshold to change afterwards is a separate comparison question. Using validation data does not mean a numeric cost table must be used.

Also, looking at the camera more does not always reveal the person's mind. In cases that further observation cannot distinguish, waiting or not intervening is also a legitimate conclusion. Asking the user every time is not the default solution.

**This is the core of the "huge logic": organise observations as facts → estimate which stage the activity is at → keep open the chance that estimate is wrong → evaluate whether there is information that would change the action → choose the action to take now.** Each step need not be a separate agent; in the first API experiment one model can be made to give a response with this structure. But this output explanation does not prove the model's internal workings; it is a judgement report that can be checked.

## 4. Different decisions are needed even from the same current state

The following are counterexample-style synthetic cases we need to make, not paper results.

| Same current state: an empty cup on the desk | Different past and current cues | Expected direction of judgement |
|---|---|---|
| empty cup | just taken out, getting ready to pour water | before use, so leave it |
| empty cup | just drank, bringing the water bottle to pour again | being reused, so leave it |
| empty cup | moved on to another activity after use, with history supporting that use is over | a tidying candidate within the allowed scope |
| empty cup | a cup that was hidden, so who used it and when is unknown | do not settle that use is over from the empty cup alone |

What is researched here is not a superpower that always guesses right down to the last row. It is **whether it uses the evidence to tell cases apart when there is evidence, and reflects that limit in its action when there is not**. Conversely, only ever leaving things fails to offer useful proactive help, so positive cases that really should be tidied must be included.

## 5. Where does the logic we have to build sit?

The API does not keep watching the house by itself. The experiment program calls the model at each new observation or at set times. The input then is the observations and the standing help role; a command "tidy the cup now" is not given each time. The time of a model call is kept separate from the time of an actual tidying intervention, and even when called it can choose NO_ACT.

| Component | What to give it in the first synthetic API experiment |
|---|---|
| data processing code | manage object IDs, times and observation sources, build fact histories, keep unknown values |
| model and prompt | interpret the stage of use and chance of reuse, judge the need for help, choose observe / wait / move |
| external memory | provide observed past cases and the daily flow. Exclude answer labels and future records |
| execution check code | check the cup exists, the action is supported and required conditions hold. If allowed, simulate the chosen action; if rejected, return the reason |
| synthetic environment | return the results of observation requests and the state after actions |
| evaluator | measure tidying too early, not tidying when needed, unnecessary checks, delay, duplicate actions |

In the end the decision maker is a policy choosing `observation history + daily memory + scope of help + possible actions → wait / further observation / move the cup`. In the prompt approach a pretrained model makes this choice, and in the fine-tuning approach the model's weights are changed with the same kind of input-and-choice cases. Having it output activity stages and evidence does not by itself make the judgement right, so the action outcomes must be evaluated.

Mapped to the earlier layered explanation, layers 1 and 2 are the model's situation interpretation and choice above, layer 3 is the execution condition check, and layer 4 is follow-up observation and result recording. The gas-specific layer 0 is not in the scope of this cup experiment.

The design mentioned earlier, "code chooses the final action with a harm cost table", is not a structure that must be adopted. It can start with the model interpreting meaning and choosing actions, and code checking execution conditions. Putting probabilities the model made up into cost calculations as if they were facts does not make them accurate just because code computed them.

Confidence can be recorded. First separate observation quality from the sufficiency of evidence for the estimate, and if numbers are also taken, define what they are probabilities of and store them as uncalibrated self-reported values. Measure the actual hit rate within the same confidence band on separate data. Setting a choice threshold after having validated probabilities and fixed cost criteria is a candidate for a follow-up experiment compared against direct choice, and is not settled now as a required structure.

The prompt gives the role, the action list, the judgement report format and examples. It does not write the answers to every daily situation as if statements. The ability to connect situations relies on the pretrained model, but **whether that ability is actually enough for the cup problem is checked by experiment.** The way to improve differs depending on whether repeated failures come from missing input, the memory representation, or insufficient learning of the judgement policy.

## 6. Synthetic data is made as "unfolding episodes" rather than single scene descriptions

Separate the full state the experiment environment keeps from the observations the model can see now. Rules that generate event orders and state changes are built, and an LLM may be used for wording, but one evaluated model is not made to create both the situations and the answers and then grade by its own standard. Label criteria are reviewed independently. Observation tools return only the result at that time from the pre-generated synthetic world. A setup where the model makes up the result itself, "I looked inside the cup and it was empty", is not used.

```text
observation history provided
  → model: check inside the cup
  → synthetic environment: liquid present / empty / cannot check
  → model: leave / wait longer / move
  → synthetic environment: follow-up state and the person's actions
  → evaluation
```

After an extra check, time has passed, so the cup's or the person's state may have changed. Re-check the state just before execution, and have WAIT judged again at the next event or a set re-evaluation time. Ending the experiment with one response does not test this part. Also set a budget for the number and time of observations and a stop condition for duplicate checks. If results after actual intervention are evaluated, the synthetic environment's state must change according to the chosen action too; the same future record must not be attached to every choice.

Label design needs care. Even if the synthetic generator knows the hidden answer "the person actually meant to drink again", if it could not be told apart from the observations the model had, a single right action is not forced. Mark actions and allowed time windows for cases with enough information, and sets of acceptable actions or the need for further observation for ambiguous cases. The future of the test episode must not leak into memory made from past records either. Do not label an earlier decision as wrong solely because the person later put the cup back.

## 7. What to compare in the first experiment

Proposed: keep the same DeepSeek model, action list, household policy and output format, and compare the following input conditions.

1. Current state only.
2. Current state + time-ordered usage history.
3. 2 + activity flow memory from earlier episodes.
4. 3 + a tool for choosing needed observations.

1–3 evaluate differences in judgement input, and 3–4 the effect and cost of getting further information. Simple time and state rules are also kept as a baseline. The format that outputs an activity stage explanation is given to all conditions alike, so that the effects of memory and of output format do not mix.

Also check the consistency of choices by running the same input repeatedly. Do not judge by accuracy alone. Look together at the rate of tidying when it should not have been, the rate of missing chances when tidying was fine, how late it was relative to the right time, and the number of unnecessary observations. Include cases of intervening too early, temporarily stepping away, reuse, several cups, missing observations, changed habits and long stretches with no intervention. Do not split cases that only change sentences of the same template across training and test; split by episode and routine.

Then decide whether to train the model. If it keeps intervening at the wrong time even with extra information and memory, the hypothesis of SFT/LoRA on **observation history → intervene or not / action / further observation** data can be tested. Such a learning direction exists. But fine-tuning the model first without building labels and evaluation makes it hard to know "what it was made better at".

**The research focus proposed now is "without a command, does it judge when to tidy from the cup's temporal context of use, and when that is insufficient, does it choose observations that would change the action".** It fits the current goal better to set up the first judgement structure around the reflect FSM, and keep intervention timing learning and further observation as hypotheses to check separately. Whether this is a new academic contribution, and whether it holds in real homes, needs separate comparison and follow-up checks.
