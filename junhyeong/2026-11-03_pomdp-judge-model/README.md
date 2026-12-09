# A Habit-Memory Decision Model with POMDP — One Coffee Video, Three Days (2026-11-03)

## Summary

I added a POMDP to the habit-memory structure (FSM memory + nightly reflection) and tested it on one 22-second video of a man drinking coffee. By day 3 the chosen tasks matched the answer, but the model was judged unsuitable for the final project and was discarded.

## Why I ran this experiment

- In the habit-memory method, the VLM decides the trigger and the task in one call, so the same input can give different answers.
- I wanted to see whether letting the VLM only observe, and letting code decide with probabilities, would give stable and explainable decisions.

## What I did

- **Observation:** split the video into 2-second windows and had Qwen3.5-27B describe each window (11 calls).
- **Trigger:** code fired the trigger from time + belief about the person's place and activity.
- **Task choice:** picked tasks out of 20 by expected value (P(trigger) × P(wanted)), with rewards based on Kostavelis et al., *A POMDP Design Framework for Decision Making in Assistive Robots* (2017).
- **Reflection:** at the end of each day, compared the chosen tasks with an answer set and edited the FSM.
- Ran the same video as three days.

## Results

Answer tasks: 0 turn on the induction, 1 photo of the fridge, 2 check the dishwasher.

| Day | Chosen            | Answer  | Extra    |
| --- | ----------------- | ------- | -------- |
| 1   | 0, 1, 2, 7, 8, 12 | 0, 1, 2 | 7, 8, 12 |
| 2   | 0, 1, 2, 7        | 0, 1, 2 | 7        |
| 3   | 0, 1, 2           | 0, 1, 2 | none     |

- **Day 1:** All three answer tasks were chosen. There were also three extra tasks: 7 (photo of the dishwasher), 8 (open the fridge door), and 12 (put the cup away). Tasks 8 and 12 came from the initial FSM, which had copied the habit sentence word for word. That night, reflection added 1 and 2 to the FSM and removed 8. Task 12 was held, because the evidence against it was still weak.
- **Day 2:** Task 8 was gone. Task 7 was a monitoring task with a low threshold, so it was picked once more. That night, task 12 was removed.
- **Day 3:** After task 7 had been rejected twice, it was no longer chosen. The chosen tasks matched the answer exactly.

## Conclusion

Discarded. It was judged unsuitable for the final project: it was tested on a single short video with a fixed answer set, and the probabilities and rewards had to be set by hand for every task. The final design (noonchi) uses a user FSM with an LLM trigger picker instead.

## Files

Only this README is kept. The code and run records are in the repository history (commit `43f3fed`, `junhyeong/2026-11-03_pomdp-judge-model/`).
