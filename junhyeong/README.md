# Junhyeong's Research — Two Ideas That Did Not Fit the Final Project

## Starting point

In our team project (a home where the LG CLOiD home robot helps people before they ask), I tried two ideas on top of the habit-memory structure. The first was a decision model that lets the VLM only observe and lets code decide with probabilities, so that decisions are stable and explainable. The second was a coach mode for users with developmental disabilities, who need help keeping essential habits such as taking medicine.

Both were tested and both were discarded: neither fit the final project. The code stays in the repository history, and only the write-ups are kept here.

## Terms to know first

| Term | Meaning |
|---|---|
| Habit-memory method | The method of the paper we followed: the robot reads photos together with its habit memory to decide whether to help, and at the end of each day revises the memory using that day's log |
| POMDP | A way to decide under uncertainty. The robot keeps a probability (belief) about what it cannot observe directly and picks the action with the best expected value |
| Habit memory (FSM) | A rule table that splits the day into stages and attaches "when this, this help" rules to each stage |
| COACHI | The coach mode I built: a care profile with its own seed FSM, habit records and rule-based actions, for users with developmental disabilities |

## How my thinking developed

### 1. Can a POMDP make the habit-memory method's decisions steadier? (November 3)

In the habit-memory method the VLM decides the trigger and the task in one call, so the same input can give different answers. I wanted to see whether letting the VLM only observe, and letting code decide with probabilities, would give stable and explainable decisions.

I split one 22-second video of a man drinking coffee into 2-second windows and had Qwen3.5-27B describe each window (11 calls). Code fired the trigger from time plus a belief about the person's place and activity, and picked tasks out of 20 by expected value (P(trigger) × P(wanted)). The rewards followed Kostavelis et al., A POMDP Design Framework for Decision Making in Assistive Robots (2017). At the end of each day it compared the chosen tasks with an answer set and edited the FSM. I ran the same video as three days.

The answer tasks were 0 (turn on the induction), 1 (photo of the fridge) and 2 (check the dishwasher). On day 1 it chose 0, 1, 2 plus 7, 8 and 12. Tasks 8 and 12 came from the initial FSM, which had copied the habit sentence word for word. That night reflection added 1 and 2 and removed 8, and held 12 because the evidence against it was still weak. On day 2 it chose 0, 1, 2 and 7 (a monitoring task with a low threshold), and task 12 was removed that night. On day 3, after task 7 had been rejected twice, the chosen tasks matched the answer exactly.

I discarded it anyway. It was tested on a single short video with a fixed answer set, and the probabilities and rewards had to be set by hand for every task. The final design (noonchi) uses a user FSM with an LLM trigger picker instead.

Folder: [2026-11-03_pomdp-judge-model](2026-11-03_pomdp-judge-model/)

### 2. Can noonchi also serve users with developmental disabilities? COACHI mode (November 22)

I wanted to check whether noonchi could act on appliance signals and make sure essential habits are kept. I copied noonchi, added the care profile, and streamed 9 AI-generated videos (6 appliance scenes, 3 medicine-taking scenes) to the server as a phone would. The VLM and the decision model were OpenAI `gpt-5.4-mini`.

Two scenarios worked: the fridge door opening led to preparing a cup and a plate, and an essential habit (medicine) led to bringing medicine and water without asking (the habit records were entered by hand). Recording medicine-taking from video was recognized in only 1 of 9 runs. Following and watching when the user leaves the table mid-meal failed, and so did clearing the table after the user finishes eating and watches TV. Watching beside the user after a plan was not confirmed.

I discarded it. The meal state could not be kept once the user left the view, medicine-taking was rarely recognized, and the mode needed its own copy of the whole app.

Folder: [2026-11-22_coach-mode-video](2026-11-22_coach-mode-video/)

## What went into the final product (noonchi)

Nothing from these two experiments was moved into noonchi. The POMDP model was replaced by the user FSM with an LLM trigger picker, and the coach mode stayed in its own copy. The app copy is in commit `0f7d576`, and the code and run records are in `43f3fed`.

## Open problems

- A decision method that does not need probabilities and rewards set by hand for every task.
- Keeping the meal state when the user leaves the camera's view.
- Recognizing medicine-taking from video (1 of 9 runs).
- Serving a different kind of user without a separate copy of the whole app.

## Experiment list

| Date | Experiment | Inputs | One-line result | Folder |
|---|---|---|---|---|
| 11-03 | Habit-memory decision model with a POMDP | One 22-second coffee video run as three days, Qwen3.5-27B | By day 3 the chosen tasks matched the answer; discarded because the probabilities had to be hand-set per task | [2026-11-03_pomdp-judge-model](2026-11-03_pomdp-judge-model/) |
| 11-22 | COACHI mode (users with developmental disabilities) | 9 AI-generated videos, gpt-5.4-mini | Two scenarios worked, medicine recorded in 1 of 9 runs, two scenarios failed; discarded | [2026-11-22_coach-mode-video](2026-11-22_coach-mode-video/) |

## Also included

- Four real videos for Seokjun's cup-clearing experiment (11-18). I recorded them at his request; see [seokjun/experiments/2026-11-18_real-video-cup-clearing](../seokjun/experiments/2026-11-18_real-video-cup-clearing/).
- Only the write-ups are kept. The generated videos and frames are not uploaded.
