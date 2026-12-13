# Text-version prompts (`prompts/text`)

The 4 system prompts given to the AI in the night step (2 for self-reflection, 1 for time marking, 1 for chunking). Every run records the fingerprint (sha256) of the files it used (`reflect_fsm/text_messages.py`). The paper's originals (`prompts/paper/`) are never edited. Plan: the implementation plan of 2026-11-14 for self-reflection FSM with 80% and a p-value (kept locally, not in this repository).

| File | Step | Receives | Returns | Paper original |
|---|---|---|---|---|
| `reflector_text_build.txt` | first-night self-reflection | the robot's task list, the day's record (one line per record interval) | a candidate FSM (1–3 trigger candidates per rule) | edited from `reflector_fsm_build.txt` |
| `reflector_text_update.txt` | self-reflection from the next day on | the robot's task list, the day's record (one line per record interval), the FSM so far, the check results, feedback | a candidate FSM | edited from `reflector_fsm_update.txt` |
| `chunking.txt` | turn a day's record into chunks (new on 2026-11-18, real-video experiment) | the day's record (one line per record interval) | a list of activity chunks (start, end, one sentence) | none (newly written). Lines continuing the same activity, and lines repeating what was just done, are grouped into one chunk. The example sentences use a scene not in our records (folding towels) |
| `marking.txt` | find the times of candidates | state descriptions, the candidates to find (with their state), the tasks to find, the day's record (one line per record interval) | the times the candidates and tasks happened, spans when the person was not visible | none (newly written) |

## Where the paper's originals were changed

Line numbers are lines of the paper's original file. Lines not listed are unchanged (no trigger on the same object, only signals the person would show even if the robot helped count as triggers, splitting states, transitions, choosing the first state, etc.).

### `reflector_text_build.txt` ← `prompts/paper/reflector_fsm_build.txt`

| Original line | Change | Reason |
|---|---|---|
| 1 | observing → reading a record of | reads a text record instead of photos |
| 5–7 | desk → the whole home (bed and desk lamp, window curtains, dining table, kitchen with a dishwasher and fridge, sofa with a TV and side table, desk), storage places and the dishwasher | fits the home of the synthetic records. Curtains, fridge and TV were added for the morning-hour records (2026-11-16) |
| 11–12 | lights-off and curtain-opening help added; switch-off and opening added after pick-and-place | the task list has turning off the room light and desk lamp (as in the four-day experiment) and opening the curtains (2026-11-16) |
| 14–17 | video → the robot's task list + the check window + the day's record (each line gives posture, activity and nearby objects; what was just done is repeated for a few lines; one activity spans several lines) | text version. For the check window see "Fixed numbers" below |
| 20 | training video → today's record | text version |
| end of the Task section (new line) | 1–3 candidates per rule; explains that every night they are checked with numbers and only those that pass go to the robot | the 75% and p-value step we add (80% until 2026-11-18) |
| 30 | rule = (trigger candidates, action) | candidate list |
| 34 | (trigger, action) pair → rule | candidate list |
| 44–50 | video → record; switch-off actions are written out again too | text version, as in the four-day experiment |
| 51–54 | actions are copied verbatim from the task list (sentences describing objects and destinations removed) | time marking can only pair actions if the sentences are exactly the same |
| after 54 (new lines) | how to write a candidate: a moment within the check window before the action, a single moment in the record, short and self-explanatory, the start or end of an ongoing activity | candidates were set to be single moments. A moment earlier than the window always fails the check |
| 64 | video → record | text version |
| 72–73 | "on the desk" removed | the home is not just a desk |
| 79–85 | trigger (one line) → triggers (1–3), action verbatim from the task list (including the forms `Turn off the <object>.` and `Open the <object>.`) | candidate list, the action forms of the four-day experiment |
| 95 | `"trigger"` → `"triggers": [...]` | candidate list |

### `reflector_text_update.txt` ← `prompts/paper/reflector_fsm_update.txt`

| Original line | Change | Reason |
|---|---|---|
| 1, 5–7, 11–12 | same as build | |
| 14–19 | input: video + summary → the robot's task list, the check window, the day's record (the robot did nothing today), the FSM so far, the check results, feedback | text version + the check results were put into self-reflection |
| 22–23 | video, summary → record, check results | same reason |
| end of the Task section (new line) | the same candidate explanation as build | |
| 33, 36 | same as build lines 30 and 34 | |
| 44–52 | video/summary → record, switch-off included, actions verbatim from the task list | same as build |
| 59, 61 | video/summary → record, switch-off included | text version |
| after 60 (new line) | existing state names (ids) are kept letter for letter. If a stage seen today already exists as a state, that state is used (its description may be polished). Renaming a state turns all its candidates into new ones | the same stage keeps yesterday's name (2026-11-14). Check results are tied to the pair "state name + candidate wording". This sentence is not in the paper (the paper does not count per state across days) |
| after 65 (new line) | existing candidate wording is never changed (a change makes it a new candidate, and all past days must be searched again) | the original line 69, "keep the original signal", adapted to candidate lists. At first it said "counts restart from 0", but the real code searches past days again and counts, so it was corrected on 2026-11-15 |
| 66–69 | "append with or" → "if there are fewer than 3 candidates, add a new one (a moment within the check window before the action)" | candidate list |
| after 69 (new lines) | how to use the check results: appeared 3+ times but under 75% → may be replaced; appeared fewer than 3 times → not replaced; at most 3 | it was decided that candidates that keep failing can be replaced |
| 72–73 | video → record | text version |
| 79–95 | same as build | |

## Fixed numbers and assumptions (to be confirmed)

- **Check window:** no number is written in the prompt text. The value used in the calculation is inserted into the self-reflection input automatically (`reflect_fsm/text_messages.py`). The default is 5 minutes (`FOLLOW_SECONDS` in `reflect_fsm/trigger_check.py`), changeable at run time with `--window-seconds` (1 minute for the real-video experiment, whose days are 5 minutes long; 2026-11-18). It is written to `done.json` every night and prevented from mixing within one run folder. The 5 minutes itself is a provisional value.
- **Record line interval:** the code inserts the record's real interval into "one line every {line_step}" in three prompts ("2 seconds" for a 2-second record, "second" for a 1-second record). It used to say "2 seconds" (changed 2026-11-18).
- **When a candidate may be replaced:** appeared 3+ times and under 75% (the same number as the pass bar). The plan only said "candidates that keep failing". It was 80% along with the pass bar, and on 2026-11-18 both were lowered to 75% (`RATE_MIN` in `reflect_fsm/trigger_check.py`), because the AI had discarded a correct signal followed 3 times out of 4 for being under 80%.
- **Time marking:** if the same candidate appears again within 10 seconds, it counts once (a break such as briefly turning the head).
- **Day length:** the synthetic morning record is 1 hour (1,800 lines at 2-second intervals); the real-video experiment about 5 minutes (280–300 lines at 1-second intervals). The whole record goes into self-reflection and time marking (2026-11-16).
- **Record sentence form:** each line describes the whole scene (posture, activity, nearby objects) and repeats what was just done for a few seconds. The real prediction model's observation sentences (`artifacts/routine_vllm_fsm_2026-11-04`) look like that. So the input descriptions of self-reflection and time marking state this form, and time marking says "a line repeating what was just done is that earlier moment, so do not count it again" (2026-11-16).
- **Finding tasks (`marking.txt`):** tasks are written from the robot's point of view, so they count even in other words when the person produced the same result themselves. Cases with a different place name ("next to the person" = within reach of where that person is) and a different or more specific object name (only for the same object) are written out. Answer times are accepted only if they are times of lines in the record (`validate_marks` in `reflect_fsm/contracts.py`). This home's furniture and light names were deliberately left out. They were added because on day 1 of experiment ② (2026-11-16), 4 cups put on the dining table or desk and "turning off the ceiling light" were not found as "put the cup next to the person" and "turn off the room light". A task's time is the line where the person starts walking over to do it. The AI first finds the moment the task was done, then goes back to the first line where the walking started (at first it was asked only for "the first line of setting off", but it marked curtains and lights 2–4 s late, so this changed on 2026-11-16). Reaching and grabbing were not included (decided 2026-11-17). Earlier, the moment the task was done was used, but then movements already on the way to the task, such as "goes towards the curtains", passed the check every time as signals followed by the action a few seconds later (2026-11-16, experiment ②). This keeps the paper's "the signal must appear before the user starts the task" in the counting.
- **"The robot did nothing today":** for the synthetic-record tests. Once the robot really starts helping, its actions must be put into the input too.
- **Home description (Environment):** fitted to the home of the synthetic records. Change it if the real home differs.
