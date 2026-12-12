# Current setup: breakfast starting at the table

Current runs use `scenarios/breakfast/scenario.json`. The older `scenarios/morning` is kept to reproduce the 2026-10-24 experiment.

The FSM (memory written as activity stages and transitions) has four states: **preparing the meal → eating → meal finished → after leaving**. The milk condition is **seated at the table + no milk nearby + not holding or touching the milk**. The cup and plate are cleared when the end of the meal, some tidying and an actual exit through the doorway have been observed. One action, or waiting, is chosen at a time.

The initial memory is an assumption written by a person. It uses the same wording as the seating condition of an earlier VLM reflection result, but we do not claim that this whole four-state initial memory is raw model output. The raw model responses and past records are not changed.

`initial_list.json` is a comparison memory that lists the same help rules without states. The original prompts are kept, and only the environment and destinations are changed through the string replacements recorded in `scenario.json`. The VLM reads the whole memory and the photos; the code never picks the current state or the action in its place.
