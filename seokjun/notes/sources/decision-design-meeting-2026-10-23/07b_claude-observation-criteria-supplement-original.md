# Claude's answer (stage 4)

> Answered from the question text only. No external material was checked or run.

## 1. "Cheap observations first" → accept (one caveat)
The counterexample given is right. If old records cannot tell two states apart, there is no reason to query them even if cheap. My draft first asked "can this information change the action", which filtered out some such cases. Still, writing the next step, "cheapest first", as if it were a fixed order went too far.

Asking the user is not always the most expensive means either. A bedroom camera can cost more than a short notification question because of privacy.

Caveat: if a cheap query alone can settle the judgement in at least some cases, trying it first may still be better. So the cost order remains only as a default.

**Revised sentence:** "Observation candidates are chosen by comparing five things together: relevance to the decision, power to tell states apart (including whether the information is current), time limits, chance of failure, and cost (time, disturbance, privacy). The cost order is a default used only among candidates with similar conditions. In this task, the cost of asking the user is set high but compared together with information value, and the number of questions is reported separately."

## 2. Automatic scoring from per-result plans → accept
Both counterexamples given are right. Per-result plans cannot show whether an observation was actually useful. What can be checked is only whether the model's words and actions agree.

**Revised sentence:** "Per-result plans are used for audits and error analysis. Automatic judgement is limited to two things: ① self-contradiction where the same plan is written for every result, ② whether, after receiving the result, the plan written in advance was followed. Whether an observation was actually useful is scored within a decision period set in advance, including later actions in that period. There are two scoring methods: run the same episode in a synthetic world split into observation allowed and observation blocked and compare later actions and outcomes, or compare against observation criteria reviewed and set by people in advance."

Caveat: API answers can vary run to run, so the allowed/blocked comparison is only meaningful if repeated several times. Early on, with few episodes, comparing against human-set criteria is more realistic.

## Note: code checks
Agreed. I will fix my earlier sentence that treated sensor values as fact. In addition, I think each rule's specification should state whether the rule is handled on the allow side or the deny side when a sensor value is "unknown, stale or conflicting".
