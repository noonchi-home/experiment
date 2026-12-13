# Claude discussion log · 2026-11-03 (Korea time)

## What to pick up now

Current goal: with the real drink videos, run **the basic paper method (reflect FSM) experiment first**. How to compute inverse planning is decided later (decided).

**Next action:** for each video, decide the answer time "when handing it over is right" and "which videos are used for rule writing and which for testing". After that, carry out the "code changes needed for the basic paper method" below once approved.

**Not done in this conversation:** code changes, creating config files, model calls, unit tests, GitHub publishing. `ai/` is at HEAD `cd290d5`, unchanged (checked with `git status --short` just before saving). The only file made this time is this log.

## Confirmed

1. The inverse planning method is decided later. For now it is the basic paper method experiment.
2. The list of 10 robot actions is confirmed. "Do nothing (-1)" is always there outside the list, as in the paper. In the actual file they will be written in the paper's English sentence form (`Pick up <object> and place it <location>.`); not made yet.

| No. | Action | Answer scene in the current videos |
|---|---|---|
| 1 | water bottle → next to the person | yes |
| 2 | can → next to the person | yes |
| 3 | empty water bottle → bin | no (no scene of finishing a drink) |
| 4 | empty can → bin | no |
| 5 | book → next to the person | no (distractor) |
| 6 | book → storage spot | no (distractor) |
| 7 | laptop → next to the person | no (distractor) |
| 8 | laptop → storage spot | no (distractor) |
| 9 | cup → next to the person | no (object not in the videos) |
| 10 | tissue → next to the person | no (object not in the videos) |

- From the 12 first proposed, "water bottle → storage spot" and "can → storage spot" were removed. Result: the answer for refusal scenes can only be "do nothing", and the evaluator does not need to decide separately whether "tidying away after a refusal is right".
- Limitation: only actions 1 and 2 have clear answer scenes. To see whether 3 and 4 are hit, a new scene must be filmed of "finishing a drink and leaving the empty can or bottle on the desk". 9 and 10 are objects not in the videos, so as tests they may be weak.
- Object evidence: from the earlier review photos (`~/AppData/Local/Temp/reflect_fsm_video_review_xrai35sl/`), 12 sample frames from 4 videos (193223629, 193230597, 193849182, 193444737) were viewed. Objects seen: laptop, book, can, water bottle, chair, wall screen. The other 6 videos and the scenes between samples were not viewed.

## Confirmed from the paper text (the text, not memory)

Basis: pages 4–6 and appendices E and F of `reflect-fsm-experiment/papers/2610.21211v1.pdf`, and the 7 prompts in `ai/prompts/paper/`.

- The robot action list is fixed in advance (6 in the paper). The executor π0.5 is trained with 10 demonstrations per action.
- Rule writing (reflection, F.1–F.4) does **not** include the robot action list. The action list slot ("Available Tasks", `{tasks_block}`) is only in the action selection prompts (E.1–E.3). The prompt files in the repository are the same.
- Reflection writes the moves the person in the video made as free sentences, and action selection reads those rules as "reference material" and picks a list number or -1. In the paper, the morning routine was built as "6 moves people make = 6 robot actions", so the two lined up.
- Action selection: runs every second, 5 frames at 2-frame spacing from 1 fps video (the last 8 seconds).
- Claude's opinion (not explicitly confirmed): in the basic paper method, the robot list is not put into rule writing; putting it in makes a condition different from the paper. As a result, rules are expected to be made only from moves the person made (fetching a drink, putting things back where they were in the refusal scene); not checked with real model results.

## Code changes needed for the basic paper method (findings, not implemented)

1. There is no code in `ai/` that cuts video into frames (searched `ffmpeg|cv2|VideoCapture|.mp4`; only the video list JSON came up) → write new.
2. `ai/reflect_fsm/observations.py` requires two different photos, left and right → add single-camera input.
3. The prepare command in `ai/reflect_fsm/__main__.py` supports building from scratch (build), but saving in `ai/reflect_fsm/memory_store.py` (`commit_reflection`) only accepts update results → needs connecting.
4. Saved memory applies only to the next calendar date, and the runner checks that the video time is that date. All videos were filmed on November 2 → don't fake dates; manage by round number.
5. `ai/reflect_fsm/reflection_experiment.py` is fixed to the 3 breakfast tests (`wakeup`, `seated_without_milk`, `seated_with_milk`) → write a new run flow for the drink experiment.
6. The same runner stops when human feedback is empty → change it for runs without feedback (the paper prompt says feedback "may be absent").

Not changed: the paper prompt texts, action selection, model calls, result format checks. The "two cameras" sentence and the action list are handled through the scenario config file (the sentence replacement feature of `ai/reflect_fsm/scenarios.py`).

## Not decided yet

1. The answer time for each video (intervention window) and the video split (rule writing / update / test); to be decided by the author. Converting video to frames is done automatically by code. Claude marking candidate times for confirmation is also possible.
2. Whether to keep the 2-second spacing for action selection. Problems: the first 8 seconds of a video cannot be judged (the solo videos are 13.5 s and 16.5 s), and moves under 1 second may be missed. If changed, apply to all comparison conditions and record it as "a difference from the paper". Decide after measuring the cue times.
3. Who writes the "day summary" (what the person and robot did, in time order) required for rule updates.
4. Whether to join the two solo videos (laptop + can, reading + water) into one "day".

## Cautions before running (unchecked)

- The paper's update prompt (F.4) has the sentence "if a rule fired but the action was inappropriate, delete it". One refusal video could delete the whole "give a drink" rule. The same prompt also says "lean toward keeping more rules", so whether it actually deletes is only known by running it.
- Of the 5 comparison conditions in the research document, no. 1 is the "basic paper method". No. 2 (adding analysis only, without inverse planning) is the condition for separating the effect of added steps from the effect of inverse planning.

## Inverse planning literature, re-searched (for the later decision)

Within this search (4 searches, 4 original pages), **no robot-help study doing inverse planning on real filmed video was found.** Not an exhaustive survey.

| Paper | Test material | Likelihood computation | How well checked |
|---|---|---|---|
| Baker·Saxe·Tenenbaum 2009 (Cognition) | moving shapes in simple mazes | a rational planning model used in reverse | MIT DSpace abstract text |
| MMToM-QA 2024 (ACL) | VirtualHome-Social virtual home videos, not real footage | GPT-J 6B / LLaMA 2 7B further trained on human activity data | arXiv original |
| CLIPS 2024 (AAMAS) | grid games, VirtualHome | a language model scores the likelihood of what a person says | search summary only |
| AutoToM 2025 (NeurIPS) | 5 existing test sets | a language model generates hypotheses; inverse planning automated | search summary only |
| LIRAS 2025 (arXiv 2506.16755) | cognitive science tasks; whether real photos are used is unchecked | inverse planning after turning images and text into symbols | intro page only |
| BALI 2025 (arXiv 2512.04453) | virtual cooking + 3 real robot arm trials | language model judgement scores; not called inverse planning | arXiv original |

Correction: an earlier answer said MMToM-QA "turns video into text states and scores likelihood with a language model", but in the experiments the simulator's ground-truth segmentation and 3D poses were used instead of video recognition, and the language model was further trained on 1,000 ground-truth videos. Our experiment has neither.

Links: https://dspace.mit.edu/handle/1721.1/60852 · https://arxiv.org/html/2401.08743v2 · https://ifaamas.org/Proceedings/aamas2024/pdfs/p2094.pdf · https://arxiv.org/abs/2502.15676v1 · https://arxiv.org/abs/2506.16755 · https://arxiv.org/html/2512.04453v1

## Communication notes

- When several questions come at once, answer each briefly and leave only one question at the end.
- Answer paper content from the text, not memory (requested).
- The earlier handoff text: `.ai-collab/notes/codex_to_claude_2026-11-03.md`. The latest research description: `ai/docs/research/personal-preference-model-research-direction.md` (this decision is not reflected yet).
