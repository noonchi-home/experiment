> **Archived setup (2026-10-24). Current runs use the [setup starting at the table](../breakfast/README.md). The initial memory and settings in this folder are kept so that the source of past results can be checked.**

# Morning living scenario

This folder defines the living environment and existing habits fed into the paper's judgment method. The paper's original prompts stay as they are in `prompts/paper/`; only the sentences this scenario needs are changed, through the exact string replacement list in `scenario.json`.

`initial_fsm.json` is an initial memory split into living stages: in bed → morning starts → eating → meal finished → leaving, five stages. `initial_list.json` is an initial memory with the same three action rules without stages. Both are assumptions written by a person, not results the model learned by observing several days. "About day 5" was taken to mean that the habit already exists; no made-up number of observed days was recorded.

| Action no. | Action shown | Situation in the memory |
|---|---|---|
| 0 | Bring the milk next to the user | The person wakes up and gets out of bed in the morning, and the milk is still in its storage place. The habit of drinking milk applies even if the other food differs. |
| 1 | Bring the cup to the sink | After the meal ends and some of it is cleared, the person is seen actually leaving, and the used cup is still on the table. |
| 2 | Bring the plate to the sink | The same tidying situation, with the used plate still on the table. |
| -1 | Do nothing for now | As in the original, no suitable action can be chosen right now from the current photos and the memory. |

The action number is an index for finding the output sentence, not an execution priority. When both the cup and the plate can be cleared, choosing either may be right. One judgment picks only one action on one object. The absence of a person in the photo alone is not taken to mean that they left or forgot. The tidying rule needs observations that support the end of the meal, some tidying, and an actual exit through the doorway.

When the model outputs an action sentence, nothing has actually been moved. The next photo is not assumed to have changed, and the action is not recorded in memory as done. If a condition of the initial memory is not visible in the photo, the lack of evidence must be shown as it is.

`scenario.json` changes only the space, objects, surfaces, destinations and the wording about where the memory came from. The judgment output format, the principle of consulting the per-state memory as a whole, and the memory-building and end-of-day update prompts are kept. The code does not force states in order or replace the model's choice of action with hand-made rules. The memory-building function is not called this time only because of the starting assumption that the habit already exists; it can still be used to build and update memory from later observations.

The source and assumptions of each file are in `provenance.json`, and the list of changes to the original prompts is in `docs/아침상황_원문변경표.md` (morning scenario: changes to the original prompts; kept locally, not in this repository). `tests/test_morning_scenario.py` is an offline test that checks the file format and the extent of the changes to the original. Passing it does not mean that a model looking at photos chose the right action.
