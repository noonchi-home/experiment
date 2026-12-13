# Inverse planning comparison test results (2026-11-04 to 06, Claude)

This folder was copied on 2026-11-08 from Claude's temporary folder (scratchpad). The original temporary folder may disappear.
The numbers below are values Claude pulled from the raw JSON during the conversation and reported. **The per-scene grading (right / half / wrong) is Claude's judgement, and there was no separate grading file (this document is the first time it was saved to a file). There is no record of the grading being checked by the author.**

## Conclusion

- Inverse planning (scoring, for each candidate mind, "the likelihood of the next action given this mind" and multiplying the scores) is **not used.** (decided, 2026-11-06)
- The choice is **to give the whole prose record and ask directly**. Turning it into an FSM (a diagram of states and transitions) is not used either.
- The final decision: give the prose as is, drop inverse planning, and prepare what has been done so far for GitHub, with the experiment included.

## 1. Testing how scores are obtained (8 short English questions, 2 option orders × 3 runs = 48 per model)

The 8 questions: `ITEMS` in `logprob_reliability.py`. The "expected high / low" labels were added by Claude.

| Step | File | What was tried | Result | Cost |
|---|---|---|---|---|
| 1 | `logprob_reliability.py` → `logprob_reliability_raw.json` | the paper method (LIMP, AutoToM): ask "A) Likely B) Unlikely" and take the letter token probability (the probability of writing each letter just before answering) | gpt-6-luna: difference when the option order is swapped up to 0.36, wobble over 3 repeats up to 0.34 (e.g. the same question 0.67 ↔ 0.31). DeepSeek pro: order difference 0.98, B in 37 of 48. gpt-6.1-sol: error 400, no token probability support | under 1 cent |
| 1b | `logprob_reliability2.py` → `logprob_reliability2_raw.json` | the same test with gpt-6-sol and gpt-6.1-terra + a content-free "pick either" A/B | sol, terra: order difference 0, wobble 0, but **all 48 exactly 0 or 1**. Probability of choosing A with no content: luna 1.00, sol 0.96, terra 0.87, DeepSeek 0.10 | under 2 cents |
| 2 | `yesno_test.py` → `yesno_raw.json` | asking "Yes/No" (terra, luna) | the letter habit disappears, all 8 directions right. But terra gives 0%/100% in all 48, and luna too except one question (73–86%) | about 0.6 cents |
| 3 | `verbal_score_test.py` → `verbal_score_raw.json` | having terra answer with "one integer from 0 to 100" (verbally expressed confidence) | all 8 directions right, spread over 5–95. But all numbers are multiples of 5 → ties | (no record) |
| 4 | `scoring_methods_test.py` → `scoring_methods_raw.json` | A: a 0–100 number + a weighted average by number token probabilities (G-Eval, Liu et al. 2023). C: a "don't be overconfident" warning + reasons for both sides + a number (Hsiao 2026) | A: the 90 vs 90 tie resolves to 90.6 vs 86.8; the right side 81 or above, the wrong side 25 or below; wobble over 3 runs within 1 point. C: still multiples of 5, bunched in the middle at 15–75 (70 even for obvious cases) | about 1.7 cents |
| 5 | `ga_warn_test.py` → `ga_warn_raw.json` | A + one warning line (no reason writing) | softened to 10–85, all 8 directions right. "May drink later" vs "doesn't want it" also splits 85 vs 75 in the stated numbers. Instead, differences shrink (head shake 81.9:23.0 → 64.5:31.9) and wobble exceeds 6 points at most | about 0.3 cents |

Weighted averages of the 8 questions (mean of 3 runs): A / A + warning / C

| Question | Expected | A | A + warning | C |
|---|---|---|---|---|
| wants to drink now + drinks right away | high | 94.5 | 84.1 | 70.1 |
| doesn't want it + drinks right away | low | 5.7 | 10.3 | 20.2 |
| wants to focus on work + shakes head | high | 81.9 | 64.5 | 57.0 |
| wants to drink now + shakes head | low | 23.0 | 31.9 | 40.3 |
| may drink later + moves it aside | high | 90.6 | 81.3 | 74.6 |
| doesn't want it + puts it back | high | 89.9 | 71.5 | 66.4 |
| doesn't want it + moves it aside | high | 86.8 | 74.7 | 67.8 |
| wants to drink now + moves it aside | low | 24.1 | 33.7 | 38.8 |

Reference papers (checked in the conversation): Zheng et al. ICLR 2024 (selection bias, arXiv 2309.03882), Tian et al. EMNLP 2023, Xiong et al. ICLR 2024 (arXiv 2306.13063, numbers bunch at multiples of 5), G-Eval Liu et al. 2023 (arXiv 2303.16634), Hsiao 2026 (arXiv 2609.10996: token probability support is shrinking — none for Claude, none from Gemini 3.1 Pro on, GPT top 20 → 5).

## 2. The 15-scene test

- Scenes, rules and hidden answers: `ip_scenes.py` (`SCENES`). Review copy: `ip_test_texts_review.html` (English prompts P1, P2, P3, Korean translations of the scenes, hidden answers). The scenes are text written by Claude.
- Model: gpt-6.1-terra (thinking off), each run once.

| Test | File | Method | Right / half / wrong | Cost |
|---|---|---|---|---|
| Inverse planning (A, A + warning) | `ip_run.py` → `ip_run_raw.json`, screen output `ip_run_out.txt`, progress `ip_run_progress.txt` | up to 10 candidate minds from the record just before the robot's action → a score per line of the person's behaviour → multiply and rank. If first place is below the threshold (A 30, A + warning 40), remake the candidates (up to 3 times) | 6 / 3 / 6 (no difference in judgement between A and A + warning; same first place in 11 scenes) | $0.261 (1,107 calls, 0 errors, 5 min 24 s) |
| Asking directly on prose | `direct_ask.py` → `direct_ask_raw.json` | give only the whole record and ask "at the moment the robot acted, what was this person's mind? One sentence" (no rule lines) | **10 / 4 / 1** | $0.0043 |
| Asking directly on an FSM | `fsm_test.py` → `fsm_test_raw.json` | terra turns the record into an FSM (JSON: states and transitions, only what is visible), then only that FSM is given with the same question | 8 / 7 / 0 | $0.048 |

Per-scene judgement (Claude's judgement):

| Scene | Asking directly on prose | Asking directly on an FSM | Inverse planning (A) first place |
|---|---|---|---|
| 1. Tried to hold off, then drank | half | half | wrong |
| 2. Just didn't see it | wrong | half | wrong |
| 3. The spot is the problem | right | right | right |
| 4. The target of the annoyance | half | half | half |
| 5. Half right | right | half | right |
| 6. Tidied away too early | right | right | right |
| 7. Pushed it to a friend | right | right | right |
| 8. Curtain 10 minutes early | half | half | half |
| 9. Thanks, but it's hot | right | right | wrong |
| 10. Water for medicine | right | right | wrong |
| 11. The desk lamp is glaring | right | right | wrong |
| 12. Already has water | right | half | right |
| 13. Laughs at the tissue | half | half | wrong |
| 14. Roommate is asleep | right | right | right |
| 15. The coffee is bitter | right | right | half |

Why inverse planning lost (Claude's interpretation):
1. Candidates were made only from the record **just before** the robot's action, so scenes whose cues came later (9 hot, 10 medicine, 11 glare, 1) were missed. The same cause was pointed out in review.
2. Remaking candidates never triggered. For any line, some plausible candidate scored 52 or more.
3. Each candidate held only one mind (scene 2: "wants water" and "didn't see it" were separate).
4. The results were flat. First place was usually 15–25%, 1–2 points ahead of second and third.

Notable in the FSM: answers were more cautious ("may be ~"), and in scene 1 the robot's action was buried in a state's "observed" items instead of being a transition. The FSM's effect and the conversion loss are mixed.

## Limits

- 15 scenes, written by Claude, so the cues are clear. Records drawn from real videos will be blurrier.
- Each run once. Grading is Claude's judgement, with no record of it being checked.

## Cost

Total about $0.34–0.37 (inverse planning $0.261 + FSM $0.048 + asking directly $0.004 + the scoring method tests about 3–6 cents. The scoring method test values are rough figures from the conversation such as "under 1 cent" and "under 2 cents", so they are given as a range). The cost of the 0–100 number test (`verbal_score_test.py`) was not found in the records. The "under 1 cent" in step 1 is luna and DeepSeek combined.

## How to rerun

- Keys are read only from the environment variable `OPENAI_API_KEY` (`DEEPSEEK_API_KEY` for the DeepSeek test). No keys in code or JSON (2026-11-08 check: 0 key-shaped strings).
- Shared call function: `post` in `logprob_reliability.py` (masks the key in failure messages). `call` in `ip_run.py` (retries, usage totals), which `direct_ask.py` and `fsm_test.py` import.
- Result JSON is saved next to the code. **Rerunning in this folder overwrites the raw data.** `ip_run.py` skips scenes already in the existing `ip_run_raw.json`.
- These are paid calls, so permission is needed before running.
