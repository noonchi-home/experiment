# Reflecting Claude's review and Codex's checks

Target: candidate.md. Following the # instruction, ai-meeting actually called Claude Opus 5.5 / XHigh. The actual answer was revise (needs partial revision), and the original is kept in claude_review.md. Claude reviewed the provided material and did not read external papers directly. Codex checked the web originals and the official code.

## Accepted and revised

1. Fixed the wrong sentence in the ICL explanation. In ContextAgent, ICL is a baseline, kept separate from the main SFT proposal. Also stated the lack of score checks and the scale difference in the API baseline that was checked. This is the result of reading specific paths in a fixed commit, and the same claim is not generalised to the whole implementation.
2. Rechecked Proactive Physical AI Table 1. Presented together the role F1 28.72 → 33.45% and FP/min 0.62 → 0.18 from the comparison with the same Worker and budget. But Claude's wording "wrong interventions" was revised: original Appendix D.1 states that responses unmatched to an answer window cannot all be read as actually harmful help.
3. Added that the Patel paper's HOMER is synthetic data with 50 days of training / 10 days of testing per household, and the post-meal bowl tidying demonstration. Checked directly the PDF link on the official PMLR page and arXiv §7.4 and 8.
4. Added that the reflect FSM uses user feedback, when present, to update memory. For further observation, limited the scope to "not included in the evaluated action list, and no choice policy was validated".
5. Distinguished recording the model's confidence from using it as a validated probability. Observation quality and sufficiency of evidence are recorded first, and if numeric probabilities are used, the target is defined and a separate calibration check is done.
6. Put counterexamples of reuse and the observation period into the memory example. Past frequency is not the same as the probability that current use is over. Stated that waiting is also possible in the case right after a person leaves.
7. Explained the bias of the synthetic generator and evaluator, repeated runs, follow-up states that must differ depending on the action, and the observation budget.

## Readings not adopted as is

- "Evaluating sufficiency on validation data" does not necessarily mean "deciding with a numeric cost table / probability threshold". Direct choice by a classification model can also be evaluated on separate data. So the draft's position that a cost table is not required was not withdrawn; the two designs were made clear as comparable options.
- Claude's proposal to record confidence was accepted, but the model's self-reported numbers were not made a required execution criterion.
- Horvitz (1999) was added as supporting theory after checking the Microsoft Research original. Replacing the choice of asking the user with automatic observation is our application, not a result the original paper validated on cups. The latest physical proactive papers stay at the centre, and this classic is not presented as the main solution.
- Rule-based synthetic generation also carries the bias of its generation rules, so a single right action is not forced from hidden intents produced by rules alone. Whether it can be distinguished by observation and whether the label is appropriate are checked separately.

## Unconfirmed · not run

- No DeepSeek cup experiment, local model runs, training or robot runs. The inputs and outputs in the document are examples for explanation.
- The reflect FSM's CoRL 2026 listing was confirmed on the authors' page and arXiv, but a separate official conference list was not obtained. Awards or independent reproduction are not marked as confirmed.
- The final document is Codex's result revised after review, not a document Claude re-approved in the same file. The final structure choice is unsettled.

Final file: ../../cup-proactive-judgment-paper-and-experiment-design.md
