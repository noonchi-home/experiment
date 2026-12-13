# Proactive home AI decision-making: Claude's independent opinion (meeting draft)

> No external search was done, and neither paper originals nor project files were read. What follows was written from memory. The run environment shows the model as claude-opus-5-5, but I cannot check the effort setting directly.

## 1. The nature of the problem
This problem is not about finding the answer in a "situation → action" table. **It has to infer facts that sensors do not show directly, such as whether someone is cooking right now. At the same time, it has to choose one of "act, observe more, alert, wait" in situations where a wrong judgement does far more harm on one side.**
- In academic terms, this is a POMDP (a framework for acting while guessing the current state when the whole home cannot be seen).
- Another is the value of information (is the gain from finding out more greater than its cost?).
- The "internal decision on whether more data is needed" described is exactly the core of this problem.

There are four judgement criteria.
- How uncertain the unseen state is
- How different the harm of a wrong judgement is on each side: turning off the gas while cooking is inconvenient; not turning off neglected gas risks fire.
- How urgent it is
- Whether the action can be reversed

"Don't turn off the gas while cooking" is not an absolute rule either. If gas is leaking without a flame, or the person has been away for a long time, it should intervene even during cooking. What is judged is not "the gas is on" but "the gas is in a dangerous state".

## 2. Information needed (without user input)
- **Current state**: gas valve, flame, burner temperature, windows, vacuum, gas, carbon monoxide and smoke concentrations, dust per room, rain detection
- **Over time**: how long it has been on (gas 42 minutes), trends (pot temperature rising), when a person was last detected
- **People**: presence per room, estimated activity (cooking, sleeping, out), whether there are children or elderly people, usual daily patterns
- **External**: weather forecast, outdoor fine dust, time of day
- **Device actions**: possible actions, side effects, conditions for execution (e.g. noise when someone is sleeping)
- **Household policy**: set once at installation (e.g. warning first for gas)
- **Object memory** (cup example): a record of what happened to each object

Rather than feeding raw sensor numbers to the model, converting them into "event logs + summary information" is recommended. That LLMs are weak at long lists of numbers is my judgement and needs to be confirmed by experiment.

## 3. Look more or act right away
1. If the decision is the same whatever the further check shows → act right away
2. If the decision changes with the check result and waiting is safe → check further
3. If urgent → do a safe, reversible action first (close the window immediately; for gas, warn and shut off if there is no response)
4. If the person's intent, which sensors cannot know, is at stake and harm is large → alert. Asking the user is treated as "the most expensive means of checking" and used only when dangerous

Example: the gas has been on for 42 minutes, no one has been in the kitchen for 35 minutes, and the pot temperature is rising. It may be neglect, but it may also be something deliberately simmered for a long time, like bone broth. So instead of shutting off right away, it sends a warning and shuts off if there is no response.

The cost of further checking includes not only time but privacy intrusion, as with cameras. The action list must include "do nothing" and "check again in a few minutes". A common reason proactive assistants fail is losing trust by interrupting unnecessarily.

## 4. Recommended structure (not settled)
- **Layer 0 safety rules (code)**: shut off immediately when gas or smoke concentration exceeds a threshold. The LLM cannot override it, and it works even if the API response is slow.
- **Layer 1 interpretation (LLM)**: infer the unseen state and write the grounds and degree of confidence.
- **Layer 2 proposals (LLM)**: for each candidate action, write the expected effect, the harm if wrong, and whether it can be reversed.
- **Layer 3 approval (code)**: choose the final action with a harm cost table and rules.
- **Layer 4 feedback**: store actions the user reverted (e.g. turning the gas the AI turned off back on) as misjudgement records.

This largely matches the four-stage frame given (perception, evaluation, decision, execution and feedback). There are two differences: safety rules are placed separately at the very front, and decision is split into two steps, "the LLM proposes and code approves".

## 5. The first DeepSeek experiment
- **Scenarios**: make 40–60 synthetic scenarios in JSON. People set the answers in advance, because if the same LLM makes both scenarios and answers, it ends up grading itself.
- **Comparison pairs**: make pairs where the gas being on is the same and only presence or the temperature trend differs. This tells apart whether the model judges from evidence or has only memorised the pattern "gas on → turn off".
- **Conflict and noise situations**: rain but ventilation needed because of cooking smoke; heavy outdoor fine dust but ventilation needed; lots of dust in the master bedroom but someone sleeping; sensors disagreeing or values missing
- **Repeated further checks**: the simulator answers the values the model requests (up to 3 times).
- **Methods to compare**: ① answer directly ② answer in a fixed format ③ the LLM gives only probabilities and costs and code decides. Also compare reasoning mode on and off (the currently offered model name needs checking).
- **Evaluation metrics**:
  - missed hazards (counted separately and treated as most important)
  - unnecessary interventions
  - unneeded checks or missed needed checks
  - whether results are consistent when the same input is given 5 times
  - whether judgement wavers when irrelevant information is added
  - the gap between the model's stated confidence and its actual accuracy

## 6. Multi-agent, fine-tuning, model changes (my judgement)
- **All three are premature now.** Fine-tuning without knowing what mistakes it makes is an investment without grounds.
- **Multi-agent**: splitting roles is useful, but there is no need for several LLMs. Add a separate "safety review" call only when it actually reduces missed hazards. Several LLMs debating is costly and slow, so it is postponed.
- **Fine-tuning**: likely needed when moving to a small local Qwen. The recommended order:
  1. light additional training of only some parts on validated judgement records (LoRA)
  2. training by comparing better and worse judgements (DPO, etc.)
- **Model architecture changes**: hardly needed. The exception is a time-series module attached when sensor values must be read directly at fine intervals.

## 7. Reference papers (originals not checked)
Notation: [certain] means I am confident from memory that the paper exists and the venue is right. Award information and detailed numbers all need external checking.

1. **Kaelbling, Littman, Cassandra (1998, Artificial Intelligence journal), POMDP**
   - Idea to take: the framework of judging while guessing the current state, and the value of actions that gather more information
   - Limit: exact computation becomes impossible as the problem grows
   - [certain]
2. **Horvitz, "Principles of Mixed-Initiative User Interfaces" (CHI 1999)**
   - Idea to take: setting the boundaries of "act automatically / confirm / do nothing" by gains and losses according to the probability of the user's goal. The most directly connected to our problem
   - Limit: deals with a PC assistant setting
   - [certain, award status unknown]
3. **ReAct (ICLR 2023)**
   - Idea to take: repeating thought, action and observation; the basic form of the "further check" loop
   - Limit: no notion of cost or uncertainty
   - [certain]
4. **SayCan (CoRL 2022)**
   - Idea to take: choosing by multiplying the "usefulness" judged by the LLM and the "feasibility" judged by a separate model. The basis for layer 3 approval
   - Limit: needs a separately trained feasibility model
   - [certain]
5. **KnowNo, "Robots That Ask For Help" (CoRL 2023)**
   - Idea to take: asking for help when confidence is lacking, using conformal prediction (statistical calibration)
   - Limit: needs calibration data and multiple-choice options
   - [certain; remembered as CoRL Best Student Paper but needs checking]
6. **Generative Agents (UIST 2023)**
   - Idea to take: retrieving memories by recency, importance and relevance. Useful for summarising per-object and per-time records
   - Limit: not research validating safety judgement
   - [certain; award memory unclear]

Famous reinforcement learning like AlphaGo and MuZero needs enormous numbers of trials in environments with clear rules, so it does not fit the first stage. Choosing papers whose structure matches our problem matters more than looking for "award-winning answer papers".

## 8. Conditions under which the recommendation would change
- If situation types are fixed at around 10 → rules and probability tables are more stable, and the LLM is used only for explanation
- If missed hazards or inconsistent results remain after fixing prompts → move decisions further to code, or fine-tune
- If a small local model becomes mandatory → prioritise fine-tuning
- If goal conflicts among several devices and family members grow → consider multi-agent
- If raw sensor numbers must be interpreted → add a time-series module
