# Inverse planning design draft (2026-11-04, before implementation)

## Conclusion first

1. **Recommended computation: "compute the plausibility of goals with language model probabilities" (method A below).** Qwen makes goal candidates, measures the probability that the actually observed actions arise under each goal from the model's word probabilities (log probabilities), and computes which goal best explains the actions. Merely instructing "think about the goal" in a prompt is not an inverse planning implementation; it is used only as comparison condition 2 (ordinary analysis).
2. **Order of introduction: first "inverse planning in reflection only" (condition 4) on the 4-day videos, then "inverse planning in reaction interpretation" (conditions 3 and 5) on the 11-02 drink videos.** The 4-day videos have no robot help or reactions to it, so the reaction interpretation conditions only make sense with the drink videos.
3. **Money: about 40 minutes and about $2.7 per condition on the 4-day videos, about 45 minutes and about $3 per condition on the drink videos (estimates).** Running all planned conditions is around $23. The RunPod balance was $33.61 before this experiment.
4. **To be decided:** the computation method (A/B), who makes the goal candidates, and which conditions to run (section 6 below).

## 1. What inverse planning is (one line)

A method that computes in reverse "what goal would this person have had for these actions to come out". For each goal candidate it scores "the likelihood of this action under that goal" and picks the goal that explains it best (the basic idea of Baker · Saxe · Tenenbaum 2009).

## 2. Where in the reflect FSM flow to put it — comparison conditions

The 5 conditions of the research document (`ai/docs/research/personal-preference-model-research-direction.md`, "Comparison plan") + no memory.

| Condition | User reaction interpretation step | Reflection (rule making and fixing) step | With the 4-day videos (A1→B2) | With the 11-02 drink videos |
|---|---|---|---|---|
| no memory | — | none | done (A2 · B1 · B2) | can run |
| 1 baseline (paper method) | none | ordinary reflection | in progress (original session) | can run |
| 2 adding ordinary analysis | ordinary analysis | ordinary reflection + analysis text | can run (analysis of the day's actions) | can run |
| 3 inverse planning in reaction interpretation only | inverse planning | ordinary reflection | **becomes the same as condition 1** (no reactions) | can run |
| 4 inverse planning in reflection only | ordinary analysis | reflection with inverse planning results | can run | can run |
| 5 both | inverse planning | reflection with inverse planning results | **becomes the same as condition 4** | can run |

- In the 4-day videos the person did everything themselves and there are no robot help scenes. So there are no "reactions after help", and condition 3 = 1, 5 = 4.
- Research document principles: extra information given to inverse planning (goal candidates, environment information) is given equally to condition 2 (ordinary analysis). Interpretations estimated by the machine are not mixed into the human feedback slot. Inverse planning is not put right before acting (action selection).

## 3. Three computation options

| Method | What it does | Supporting literature (how well checked) | Downside |
|---|---|---|---|
| **A. compute likelihood with language model probabilities** (recommended) | ① make the day's event list (Qwen receives, as text only, the scene descriptions action selection wrote every second and organises them like "20 s puts phone down, 23 s gets up and leaves…") ② Qwen generates goal candidates (e.g. "thirsty", "laptop work soon", "getting ready for bed") ③ compute the probability of the next event under each goal with Qwen's word probabilities (log probabilities) ④ prior × likelihood → posterior, accumulated daily ⑤ attach the top goals and their supporting events to the reflection input, marked "machine-estimated analysis" | MMToM-QA (BIP-ALM): scores action likelihood with a language model (checked in the arXiv original on 11-03; but it uses simulator ground-truth states and further-trained GPT-J · LLaMA 2, and the exact formula was not rechecked this time) · CLIPS: a language model scores the likelihood of what people say (search summary only) · AutoToM: automates Bayesian inverse planning on top of language models (abstract only; the likelihood computation was not checked) | log probabilities are sensitive to sentence length and wording, so calibration is needed. If the event list is wrong, the result is wrong. Not confirmed whether vLLM actually returns log probabilities of the input text (`prompt_logprobs`) (saw "allow_logprobs: true" in the server's model list). Our Qwen gets no further training (unlike MMToM-QA). |
| **B. a small symbolic planning model** | define by hand the states (object locations, the person's activity), actions (fetch, tidy, drink, read, turn off) and costs, compute the optimal plan for each goal and compare with the observed events (the more rational the action, the higher the likelihood) | Baker · Saxe · Tenenbaum 2009 (abstract checked; moving shapes in mazes) | people have to build the states, actions and costs to fit our routine, so the risk of evaluator knowledge (filming intent) leaking into the model is high. Does not generalise to new routines. Weak to errors in the event list. Strength: the computation is transparent and needs few model calls. |
| C. goal estimation by prompt only | put "think of possible goals and judge which explains the actions" into the analysis prompt | — | under the research document's principle it is not "an implementation of a separate planning computation". So it is not reported as an inverse planning result and is used only as condition 2 (ordinary analysis). |

Why recommended: A works with only the Qwen we can already bring up (self-hosted vLLM), and people need not set the goal candidates. B is used only for cross-checking on small scenes (e.g. B1 vitamins → cup) when A's results look odd.

## 4. How to run it on our material

### 4.1 4-day videos (A1→A2→B1→B2)

- Conditions to run: condition 2 (ordinary analysis), condition 4 (inverse planning in reflection). No memory and condition 1 are in progress or done in the original session.
- End-of-day flow: action selection (every second) → event list → (condition 2) one ordinary analysis / (condition 4) inverse planning computation → attach the result after the day summary as "analysis (machine-estimated, not human feedback)" and reflect.
- The first day (A1) is action selection without memory for both conditions, so condition 1's A1 results can be used as is (same input). They differ from reflection onward.
- Evaluation: action selection scores against the existing answers (`실험정답/4일_정답_초안.json`, local file: experiment answers / 4-day answer draft) + rule changes. Look especially at the differences on B1 (the first day the routine changes) and B2.

### 4.2 11-02 drink videos (10)

- First rules: made from the 2 videos of the person fetching alone (can 193223629, water 193230597).
- Reaction interpretation: put in the 8 help videos (water and can × "drinks right away / drinks later / shakes head / puts it back") **one at a time from the same first rules**, for reaction interpretation + rule fixing.
- Test: action selection every second on 2 study-only videos (laptop 31.17 s, book 31.67 s). The answer is the one set for this test: "studying with no drink → give a drink, from 0 s".
- Reaction interpretation evaluation: compared with the filming intent (evaluator only). The model input gets no reaction options.
- Caution: the help videos are portrait and the camera follows the person. The person is visible only in the first 0–3.5 s of each video (measured 11-04). So there are few cues for seeing reactions. The action list is the 10 drink-related actions set on 11-03 (water bottle, can, book, laptop, cup, tissue).

### 4.3 Calls, time and cost (estimates)

Measured: one action selection about 4.4 s (effective about 1.1–1.2 s with 4–8 concurrent), one reflection 313–437 s (200 photos), RunPod H100 SXM $3.99 per hour.

| Run | Action selection | Reflection | Analysis · inverse planning | Time | Cost |
|---|---|---|---|---|---|
| one 4-day video condition | 768 calls (about 14 min) | 3 (about 18 min) | 3 event lists + 3 goal candidate sets + about 270 likelihood computations (short text, about 5 min) | about 40 min | about $2.7 |
| one drink video condition | 1 first rule set + 8 fixed rule sets × 2 test videos × about 31 calls = about 560 (about 10 min) | 9 (short videos, 2–4 min each, unconfirmed, about 27 min) | 8 reactions × about 15 calls | about 45 min | about $3 |
| starting the Pod (each time) | | | | about 6–20 min | $0.4–1.3 |

- The whole plan (4-day conditions 2 and 4 + drink conditions 1–5 + 2–3 starts): about $5.4 + $15 + $3 = **about $23**.
- The balance is tight. Recommended order: ① 4-day condition 4 → ② 4-day condition 2 → ③ drink conditions 1, 3, 5 → ④ drink conditions 2, 4.
- Running several conditions in one start reduces start-up costs. But this computer was once force-closed for running out of memory while running 2 experiments at once, so running one at a time is safer.

## 5. Code changes needed (not done yet)

| File | What | New / modified |
|---|---|---|
| `ai/reflect_fsm/event_log.py` (making the day's event list) | pass the per-second scene descriptions to Qwen as text only and organise them into a time-ordered event list | new |
| `ai/reflect_fsm/inverse_planning.py` (inverse planning computation) | request goal candidates, compute per-goal event likelihoods (log probabilities), accumulate posteriors, write the result text | new |
| `ai/reflect_fsm/vllm_client.py` (vLLM connection) | add requests for input text log probabilities (`prompt_logprobs`) — first check the server supports it | modified |
| `ai/reflect_fsm/routine_experiment.py` (4-day run flow) | condition choice (`--analysis none/general/inverse`), an end-of-day analysis step, an "analysis" slot in the reflection input | modified |
| `ai/scenarios/routine/scenario.json` (prompt sentence replacement) | add one line "machine-estimated analysis (not human feedback)" to the reflection prompt's "Inputs" → recorded as a difference from the paper | modified |
| `ai/reflect_fsm/drink_experiment.py` (drink video run flow) | first rules from the 2 solo videos → each of the 8 reactions interpreted and fixed from the same first rules → test on the 2 study videos | new |
| `ai/scenarios/drink/` (drink experiment settings) | the 10-action list (11-03), prompt replacements (portrait, moving camera, etc.) | new |
| `ai/reflect_fsm/routine_scoring.py` (scoring) | support the answer format for the drink test videos, a reaction interpretation scoring table (against filming intent) | modified |
| `실험정답/` (local folder: evaluator-only answers) | per-second answers for the 2 study videos, filming intents for the 8 reactions | new |
| test files (`ai/tests/`) | mock-response tests for each module above | new |

## 6. To be decided

1. Computation method: A (recommended) / B / A+B.
2. Who makes goal candidates: Qwen from the video events (recommended; no evaluator information goes in. Downside: candidates may be off) / we give a fixed list (downside: risk of the filming intent leaking in and inflating results).
3. How far to run: 4-day condition 4 only / 4-day 2 and 4 / everything including drinks.
4. How to put analysis results into reflection: attach as text after the day summary (recommended) / make a new input slot in the prompt (downside: a bigger prompt change).

## 7. Not confirmed

- Whether vLLM actually returns input text log probabilities, and whether it works in chat formats that include photos.
- The details of AutoToM's and CLIPS's likelihood computations (only abstracts and search summaries seen).
- Reflection time and number of photos for the short drink videos (11–27 s) (the 11-04 decision was "100 photos, one video at a time").
- Whether reactions in the drink help videos can be seen in 1-second photos (the person is visible only briefly).
- All costs above are estimates. Recheck prices and balance before actually running.

Related: research document `ai/docs/research/personal-preference-model-research-direction.md` · literature table `.ai-collab/notes/claude_discussion_2026-11-03.md` · [AutoToM abstract](https://arxiv.org/abs/2502.15676v1) · [MMToM-QA](https://arxiv.org/abs/2401.08743) · [Baker 2009](https://dspace.mit.edu/handle/1721.1/60852)
