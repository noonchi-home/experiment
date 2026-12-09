# Jeong-O's Research — From the Photo Answer to the Robot's First Step

## Starting point

In our team project (a home where the LG CLOiD home robot helps people before they ask), my two experiments both looked at where time and variation come from between a photo and the robot's first movement. One was the form of the photo AI's answer, the other was the wait between "the agent decides to clear the cup" and "the robot starts moving".

The photo AI writes free sentences, so the same scene is described differently each time. That makes photos hard to compare and hard to use in conditions. And the agent only called the planning mode after deciding to clear the cup, so the robot stood still until the plan came out. I measured both on the demo recordings.

## Terms to know first

| Term | Meaning |
|---|---|
| Scene graph (keyword) | The photo AI answers as `{subject, relation, object, place}`, every value from a fixed vocabulary (enum), with no free text |
| World State / user FSM | The state of the home the agent reads, and the state machine that tracks the resident (for example sitting, drinking, away from the table) |
| Planning mode | The LLM call that turns "clear the cup" into robot steps (go, pick, go, put) |
| `reasoning_effort` | How much the model thinks before answering. `none` is the lowest value the API accepts |
| Prompt cache | Reuse of an identical long prompt prefix by the API. A hit makes the call cheaper and faster |
| SSOT #12 / #15 | Items of the team's planning document: #12 helping when the user's state changes, #15 choosing the execution timing from the user's state |

## How my thinking developed

### 1. Can the photo AI answer in a fixed vocabulary? (December 2)

When the VLM writes free sentences, the same scene is worded differently every time, which makes it hard to compare photos or use the answer in a condition. If it writes only words from a fixed list, the same scene always gives the same words, and the World State and the user FSM can use it directly. I measured speed and accuracy.

I asked gpt-5.5 about 58 photos from three demo-recording segments in two forms, with `reasoning_effort` set to `none` and `low`. A was the current form (object-state pairs, a household field, free sentences). B was the keyword scene graph. That made 232 calls, with 6 concurrent requests and 0 errors.

B caught the key events as well as A. The pouring in 07 and the TV turning off at 16.77 s in 02 were caught only by B. B answered about twice as fast (median 2.3 s against 4.4 s) with a third of the output (103 tokens against 347), and the same-moment photos got the same answer more often (4 of 8 for B against 1 of 8 for A). B (none) never invented a cup. Thinking tokens were close to zero for both, so the speed difference comes from output length, and `low` did not improve accuracy: B low invented cups at 50.27 s and 51.74 s. Both forms misread the black screen while the TV was turning on as off.

B has weak spots. The `place` of a held object flipped between `hand` and `dining_table` in the same moment, there was no word for the cup's contents, and there was no slot for "the same person came back and uses the same cup" (A could not answer that relation in 07 either).

I decided to switch NOONCHI's VLM answer to B, adding contents words, a "held means in hand" rule, and a "same person, same place cup is the same cup" rule, and then rerun demos 01 to 09.

Folder: [2026-12-02_vlm-ontology-scene-graph-ab](2026-12-02_vlm-ontology-scene-graph-ab/)

### 2. Can the plan be ready before the decision? (December 2)

Until then the agent called the planning mode only after deciding to clear the cup, so the robot stood still even after the decision. In demo 04 that wait was 13 seconds. SSOT #15 has "leaving the seat → prepare the plan". I measured how much of the wait is removed if the plan is made the moment the user leaves.

Changes: when the user FSM moves to away (`cup_left`), the planning mode is called once to make the cup-clearing plan ahead of time. The "check inside the cup" decision runs only the front of that plan (go, look from above). The "clear the cup" decision does not plan again; if the robot is still at the table, it continues with the remaining steps (pick, go, put). The prepared plan is used only while the target relation (the same cup on the same surface) still holds, and is dropped when the user uses the cup again.

I replayed the demo 04 recording once before and once after (gpt-5.5 for both the scene VLM and the planning mode, FSM V2). From "clear the cup" decided to the robot lifting the cup fell from 13.25 s to 2.77 s, and from decision to plan ready from 13.13 s to 0.14 s. Planning-mode calls per cup fell from 3 (16.6 s of model time) to 1 (5.4 s). One thing got worse: from "check inside the cup" to the first step went from 4.25 s to 6.27 s. Both runs received the same plan (257 output tokens), and the prompt cache hit 4,736 tokens before and 0 after, so the plan size is not the cause. 2.6 s still remains between plan ready and lifting, and it sits in the start of execution, not in the planning mode.

Folder: [2026-12-02_preplan-on-leave](2026-12-02_preplan-on-leave/)

## What went into the final product (noonchi)

- The keyword scene graph is in noonchi `main` as keyword mode (`src/brain/keyword/`, `src/world/state/scene-graph.ts`, PR #6).
- The pre-planning result is written into the SSOT meaning of #12, #15, #8 and #9 (the plan is made once when the user leaves and split into a front part and a remaining part, and "prepared plan" now exists in code as something that can be cancelled). The cancelling itself was not measured. Whether the pre-planning code is in noonchi `main` is not recorded here.

## Open problems

- Only one recording and one run each: 58 photos asked once, and demo 04 replayed once before and once after.
- Demos 08 and 09 (FSM V3) are not measured: after the check the robot returns to its waiting spot and uses the same plan from the start when the user watches TV.
- The model is gpt-5.5 in both experiments, while SSOT #11 names Qwen3.5-27B for reasoning.
- The scene graph still needs contents words and the two rules above, and the black screen while the TV turns on is misread by both forms.

## Experiment list

| Date | Experiment | Inputs | One-line result | Folder |
|---|---|---|---|---|
| 12-02 | Photo answers as a keyword scene graph (gpt-5.5 A/B) | 58 demo-recording photos in 3 segments, 232 calls | The scene graph catches the key events as well as the current form, answers 2× faster with 1/3 of the output; never invented a cup at `none` | [2026-12-02_vlm-ontology-scene-graph-ab](2026-12-02_vlm-ontology-scene-graph-ab/) |
| 12-02 | Preparing the cup-clearing plan when the user leaves | Demo 04 replayed once before and once after, gpt-5.5 | Decision → lift 13.25 s → 2.77 s; planning calls per cup 3 → 1; "check inside the cup" wait 4.25 s → 6.27 s | [2026-12-02_preplan-on-leave](2026-12-02_preplan-on-leave/) |

## Also included

- The photos are not in the repo because it is public. The recordings are referred to by SHA-256 in the scripts.
