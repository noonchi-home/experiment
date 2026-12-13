# Four-day routine scenario (routine_4day)

Tests the base paper method (FSM memory) on 4 real videos of a study routine (A) and an evening routine (B): A1 → A2 → B1 → B2. Run with `python -m reflect_fsm.routine_experiment` (explained at the top of that file).

- Videos: a local folder outside the project, `일과영상_2026-11-04/` (routine videos; A1, A2, B1, B2.mp4; not shared). One day = a desk video + a lights-off video + a bed video joined together. The bed part of B2 is a copy of B1's.
- `tasks.json`: 10 robot actions. The paper's fixed sentence form `Pick up <object> and place it <place>.`, plus a dishwasher destination and the form `Turn off the <object>.`. `Pick up the bedside lamp ...` (clear away the desk lamp) is a wrong option with no matching answer scene.
- `scenario.json`: the paper's original prompt files stay as they are; only the sentences about the space, storage places, a single camera, turning things off and the dishwasher are replaced. The reason for each replacement is in its `reason`.
- On the first day (A1) there is no memory (`memory_files` is empty). The rules are first built by the end-of-day reflection.
- The per-second answers are for the evaluator only and are not in this folder: [`experiments/2026-11-04_four-day-routine-videos/data/answer-key/`](../../experiments/2026-11-04_four-day-routine-videos/data/answer-key/) (never given to the model).
