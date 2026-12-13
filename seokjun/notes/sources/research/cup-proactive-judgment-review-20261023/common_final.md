# Closing record of the cup proactive judgement research review

## Goal and scope

Researching an AI that judges proactively in the home without commands; the first synthetic experiment is deciding whether to tidy a cup. This turn is source research and design explanation. Real DeepSeek experiments and training are out of scope.

## The actual review

Claude Opus 5.5, explicit --effort xhigh, a new review context, given the original question, conditions, the Codex draft and source notes. Response verdict=revise. Claude did not read originals or run experiments; Codex checked the external sources.

## What was reflected

Revised the wording on ContextAgent's ICL baseline, the difference in execution conditions between the paper and the API code, ProAgent's equal-budget performance comparison and metric interpretation, HOMER synthetic data, reflect FSM feedback, the distinction between recording and calibrating confidence, the waiting choice for ambiguous cases, and data bias. Horvitz 1999 was added only as supporting theory after checking the original.

## Codex's judgement and remaining experiments

Using validation data does not make a numeric cost table required. Direct model choice is evaluated first, and threshold-based design is kept as a comparable hypothesis. This is not marked as agreement from both models' re-review.

The effects of current state / time history / activity memory / chosen observation, the cup end-of-use label, observation tool costs and the waiting budget, and whether to train a local model are subjects for real experiments. Implementation and training are not run, and the structure is not settled.

## Result

~/Desktop/소웨공/cup-proactive-judgment-paper-and-experiment-design.md
The final file is Codex's result revised after review, and no final approval by Claude of the same file is claimed.
