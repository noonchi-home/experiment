# Tidy the cup, leave it, or observe more: research on directly related papers

Checked: 2026-10-23. Only originals and author material public up to this date were used. No real model calls or implementation experiments.

**The reading order closest to this problem is reflect FSM → Proactive Physical AI → Spatio-Temporal Object Modeling.** The reflect FSM deals directly with when to tidy away a bowl that is finished with, Proactive Physical AI with when to intervene without a request, and Spatio-Temporal with predicting proactive moves from object history. The three together must not be taken as one already validated solution.

## 1. Reflect FSM: judging from activity context whether it is time to tidy this bowl now

Full title: **An Agentic Framework for Proactive Robots with Procedural Assistance Memory**, Lee et al. [arXiv](https://arxiv.org/abs/2610.21211) released 2026-10-15. The [authors' project](https://davian-robotics.github.io/PAM/) and [lab](https://davian-robotics.github.io/) list it as CoRL 2026. In this research the conference's own programme or formal proceedings entry was not obtained separately. No award confirmed.

### Confirmed in the original

- **Input and output:** Qwen3.5-27B is given the last 5 frames (t, t−2, …, t−8 s), the time, the FSM memory and a fixed list of 6 actions. Every second it outputs JSON with `observation`, `reasoning` and `task_index`, where −1 is NO_ACT (§3.1, Appendices A.2 · E.3).
- **How it judges:** a **prompt-based VLM choice** that reads activity stages, per-stage condition → action and stage transitions as text. The FSM is not a forced executor. E.3 says there is no need to commit to a single state, and has it choose if semantically suitable even when the memory and state assignment do not match exactly.
- **Excerpt from the real prompt:** "Treat the memory as a REFERENCE, not as a strict matcher." It instructs not to manipulate objects the person's hand has touched until they are put down.
- **Tidying case:** in §3.2 the empty bowl is a target for delivering cereal before the meal and for tidying after it. T5 in §4.1 · Figure 4 moves the empty bowl to storage when switching to laptop work after the meal.
- **Learning:** the judgement model's weights are not updated. The next day's memory is revised from the day's 200 video frames, the existing memory, an action summary and optional user feedback. π0.5 for physical execution is fine-tuned with 10 demonstrations per action (§3.3, Appendix A).
- **Commands and observation:** it does not receive a task command each time, but the help goals, storage locations and possible actions are set. There is no output for choosing further observation; it relies on regular video input.
- **Evaluation:** one person's 3.5–4.5-minute routine × 5 days, 1,146 frames in total. T5 Day 5 precision / recall / F1 0.66 / 0.69 / 0.60. Table 1's 8/10 is a separate physical execution result (Appendices A.1 · B).
- **Limits:** briefly touching an object is mistaken for intent. Generalisation to new users, layouts and objects, and a questioning policy, are outside the validation scope (§5).

[Original · full prompts](https://arxiv.org/html/2610.21211v1), [public memory example](https://github.com/DAVIAN-Robotics/PAM/blob/656a63ef4607177dd3b404042086486531a573f4/docs/static/data/pam-fsm.json).

### Reading when carrying it over to the cup experiment

This paper's core question is closer to **"what role does this object play in the current activity"** than "is the object there". In the cup task too, even if an empty cup looks the same, the moment just before pouring a drink must be told apart from the moment after drinking is finished. What is needed then is not long, elaborate reasoning text but the earlier actions and activity context that let the current observation be interpreted.

Do not assume that using memory always helps. Trusting an old habit more than current evidence can lead to acting wrongly first in a new routine. Synthetic cases are worth including "a day when, unusually, the person keeps using it".

**Candidates for us to take: structured activity memory and comparison with NO_ACT.** The rule "the bowl is empty, so tidy it", the FSM string and a program condition that blocks actual execution are different experimental conditions. Do not judge that stage constraints are enforced just because the paper's FSM string was put in as is.

### Where to read the original material directly

- [§3.1–3.3](https://arxiv.org/html/2610.21211v1#S3): input → choice → memory update.
- [Appendix A](https://arxiv.org/html/2610.21211v1#A1): number of people, video length, frames, model settings.
- [Appendix B](https://arxiv.org/html/2610.21211v1#A2): per-action judgement metrics, especially T5.
- [Appendix C.3](https://arxiv.org/html/2610.21211v1#A3.SS3): a case where the same action of grabbing a bowl is interpreted differently by stage.
- [Appendix E.3](https://arxiv.org/html/2610.21211v1#A5.SS3): the real FSM judgement prompt.
- [Appendices F.3–F.4](https://arxiv.org/html/2610.21211v1#A6.SS3): memory creation and update prompts.
- [Public repository before the reference date](https://github.com/DAVIAN-Robotics/PAM/tree/656a63ef4607177dd3b404042086486531a573f4): commit of 2026-10-22. The tree examined has project material, memory JSON and charting tools; it is not marked as having obtained the full runnable judgement code.

## 2. Proactive Physical AI: learning when to intervene separately from what to do

Full title: **Proactive Physical AI through Continuous Observation and Timely Intervention**, Yang et al. [arXiv](https://arxiv.org/abs/2610.16967) released 2026-10-12. Conference publication and awards could not be confirmed in this research. The paper's system is also named ProAgent, but it is **a different study** from Columbia's ProAgent, arXiv 2512.06721.

### Confirmed in the original

- **Input:** observation history, role / permissions, possible device actions, previous responses / execution state. In role-conditioned evaluation it keeps 30 seconds of video and the last 5 completed responses (§2, Appendix D.2).
- **How it judges:** a trained Timing Model chooses `fθ(observation history, role, output state) → silence/response`, and a separate Response Model decides speech or function calls (§3.1 eq. 9).
- **Excerpt from the real role prompt:** "You are a cooking assistant supporting everyday food preparation." It goes on to instruct attention to progress, ingredients / tools and safety, and avoiding unnecessary repeated interventions (Appendix D.1 Table D.1).
- **Training:** the language model and output head of Qwen3.5-4B are trained for 3 epochs with the video encoder frozen. From 20,258 existing videos, 224,268 sequences and 2,058,267 decision labels are generated. The Response Model uses in-context prompting with no separate training (Appendices G.2–G.3).
- **Data:** the role, the current frame and the previous output state go in, and new observations are attached in later turns. Input is limited to up to that time, but the offline labeller sees the whole video, and unknown stretches are not made into silence answers (§3.1).
- **Observation:** regular observation continues during silence. A policy for choosing the target and method of observation, such as "look inside the cup", is not validated.
- **Evaluation:** under role conditions on 200 selected videos, with the same Worker, input and schedule, Base → trained Timing goes F1 28.72 → 33.45%, FP/min 0.62 → 0.18 (Table 1). It admits that not every response unmatched to an answer window is actually unnecessary (Appendix D.1).
- **Physical evaluation:** 60 Reachy Mini cases, including execution by people. A cup-tidying experiment was not found. A vacuum function-call example is in Appendix G.3.

[Original](https://arxiv.org/html/2610.16967v1).

### Reading when carrying it over to the cup experiment

It helps make clear the definition in our task of "judging on its own instead of always waiting for a request". Giving a standing responsibility, "don't disturb things in use and tidy when needed", differs experimentally from giving per-event commands like "tidy that cup now". The former sets the task's scope, and the concrete start time has to be found from observation.

It also shows the need to actively evaluate cases where no action is taken right now. But if every hold is scored as right, a model that waits forever looks good. Evaluating missed tidying times together with too-early tidying is more directly relevant to this problem.

The paper's two models need not be copied. First have one API output the need to intervene and the chosen action in a structured way, and check whether the reasons for splitting actually show up as failures. This is **our experiment proposal**; the paper did not prove equal performance for a single API.

Further observation is a separate extension. Receiving the next photo regularly differs from choosing an observation tool to get a specific fact needed for the decision. The latter can only be evaluated by building an experiment where a request "check inside the cup" actually comes back with new information.

### Where to read the original material directly

- [§2–3.1](https://arxiv.org/html/2610.16967v1#S2): the formulas and training for role, history and silent/response.
- [§4.1 Table 1](https://arxiv.org/html/2610.16967v1#S4.SS1): the comparison with the same Worker fixed.
- [Appendices D.1–D.2](https://arxiv.org/html/2610.16967v1#A4.SS1): the real role prompt, observation range and evaluation limits.
- [Appendix G.2](https://arxiv.org/html/2610.16967v1#A7.SS2): data generation and training settings.
- [Appendix G.3](https://arxiv.org/html/2610.16967v1#A7.SS3): the response model without separate training, function calls and a cleaning function example.

## 3. Spatio-Temporal Object Modeling: linking predictions of future layouts to proactive tidying

Full title: **Proactive Robot Assistance via Spatio-Temporal Object Modeling**, Patel · Chernova. A CoRL 2022 paper; PMLR 205 was published in 2023. [Official paper page](https://proceedings.mlr.press/v205/patel23a.html), [official volume](https://proceedings.mlr.press/v205/). No award confirmed.

### Confirmed in the original

- **Input and history:** it receives a scene graph with a unique ID and current location per object, and the time. The multi-day history is training data; the inference input is not a long sequence of past video (§3–4).
- **How it judges:** a supervised generative GNN predicts the future layout distribution as `Φ(G_t,t) → p(G_(t+δ))`. It picks each object's most likely destination and turns the difference between the current and future layouts into move actions. There is no LLM prompt.
- **Time and output:** it predicts 10 minutes ahead in sequence, and the main evaluation covers 30 minutes. Objects predicted not to move are left alone (§6).
- **Commands and observation:** no individual requests or activity name recognition are needed. It assumes objects are identified and the current layout is given, and offers no policy for choosing further observation.
- **Synthetic data:** HOMER builds VirtualHome daily life for 5 households, 4 rooms per household and 108 objects. Activity times and action orders collected from people are combined probabilistically. The main evaluation is 50 days of training / 10 days of testing per household (§5 · 7.1).
- **Numbers:** for objects that will be used, correct moves 40.51%, wrong moves 3.79%, missed 55.70%; unused objects moved wrongly 0.81% (Table 1). Not a whole-home success rate.
- **Tidying case:** §7.1 distinguishes the error of putting away a bowl in use into the cupboard from its next move to the sink. §7.4 · Figure 8 has a Fetch demonstration of preparing before breakfast, returning cereal / milk after the meal and moving the bowl to the sink.
- **Limits:** it does not model the person's current action or the cleanliness of objects. It states directly that if a meal runs longer than usual, it may tidy too early (§8).

[Original](https://arxiv.org/html/2211.15501), [official code](https://github.com/Maithili/SpatioTemporalObjectTracking).

### Reading when carrying it over to the cup experiment

This paper is a direct reference for "can research start with synthetic data". Rather than waiting only for real home footage, it builds daily life including action orders and changes over time and evaluates predictions.

But **guessing where a person will later move something and whether the robot may move it now on their behalf are not the same question.** This distinction matters especially in the cup task. Even if the cup is likely to go to the sink later, taking it from a user about to take another sip is the wrong action. This reading should go together with the paper's limit of tidying too early.

So the object history idea of this model is used for input design, but it is not taken to have automatically solved current use, contents, owner and the chance of reuse. Even if the synthetic data has such variables, putting unobserved answers straight into the model input makes judgement ability hard to measure.

### Where to read the original material directly

- [§3–4](https://arxiv.org/html/2211.15501#S3): the formulas for current graph → future graph → moves.
- [§5 · Appendix A](https://arxiv.org/html/2211.15501#S5): HOMER synthetic daily life generation.
- [§7.1](https://arxiv.org/html/2211.15501#S7.SS1): early tidying errors, conservative non-action and numbers.
- [§7.4 · Figure 8](https://arxiv.org/html/2211.15501#S7.SS4): a real bowl tidying demonstration.
- [§8](https://arxiv.org/html/2211.15501#S8): the explicit limits of slow eaters and missing object states.

## Candidates dropped in priority

§4.1 of [LIT, arXiv 2406.13787](https://arxiv.org/html/2406.13787) states that it first receives the user's overall task command saying which dish to cook. §3.3's Bayesian filtering makes concrete the updating of intent from observation history, but it is hard to treat it as the most direct baseline for this task of "discovering the need to tidy the cup itself without a command". The public version's venue status is a CVPR 2024 workshop, and it is not presented like a main-conference award winner. [Bibliography](https://arxiv.org/abs/2406.13787).

Tasks whose tidying purpose is already set, like Housekeep and TidyBot, may be useful for judging object destinations, but this selection prioritised directness to "is it time to tidy". It does not mean a separate deep check was done.

## Concrete comparison questions to bring to the next meeting

Below are **check hypotheses for the current task**, not paper results.

| Condition to compare | Question to check |
| --- | --- |
| current state only | when the look is the same, like an empty cup, can it tell before use from after use? |
| current state + time history | when the last sip, cup moves and leaving the seat are added, does too-early tidying decrease? |
| current state + time history + activity memory | does it interpret the meaning of the same action to fit the person's routine? When the routine changes, does it instead get it wrong? |
| the above input + a further observation tool | does it choose which unconfirmed fact would change the action and make a real information request? |

It is important not to make the cup's answer a single "clean house". There must be cases where it is left because it is in use now, cases where it may be tidied because use is over, and cases where more checking is needed because of an invisible internal state. In particular, **how to distinguish leaving it from observing more in the model output and evaluation** is a design point still open.

The three papers in this document alone do not settle a method that does all three choices well. The direct evidence obtained so far is how to remember activity context, how to learn intervention timing without requests, and how to predict proactive moves from object history. The value and choice of further observation is a separate subject for checking.
