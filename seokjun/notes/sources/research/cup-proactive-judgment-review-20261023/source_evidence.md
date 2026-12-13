# Source fact notes for the review

Below are the material locations and contents confirmed on 2026-10-23 by reading the originals and the official code. The models' experiments were not reproduced. Only source URLs are provided, so the reviewer does not claim to have read the originals independently.

## Self-reflection FSM

https://arxiv.org/html/2610.21211v1
[Authors' project page](https://davian-robotics.github.io/PAM/)

- arXiv submission date 2026-10-15. The arXiv comment and the authors' project list CoRL 2026. A separate official conference programme / proceedings entry was not obtained in this research.
- §3.2 explains directly the case where an empty bowl is a cue to bring cereal before the meal and a cue to tidy the bowl after it.
- §3.1 latest frames + reflect FSM + standing help role. §3.3 changes the external memory from the day's video + existing memory + action summary + user feedback when present.
- Appendix A.2: Qwen3.5-27B. W=5, frames at t, t-2, t-4, t-6, t-8 s. observation / brief reasoning / task_index JSON, thinking mode off. Judgement every 1 second.
- Appendix E.3: the memory is hybrid FSM text with per-stage rules and transitions. It instructs that there is no need to commit to one state, and that a choice can be made if semantically suitable to the situation even when words and the state assignment do not match exactly. task_index=-1 means NO_ACT.
- Appendix A.1: one person, the same desk routine, 5 days × 3.5–4.5 min, 1146 frames, 6 tasks + NO_ACT labelled by the authors.
- Appendix B Table 5: FSM Memory's Bowl → Storage (T5) Day 5 F1 0.60±0.09. Table 1 is a separate physical execution result, 8/10.
- Appendix A.3: the VLAs for physical execution are fine-tuned from π0.5. So "no retraining of the judgement model" and "no training of the whole system" differ.

## Proactive Physical AI

https://arxiv.org/html/2610.16967v1

- arXiv release date 2026-10-12. The paper's system name is ProAgent. Separate conference publication and awards unconfirmed.
- §3: Timing Model (StreamingJev) and Response Model, causal world stream. Timing chooses silence/response. Observations keep being input during silence.
- §4.1: the role condition uses a standing responsibility that does not reveal the target event. The same videos are matched with an explicit condition.
- Table 1 Base+Worker vs StreamingJev+Worker: Worker Qwen3.8-27B, same input and schedule budget. role F1 28.72 → 33.45%, FP/min 0.62 → 0.18. F1 is episode-averaged, not simple accuracy.
- Appendix G.2: based on Qwen3.5-4B, the language model and native output head updated for 3 epochs, the vision encoder and merger frozen. From 20,258 source videos, 224,268 sequences and 2,058,267 supervised decision turns. Offline labels are made from whole videos, but training input is limited to up to the current time. Unknown stretches excluded.
- Appendix G.3: the response backbone is not trained separately; contextual prompting. Declared device capabilities are chosen as function calls.
- It studies intervention timing and function calls, but it was not confirmed to validate a choice policy for purposeful further observation such as checking a cup's contents.

## Spatio-Temporal Object Modeling

https://proceedings.mlr.press/v205/patel23a.html
https://arxiv.org/html/2211.15501

- Official PMLR 205:881–891, 2023. The 6th Conference on Robot Learning (CoRL 2022).
- §3–4: a graph G_t of unique object IDs and locations, time t → future layout distribution p(G_t+δ); a supervised generative GNN. Objects are moved by the difference between the current and predicted layouts.
- §5 / Appendix A: HOMER, 5 virtual households, 50 days of training, 10 days of testing. Synthesised from real people's activity schedules and action scripts.
- §7.4: Fetch demonstration of preparation, returning objects after the meal and moving a bowl to the sink.
- §8: no modelling of object state (clean / dirty) or current human activity. If a meal runs longer than usual, it may tidy too early.

## ContextAgent and the official code

https://arxiv.org/html/2505.14668
https://github.com/openaiotlab/ContextAgent/tree/f4674bf2a1385ce829c6a7f2ea9c53871dd1a8ce

- §4.1: video → VLM visual context (ICL), speech recognition → audio context, combined with notifications and persona.
- §4.2: the main reasoner is SFT including teacher reasoning traces. Output is reasoning / proactive score / tool chain. Proactive service when score ≥ threshold.
- §5.1: LoRA rank 8, 5 epochs. ICL baselines use 10 random examples, data 60/40 train/test.
- Fixed commit src/icl/inference_api.py lines 96–112: few-shot examples chosen with random.sample, JSON examples inserted into the prompt.
- Same file lines 187–225: sensory context + persona context put into user content and the model called; after parsing, tools are run if tools_str != 'None'. No separate score threshold comparison is visible in that API baseline path. Must be distinguished from the paper's description of the threshold.
- prompt/baselines/icl_fs.txt: proactive role, tools, Examples, output format of proactive index / score / actions / tool calling. The non-intervention example has score 0 (differs from the paper's 1–5 definition). This code file is not read as the training implementation of the whole paper.
