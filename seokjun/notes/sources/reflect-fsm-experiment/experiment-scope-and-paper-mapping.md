# Paper reproduction scope and implementation criteria

The goal is to reimplement the paper's system with the configuration and settings stated in the original. What changes is the daily-life scenario and the robot execution part. The scenario changes to waking up in the morning, preparing milk, going out after the meal and tidying the dishes left behind, and the action choice that the judge passed to the robot executor is shown as text. The photos and results are reviewed to check whether the choice is appropriate.

Where the original states something, the original is the implementation contract. Implementation details that are not public are reconstructed in the direction that preserves the paper's behaviour, and the grounds and effects are recorded separately. It is not replaced with a simple concept demo or an arbitrarily simplified judgement program.

## Conditions set for this experiment

- The robot is not moved directly; the action to take is shown as text.
- Each judgement takes 5 photos covering the last 8 seconds, in time order.
- The user's habits are assumed already known, and an initial reflect FSM memory is provided. It is not described as the result of actually learning over 5 days. This starting condition does not mean the paper's memory creation and update functions are left out of the reproduction scope.
- "Gets up" is the scene of waking up in the morning and getting out of bed.
- Assume a habit of always drinking milk even when the breakfast food changes. In the wake-up scene, judge help preparing milk.
- When the meal is over and the user has gone out after tidying some things but the cup and plate remain, judge whether help moving them to the sink is appropriate.
- Since filming directly is hard while away, starting with a small set of synthetic photos is allowed.
- Use the paper's reflect FSM, that is, the memory structuring activity stages and help conditions.

## Implementation contract kept from the original

| Item | Paper content | Application in this experiment |
|---|---|---|
| recent observation | photos at the present and 2, 4, 6 and 8 seconds before, and the time of the last photo | keep the same time point selection and time-ordered input |
| judgement cycle | update the recent photo bundle every second from an observation stream at 1 photo per second | implement repeated judgement on the same timetable; running a single bundle is a check tool |
| cameras | for each time point, the left and right views of two cameras joined horizontally; wrist camera excluded from judgement | keep two-camera input; the existing single-camera example is not treated as material meeting the original's condition |
| reflect FSM procedural memory | initial stage, each activity stage's description, rules and links to next stages | keep the actual memory format from appendix pages 38 and 40, changing only the content to our scenario |
| using memory | the model interprets the whole memory as context | not replaced with a rule program that strictly matches stage or condition wording |
| action choice | one action that is appropriate now and immediately possible, or waiting; no action on objects the person is holding or touching | keep the choice rules, changing only the action list to fit the milk, cup and plate and the table and sink |
| judgement prompts | Appendix E's no-memory, list-memory and stage-structure-memory prompts | keep the originals and record only changes to environment, objects, places and action list as differences |
| output | observation is one sentence of observation, reasoning one short sentence of judgement grounds, task_index the chosen number or -1 for waiting | keep the original JSON output structure; show the action number as an action name for display and also store the raw response |
| judgement model | Qwen3.5-27B served with the vLLM model server, thinking disabled, temperature 0.3 | use the same model, serving method and generation settings as the default reproduction path; server address and hardware decided when preparing the implementation |
| memory creation and update | the same Qwen model, thinking enabled, temperature 0.3; once at the end of each day, using 200 photos evenly sampled from the day's observations plus the existing memory, action summary and feedback when present | include Appendix F's creation and update prompts and procedure in the implementation scope; only initial creation may be skipped when starting with memory already provided |
| memory during the day | fixed during the day; the end-of-day update is used the next day | memory is not modified arbitrarily at each judgement |
| robot execution | a separate robot control model carries out the chosen action | as specified, connect output that shows the action as text in place of the executor |

Paper basis: in the [original](https://arxiv.org/abs/2610.21211), the method description on pages 4–5, settings on pages 15–16, judgement prompts on pages 31–34, and memory creation and update prompts on pages 34–40. Page 31 explains the difference between the "1 photo per second" wording left in the prompt and the 2-second spacing between the actual input photos.

Switching to an OpenAI model is not part of the current original-paper reproduction path. If compared separately, it is split off as a model-change experiment. The API is the way the program calls the model and is distinct from the model name. No API authentication or model runs have been done yet.

The "1 photo per second" wording left in the paper's original prompt and the actual 2-second input spacing are both kept and recorded. In runs, photo selection follows the actual setting in Appendix A.2. The prompt wording is not quietly edited and then labelled as the original.

## Memory format for runs

Appendix F's memory has the following information. The English names are the field names actually used in the program.

- initial_state: the identifier of the starting activity stage.
- states: the list of activity stages. Each stage has an identifier called id and an explanation called description.
- each stage's rules: a list of trigger, an observable start condition, and action, a help action.
- each stage's next: a list of to, the next stage's identifier, and on, the transition event.

The public repository's pam-fsm.json is for web display and includes dates, explanations, new-item markers and a separate link list. That structure is not copied as is as the run memory format. When using the public example's content, it is moved into the appendix's actual format and the correspondence is checked.

The memory is not a controller that strictly enforces per-stage conditions. As in Appendix E.3, the model refers to the stage descriptions, rules and links as a whole and chooses a semantically appropriate action.

Appendix F's action sentences and allowed destinations also have original constraints, so when the sink is added, the environment description and destination mapping are changed together and recorded. The principles of making and updating rules based on observed human actions, reflecting user feedback, and not deleting existing rules just because they did not appear today are also kept.

## Separating what the original states from reconstruction

| Category | What it includes | Recording principle |
|---|---|---|
| stated in the original | model, input time points, two-camera joining, generation settings, memory format, judgement and update prompts | keep the original page numbers and originals |
| specified changes | the daily-life scenario, objects and destinations, replacing robot execution with text output, the start condition of already knowing the habits | record what was changed and why |
| implementation not public in the original | the parts real source needs, such as call wiring, file input/output, error response handling and detailed scheduling of repeated calls | separate facts confirmed in the original from inferred choices and record their effects |

Probability scores, action thresholds, further observation policies and arbitrary action priorities not in the original are not added as if they were the paper's algorithm. Action specifications and evaluation answers needed for new situations, such as tidying after going out, are marked as design due to the scenario change.

## Judgement process

1. Check the order and times of the 5 photos.
2. Prepare the reflect FSM memory holding activity stages and help conditions together with the list of possible actions.
3. Give the photos and memory to the model and have it choose one help action possible now, or waiting.
4. Store the raw response and the observation, action and grounds to show.
5. Compare with evaluation answers not given to the model, and allow review while looking at the photos.

This process describes the paper's behaviour. It does not assume the paper provided a separate habit score formula or a new learning loss function. The precision, recall and F1 introduced in the paper are metrics for evaluating choice results.

## State of the current photos

`data/wakeup` (kept in the local project; not published here) has 5 synthetic photos going from lying down, raising the upper body, sitting on the edge of the bed, standing up, to standing. The time given to each photo is not an actual filming time but a value assuming 2-second spacing.

This photo bundle is one wake-up input example. It assumes a single camera and does not yet have continuous per-second observation, so it is not complete as evaluation material with the original's two cameras and timetable. The whole meal and going out are not put into the same 8 seconds. Tidying after the meal is made as a separate observation stream. There are no results or performance scores from a separate judgement model looking at the current photos.

## Next work

1. Transfer the original prompts and memory format of the paper's Appendices E and F, and make a list for recording implementation choices not in the original.
2. Reimplement model calls, photo selection and two-camera joining, repeated judgement, memory creation and end-of-day updates, and storage of raw responses.
3. Fit only the environment, action list and initial memory to our scenario. Record the source as habits assumed known from the start.
4. Prepare small observation material matching two cameras and the original's timetable. Do not make answers that settle going out or forgetting just from the person not being visible.
5. Actually call the same Qwen model to check the original output format, and show actions as text.
6. Following the paper's judgement evaluation, compare no memory, memory with only conditions and actions, and memory with stages and links, on the same material. This comparison evaluates the reproduced system and does not replace the project's implementation scope.

Keeping the paper's format of choosing one action at a time makes tidying the cup and the plate separate actions. To keep the paper's one-action-per-time-point answer format, first set and record the criteria for choosing the answer in scenes where several actions are possible. If multi-answer evaluation is added, mark it as an evaluation method different from the original. Outputting an action as text does not change the observation data as if the object had actually been moved. In the action summaries used for memory updates too, output proposals are kept distinct from actions people actually performed.

Do not claim general performance from success on one wake-up case, and also check whether it chooses unnecessary help when it should wait. Response delay over time is evaluated after building continuous per-time-point input.

## Where earlier material is

The earlier material archive folder `reference/previous_work` (kept in the local project; not published here) keeps the earlier cup tidying design, related paper research, and model review and discussion records as they were. Earlier candidate models and text input proposals are records from that time and are not mixed with the current conditions.

The independent Claude answer requested on 2026-10-24 was not called because of an execution environment error at the time. That failure record is also kept as it was within the earlier material. It is kept distinct from other review records from earlier dates.
