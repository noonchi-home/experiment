# Text-version prompts (`prompts/text`)

The 4 system prompts given to the AI in the night step, and 2 used only for scoring experiment ② (`matching.txt`, `predictor_text.txt`). Every run records the fingerprint (sha256) of the files it used (`reflect_fsm/text_messages.py`). The paper's originals (`prompts/paper/`) are never edited. Plan: the implementation plan of 2026-11-14 for self-reflection FSM with 80% and a p-value (kept locally, not in this repository).

| File | Step | Receives | Returns | Paper original |
|---|---|---|---|---|
| `moments.txt` | build the moment list | one piece of the record (a line every 2 s), the activity going on at the last line of the previous piece (the sentence only, no time) | a moment list: time, kind (start / end / moment, a brief moment), content | none (newly written) |
| `reflector_text_build.txt` | first-night self-reflection | the robot's task list, the day's moment list | a candidate FSM (1–3 trigger candidates per rule) | edited from `reflector_fsm_build.txt` |
| `reflector_text_update.txt` | self-reflection from the next day on | the robot's task list, the day's moment list, the FSM so far, the check results, feedback | a candidate FSM | edited from `reflector_fsm_update.txt` |
| `marking.txt` | find the times of candidates | state descriptions, the candidates to find (with their state), the actions to find, the day's moment list | the times the candidates and actions happened, spans when the person was not visible | none (newly written) |
| `matching.txt` | night scoring: pair up candidates (scoring only, not an input of the night step) | the answer table's event list (event names and the sentences used in the record), numbered candidate sentences | for each candidate number, the one event name of the same moment; null if none or unclear | none (newly written) |
| `predictor_text.txt` | day scoring: follow the next day's record and choose whether to help now (scoring only) | the last 5 record lines (2 s apart; the time of the last line is now), the FSM for the predictor, the robot's task list | one scene sentence, one reason sentence, a task number (-1 for no help) | edited from `predictor_fsm.txt` |

## Where the paper's originals were changed

Line numbers are lines of the paper's original file. Lines not listed are unchanged (no trigger on the same object, only signals the person would show even if the robot helped count as triggers, splitting states, transitions, choosing the first state, etc.).

### `reflector_text_build.txt` ← `prompts/paper/reflector_fsm_build.txt`

| Original line | Change | Reason |
|---|---|---|
| 1 | observing → reading a record of | reads a text record instead of photos |
| 5–7 | desk → the whole home (dining table, kitchen with a dishwasher, desk, sofa, bed and desk lamp), storage places and the dishwasher | fits the home of the synthetic records. Same meaning as the wording changed in the four-day experiment scenario (`scenarios/routine/scenario.json`) |
| 11–12 | lights-off help added; switch-off added after pick-and-place | the task list has turning off the room light and desk lamp (as in the four-day experiment) |
| 14–17 | video → the robot's task list + the check window + the day's moment list | text version. For the check window see "Fixed numbers" below |
| 20 | training video → today's moment list | text version |
| end of the Task section (new line) | 1–3 candidates per rule; explains that every night they are checked with numbers and only those that pass go to the robot | the 80% and p-value step we add |
| 30 | rule = (trigger candidates, action) | candidate list |
| 34 | (trigger, action) pair → rule | candidate list |
| 44–50 | video → moment list; switch-off actions are written out again too | text version, as in the four-day experiment |
| 51–54 | actions are copied verbatim from the task list (sentences describing objects and destinations removed) | time marking can only pair actions if the sentences are exactly the same |
| after 54 (new lines) | how to write a candidate: a moment within the check window before the action, a single moment of the moment list, short and self-explanatory, the start or end of an ongoing activity | candidates were set to be single moments. A moment earlier than the window always fails the check |
| 64 | video → moment list | text version |
| 72–73 | "on the desk" removed | the home is not just a desk |
| 79–85 | trigger (one line) → triggers (1–3), action verbatim from the task list (including the form `Turn off the <object>.`) | candidate list, the action forms of the four-day experiment |
| 95 | `"trigger"` → `"triggers": [...]` | candidate list |

### `reflector_text_update.txt` ← `prompts/paper/reflector_fsm_update.txt`

| Original line | Change | Reason |
|---|---|---|
| 1, 5–7, 11–12 | same as build | |
| 14–19 | input: video + summary → the robot's task list, the check window, the moment list (the robot did nothing today), the FSM so far, the check results, feedback | text version + the check results were put into self-reflection |
| 22–23 | video, summary → moment list, check results | same reason |
| end of the Task section (new line) | the same candidate explanation as build | |
| 33, 36 | same as build lines 30 and 34 | |
| 44–52 | video/summary → moment list, switch-off included, actions verbatim from the task list | same as build |
| 59, 61 | video/summary → moment list, switch-off included | text version |
| after 60 (new line) | existing state names (ids) are kept letter for letter. If a stage seen today already exists as a state, that state is used (its description may be polished). Renaming a state turns all its candidates into new ones | the same stage keeps yesterday's name (2026-11-14). Check results are tied to the pair "state name + candidate wording". This sentence is not in the paper (the paper does not count per state across days) |
| after 65 (new line) | existing candidate wording is never changed (a change makes it a new candidate, and all past days must be searched again) | the original line 69, "keep the original signal", adapted to candidate lists. At first it said "counts restart from 0", but the real code searches past days again and counts, so it was corrected on 2026-11-15 |
| 66–69 | "append with or" → "if there are fewer than 3 candidates, add a new one (a moment within the check window before the action)" | candidate list |
| after 69 (new lines) | how to use the check results: appeared 3+ times but under 80% → may be replaced; appeared fewer than 3 times → not replaced; at most 3 | it was decided that candidates that keep failing can be replaced |
| 72–73 | video → moment list | text version |
| 79–95 | same as build | |

### `predictor_text.txt` ← `prompts/paper/predictor_fsm.txt`

| Original line | Change | Reason |
|---|---|---|
| 5–7 | desk → the whole home (dining table, kitchen with a dishwasher, desk, sofa, bed and desk lamp), storage places and the dishwasher | the same home as the self-reflection prompts |
| 12 | one more line of lights-off help, and switch-off after pick-and-place | the task list has turning off the room light and the desk lamp (same as the self-reflection prompts) |
| 15–18 | camera photos (one per second, two rear cameras joined side by side) → observation record lines (one every 2 s, `HH:MM:SS \| sentence`, the time of the last line is now) | text version: synthetic record lines instead of photos |
| 22–24 | frames → record lines, final frame → last line | text version |
| 29 | "on the desk" removed | the home is not just a desk (same as the self-reflection prompts) |

- The rest is unchanged. The original lines 41–44, "the memory (FSM) is a reference; even if the state or signal wording does not match exactly, the action may be taken if it fits the current scene", were kept too, to stay exactly like the paper's predictor. Because of this sentence a breakfast rule might be used during study time; day scoring shows whether that actually happens.
- How many lines to include (`{window}`), the FSM (`{fsm_block}`) and the task list (`{tasks_block}`) are filled in at run time, as in the paper. 5 lines cover now back to 8 s ago, the same time as the paper's 5 photos 2 s apart.
- The answer form (one scene sentence, one reason sentence, a task number) is also the paper's.

## Fixed numbers and assumptions (to be confirmed)

- **Check window:** no number is written in the prompt text. The value in the calculation code (`FOLLOW_SECONDS` in `reflect_fsm/trigger_check.py`, now 5 minutes) is inserted into the self-reflection input automatically (`reflect_fsm/text_messages.py`). Changing the 5 minutes means changing one place in the code, and the prompt and the calculation cannot drift apart. The 5 minutes itself is a provisional value.
- **When a candidate may be replaced:** appeared 3+ times and under 80%. The plan only said "candidates that keep failing".
- **Time marking:** if the same candidate appears again within 10 seconds, it counts once (a break such as briefly turning the head).
- **Moment list:** one or two lines (4 s or less) make a brief moment; anything longer gets two lines, a start and an end.
- **Record sentence form:** each line describes the whole scene (posture, activity, nearby objects) and repeats what was just done for a few seconds. The real prediction model's observation sentences (`artifacts/routine_vllm_fsm_2026-11-04`) look like that. So two lines were put into `moments.txt`: "posture and nearby objects are not activities" and "a line repeating what was just done is not a new activity" (2026-11-16, after the synthetic records were rebuilt in the real sentence form).
- **Finding tasks (`marking.txt`):** tasks are written from the robot's point of view, so they count even in other words when the person produced the same result themselves. Cases with a different place name ("next to the person" = within reach of where that person is) and a different or more specific object name (only for the same object) are written out, and a moment where nothing changes (putting down an object just used) is not counted. This home's furniture and light names were deliberately left out. They were added because on day 1 of experiment ② (2026-11-16), 4 cups put on the dining table or desk and "turning off the ceiling light" were not found as "put the cup next to the person" and "turn off the room light".
- **Piece boundaries:** each piece writes all starts and ends within itself. An activity lasting to the end of a piece is written as ending at its last line and starting again at the first line of the next piece; if the sentence is the same, the code (`join_parts` in `reflect_fsm/daily_run.py`) joins them into one. The next piece receives only the sentence of the activity going on at the last line of the previous piece. At first the "activity already going on" was passed with its start time, but on the first night of experiment ② (2026-11-15) the AI copied that start time as an end time and the list's times went backwards, so it changed. Answers with times outside the piece are rejected.
- **"The robot did nothing today":** for the synthetic-record tests. Once the robot really starts helping, its actions must be put into the input too.
- **Home description (Environment):** fitted to the home of the synthetic records. Change it if the real home differs.
