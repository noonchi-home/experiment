# Updating reflect FSM rules by interpreting user behaviour and inverse planning — research direction

Written: 2026-11-01 · Updated: 2026-11-02

> This document is the comparison plan for the filmed videos, written on November 2. Afterwards, three intent estimation methods, including inverse planning, were compared on 15 scenes written as text. A comparison on the real filmed videos has not been run yet. [November 4–6 experiment results](../../experiments/2026-11-06_intent-inference-comparison/)

This examines how to create and revise rules about when and what the robot should do on the person's behalf, by watching what the person did themselves and how they behaved after help. The goal of estimating long-term personal preference remains, but the first experiment is narrowed to interpreting observable behaviour and updating help rules. The numeric representation and learning formula for h (preference for help itself) and w (intrusion sensitivity per intervention trait) are not settled.

This document is this experiment's author's research review record. It does not mean a change to product requirements or the integrated structure agreed by the team.

## Scope set for this experiment

1. Instead of a real robot carrying objects, compare AI judgements on real videos. The helper in the videos is a person performing the robot's help actions in its place.
2. Create the first help rule from observing the person fetch a drink themselves first. Do not put in a "give a drink when studying" rule as the answer from the start.
3. Inverse planning is considered for analysing observations of the person, interpreting reactions after help, and creating and revising rules in reflection. Adding inverse planning right before acting, after a trigger fires, is postponed in this scope.
4. The robot's possible actions are set in advance, and it learns rules about which of them to do when. Giving water, giving a canned drink, tidying water, tidying a canned drink and waiting are candidates for the action list; the final list and the evaluation scenes for each action are not settled yet.
5. The meaning of the person's reactions is not set by a fixed mapping. The distinctions among the filmed reactions are used only for evaluation, and the model is not given options forcing it to pick one of four, nor per-video answers.

## Filming material obtained

[The video list and check evidence](../../preliminary/2026-11-02_drink-handoff-videos/video_inventory_2026-11-02.json) records each file's length, content, duplicate relations and the filming intent for evaluation. The original videos and previews containing faces are not included in this document's upload.

11 files were checked locally. One pair is completely identical when the frames are decoded, so by video frames there are 10 different recordings. All files are stored at 1920×1080 and are about 11–27 seconds long. Most helper intervention videos are portrait once the rotation info is applied, and the camera moves following the helper. The difference between the fixed landscape filming condition first proposed and the real input must be recorded in the experiment settings.

There are two videos of the person fetching a drink themselves. One is fetching and drinking a canned drink while working on a laptop, the other fetching and drinking from a water bottle while reading a book. The helper intervention videos are eight, filming each of the four reactions below in the two work situations.

1. Drinks the brought drink right away.
2. Keeps working and drinks it later.
3. Refuses by shaking their head.
4. Refuses by putting the drink back where it was.

The four items above are **distinctions for evaluation following the staging intent described by the person filming**. They are not records of actions a robot actually chose, nor measurements of natural long-term preference. Scenes were reviewed with time-ordered sample frames, and the scene of drinking water later was checked with denser frames. The refusal intent in the head-shake scene was confirmed by the filming person's explanation. No audio analysis was done.

Why they refused in the put-back scene was not confirmed. The early filming proposal "put it back because they already had their own drink" is not confused with what was confirmed in the actual recordings. In the current videos the kind of work and the kind of drink change together, so general preferences like "always prefers water when reading" cannot be said to be confirmed.

## Structure for changing the AI — a proposal before implementation

The proposal keeps the existing Qwen model and separates the role given to the model from an explicit planning computation. In this experiment, learning memory does not mean training a neural network anew, but creating and updating the rules and evidence used for later judgements.

1. **Video observation:** tell the person and the helper apart, and record object locations, moves and use and the progress of work in time order. Design the frame extraction interval and observation length so that both the brief head movement right after the reaction and later delayed use can be seen. Keep observed facts separate from interpretations of meaning.
2. **Inverse planning analysis:** assume possible goals of the person, make action plans, and compare how well the observed action sequence is explained under each goal. Inverse planning is a method that estimates goals by running in reverse a planning model that predicts actions from goals. The states, actions, action conditions, costs, how goal candidates are generated and the score formula are not decided yet. Simply adding the instruction "think by inverse planning" is not reported as an implementation of a separate planning computation.
3. **First reflection:** find opportunities for the robot to step in from the person's solo actions, and link them with allowed robot actions to make observable help conditions. Check that the person's action itself, which would disappear if the robot helped first, is not used as a start condition.
4. **Reaction analysis after help:** do not settle a refusal just because the drink was not used right away. Also distinguish explicit refusals and their reasons. When several explanations are possible, keep the evidence together with what is unconfirmed.
5. **Next reflection:** use observed facts and candidate interpretations to judge whether to keep, revise or drop rules. Do not mix reactions estimated by the AI into the authoritative feedback input of what a person said directly. Consider storing evidence for and against a reaction separately, linked to the rule.
6. **Action judgement:** the existing judgement model refers to the revised FSM — the memory holding situation-specific help rules and transitions — to choose the action to take now or to wait. No inverse planning computation is added right before acting.

If both use and refusal occur from the same pre-help situation and there are no observable cues to explain the difference, do not assume future reactions can be told apart in advance. The judgement that someone refused by shaking their head and the long-term preference "always dislikes this drink" are different claims.

## Differences from the existing reflect FSM and the current code

Habit memory chooses actions with reference to memory fixed during the day, and reviews the day's record to update the memory used the next day. Reflection is the language model's reasoning process that finds help opportunities from the person's actions and writes conditions and actions. The action judgement model refers to the whole FSM as context; it is not a scheme where code forces an action from a single current state and exact wording matches.

The current repository is a scenario-changed implementation written based on the paper and appendices, not the authors' official code. This time, the 7 original prompts and the PDF were confirmed to match the stored hash records of the originals. That is not evidence that the whole system's behaviour or performance is the same as the paper's.

[The existing experiment runner](../../reflect_fsm/reflection_experiment.py) reads the initial memory from a file and uses a fixed morning scenario and a summary and feedback provided by a person. In the paper, user feedback is optional, but this runner rejects empty feedback. [Memory input preparation](../../reflect_fsm/messages.py) has a function for creating memory from scratch, but it is not wired to run the whole flow for these drink videos.

[Video input](../../reflect_fsm/observations.py) assumes two cameras, and [memory storage](../../reflect_fsm/memory_store.py) applies updated memory to the next calendar date. An input and memory management path supporting real single-camera footage and experiment rounds repeated on the same day is needed. [Result format checks](../../reflect_fsm/contracts.py) check structure, action numbers and so on, and do not guarantee that an intervention is appropriate.

The new reaction analysis and inverse planning computation are to be implemented. Success and failure records from the existing breakfast experiment are not used as validation results for this proposal.

## Comparison plan — not run yet

For initial rule creation, compare ordinary reflection with reflection using inverse planning on the same observations of the person. When looking separately at the effects of later reaction analysis and revision, design it to start from the same initial rules.

1. **Baseline following the paper's flow:** put the videos and action records into the existing reflection to revise rules. Record separately the changed conditions of the drink scenario and single-camera input.
2. **Adding ordinary analysis:** interpret reactions with a separate language model analysis and pass them to reflection. A comparison condition for checking the effect of adding an analysis step and more information.
3. **Inverse planning in reaction analysis only:** interpret individual reactions after help with inverse planning, and revise rules with ordinary reflection.
4. **Inverse planning in reflection only:** analyse individual reactions in the ordinary way, and use inverse planning when creating and revising rules from accumulated records.
5. **Inverse planning in both:** apply it to both reaction analysis and reflection.

Match the model, videos, allowed robot actions and the final action judgement. Extra goal and environment information given to inverse planning is also given to the ordinary analysis condition with matched information. If the number of calls, number of photos, compute used and time differ, record them too. Make sure the same observation used in two steps is not counted twice as if it were independent evidence.

The direction is to compare interpretations of observed actions, whether unfounded long-term preferences are inferred, the content of rule revisions, and action choices and intervention timing on new videos. Rules changing a lot is not rated as a good result. Getting the four reactions right in the current videos alone does not prove improvement in help choice or personalisation.

Intervention timing must be evaluated by showing test videos in time order, using only the information up to that point. Record the intervention window and the correct action separately in advance, and distinguish early or unnecessary interventions, delays and missed help. These windows, judgement criteria and data splits are not settled yet.

## Remaining decisions and next work

1. Record the intervention time and observable window for each original video, and settle the data split excluding duplicate recordings. Do not split adjacent frames or duplicates of the same recording into rule creation and test.
2. Keep the four filming intents for evaluation only, and do not force fixed reaction options on the model's input or output. Decide by what criteria freely generated interpretations are evaluated.
3. Settle the robot action list, and check whether there are scenes for evaluating the appropriateness of each action, such as giving water or tidying drinks. The files checked so far are not recorded as having separate test scenes for "studying with a drink already there" or "finishing studying".
4. Wire single-camera video input, fact records, initial rule creation, reaction analysis, rule revision and test runs.
5. Make concrete inverse planning's goal candidate generation, state transitions, cost and score computation, and handling of unconfirmed results, then compare.
6. Store the real model inputs and responses, rule changes and evaluation results. The first run target is 2026-11-03; currently it is before implementation and comparison runs.

## Related material

- [Video list and review evidence](../../preliminary/2026-11-02_drink-handoff-videos/video_inventory_2026-11-02.json)
- [The team review ticket](https://github.com/2026-SWE/docs/blob/main/03_Sprints/Sprint-01/Tickets/S01-PSJ-01_선제적-도움의-간섭도와-개인화-방식-검토.md) (ticket: reviewing the intrusiveness and personalisation of proactive help)
- [Personal daily progress log](https://github.com/2026-SWE/docs/blob/main/03_Sprints/Sprint-01/Daily/PSJ.md)
- [The original paper](https://arxiv.org/html/2610.21211v1)
- [Foundational inverse planning research](https://dspace.mit.edu/entities/publication/2e23673d-f720-4720-98bc-6db894ba27e1)
- [November 1 personal preference model proposal](presentations/reflect-fsm-personal-preference-slides.md): material explaining the earlier discussion, not material containing these filming results or implementation outcomes.
