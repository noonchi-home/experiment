# Per-second photo analysis

For every second of my own videos, the scene description, the reason and the chosen action the model gave after looking at the extracted photos. The four files below are the run log of the FSM condition (help rules remembered per state). On the first day there were no rules learned before, so the model judged without memory. The logs of the list-memory condition and of the separate no-memory condition are not included.

| Video | Analysis (file names: 공부 = study, 밤일과 = evening routine, 첫날 = first day, 둘째날 = second day) | Results | Rules used for judging |
|---|---|---:|---|
| Study, day 1 | [공부_첫날.jsonl](공부_첫날.jsonl) | 202 | no earlier rules |
| Study, day 2 | [공부_둘째날.jsonl](공부_둘째날.jsonl) | 215 | [state rules built after study day 1](../memory/fsm_A1뒤.json) |
| Evening routine, day 1 | [밤일과_첫날.jsonl](밤일과_첫날.jsonl) | 169 | [state rules revised after study day 2](../memory/fsm_A2뒤.json) |
| Evening routine, day 2 | [밤일과_둘째날.jsonl](밤일과_둘째날.jsonl) | 182 | [state rules revised after evening day 1](../memory/fsm_B1뒤.json) |

Each file is JSONL: one JSON object per line.

| Field | Meaning |
|---|---|
| `t` | seconds since the start of the video |
| `status` | result of the answer format check. `valid` means the answer had the required form, not that the judgment was correct |
| `observation` | the scene as the model described it from the photos, including things it saw wrongly, kept as written |
| `reasoning` | the reason the model gave for its choice |
| `task_index` | position of the chosen action in the [action list](../../../../scenarios/routine/tasks.json), counted from 0. `0` is "bring the cup next to the person", `-1` is "do nothing" |
| `errors` | errors found by the answer format check |

Each judgment used up to 9 of the most recent photos up to that moment. The log is what the model decided; it does not mean the robot actually carried out the action. The files are the original `predictions.jsonl` files of the run, copied under new names with their content unchanged.

[Back to the experiment README](../../README.md)
