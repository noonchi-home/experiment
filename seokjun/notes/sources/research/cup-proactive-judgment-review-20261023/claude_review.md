# Review of the Codex draft: needs partial revision (revise)

**Review scope:** only the attached source notes (source_evidence.md) and the draft (candidate.md) were compared. The papers and code were not read directly, and no experiments were run.

## Overall
The draft's overall structure is good.
- It separates what the papers actually did from the proposed cup experiment design.
- It states that the example JSON is not a real DeepSeek run result, so nothing could be mistaken for a real API run.
- It separates "empty (observed)" from "use is over (estimated)".
- It prevents label leakage and includes cases that really should be tidied.
- It sets the criterion "observe only when the result would change the next action".

But the points below need fixing. Most only need the part in question touched up.

## Right (matches the source notes)
- **Reflect FSM:** the release date, last-5-frame input and task number or NO_ACT output match the notes. The points that the memory state diagram is not a rule enforced by code, and that the judgement model was not retrained while only the robot execution model was fine-tuned, are also right. One person's 5-day desk routine, F1 0.60±0.09 and the note that conference publication is unconfirmed also match.
- **ProAgent:** the separation of the intervention timing model (Timing) and the response model (Response), Qwen3.5-4B training, and the response model using prompting only are right.
- **Patel · Chernova:** the publication details and the explanation of the §8 limits are right.
- **ContextAgent:** that the main proposal is SFT/LoRA, and that the API path is prompt construction → output parsing → tool execution, are right.

## Needs partial revision
1. **ContextAgent sentence error**
   - "The ICL method must be distinguished from the baseline" is a wrong sentence. ICL is the baseline. It should be "ICL is the baseline and must be distinguished from the main proposal (SFT)".
   - According to the notes, the paper intervenes only when the score is at or above a threshold, but no such threshold comparison is visible in the API code path. The example's non-intervention score 0 also differs from the paper's 1–5 scale. This difference bears directly on layer 3 (code approval), but it is missing.
   - It would also be good to note that the current approach (DeepSeek + example prompt) structurally corresponds to ContextAgent's ICL baseline. But performance numbers for both are not in the notes, so that cannot be judged.
2. **ProAgent result reporting is incomplete**
   - Only 33.45% is given. The comparison under the same input and budget, F1 28.72 → 33.45% and wrong interventions per minute 0.62 → 0.18, should be given together. Only then does the key point "the intervention timing model reduced wrong interventions" come across.
   - This F1 is an episode average. Table 1 is a more precise source location than §4.1.
3. **Patel paper: the fact that it is synthetic data is missing**
   - This paper's HOMER data is synthetic data built on real people's schedules. It is a precedent directly usable for starting with synthetic data, but it is missing.
   - "50 days of training, 10 days of testing" is more accurate than "50+ days".
   - The robot demonstration of moving a bowl to the sink (§7.4) is also a case close to tidying a cup.
   - The draft's PDF link is an address not in the notes, so it cannot be checked.
4. **Reflect FSM: user feedback is missing**
   - According to the notes, the reflect FSM also reflects user feedback, when present, when updating memory (§3.3). It is a direct precedent for layer 4 (feedback), but it is missing.
   - "The reflect FSM has no further observation action" is inferred from the action list (6 tasks + NO_ACT), so it should be marked as an inference, not a confirmed fact.
5. **Layer 1's "degree of confidence" is missing**
   - The "degree of confidence" explicitly stated in layer 1 is not in the output format.
   - The warning not to use the model's probabilities directly in calculations is valid. But the solution is not to drop the degree of confidence. It is to record it and measure how often it was actually right within the same confidence band (calibration).
   - The draft's §3 "how sufficient it must be is set with validation data" is in effect fitting a cost threshold. Yet §5 puts it off, saying the structure need not use a cost table. The two parts disagree.
   - Recommended: add to §7 a comparison condition of "the LLM chooses directly" vs "LLM judgement + thresholds / cost table fitted on validation data".
6. **The "well-known, validated research" requirement is less well met**
   - The reflect FSM and ProAgent, presented as the main references, are preprints released 1–2 weeks before the reference date. The draft says so honestly, but validated decision-theoretic grounding is missing.
   - The draft's information selection criterion follows the same principle as classical value of information (VOI) and POMDP information gathering.
   - Horvitz's "Principles of Mixed-Initiative User Interfaces" (CHI 1999) deals with choosing among acting, confirming and not intervening by expected-utility thresholds under uncertain user intent, and is a classic close to the question. The step of asking the user can be rewritten as "observing".
   - These items are the reviewer's background knowledge, and the originals were not checked this time. Putting them into the draft needs checking against the originals.

## Further recommendations (not required fixes)
- **Memory M1:** "finished cases, several times" alone skews the memory. Put in both end and reuse counts (e.g. ended in 7 of 10, reused within 30 minutes in 3).
- **10:14 example:** only 1 minute has passed since the person left, so "waiting" is also a strong choice. Adding paired cases where the judgement changes as time passes would be good.
- **Generating synthetic data:** if the same LLM makes the episodes and also judges them, the biases of generation and judgement overlap. Recommended: make episodes with a rule-based simulator and take the answer labels from the generation rules.
- **Repeated runs:** also measure whether answers are consistent across several runs with the same input.
- **Layer 0 gas safety:** leaving it out at the cup stage fits the instruction "the first situation is the cup". But mapping in one line which part of the cup experiment layers 0–4 correspond to would answer the question more directly.
- **Cannot judge:** "the general command-following paper introduced earlier" cannot be identified by a reader reading only this document.
