# Proactive home AI judgement — checking foundational decision-making research

Written: 2026-10-23. A research record from reading originals and material from conferences, publishers and the authors' institutions. No real DeepSeek API, robot or simulator was run. The smart-home design below is an application proposal kept separate from the papers' direct experimental results.

## Key judgement

This problem is wider than "showing a language model a photo of the house and asking what to do". It is **sequential decision-making under partial observation**: estimating the current state from history, generating candidate tasks, comparing actions against further observation, keeping or stopping tasks over time, and resolving conflicts among several goals. Before the number of LLMs or whether to fine-tune, the states, actions, observations and goals of this decision problem need defining.

The most direct theoretical starting point is the POMDP. That does not mean implementing an exact POMDP solution for the whole house in the first API experiment. The structure that can be taken first is: "the current observation is not the whole real state", "an action that gets information is also an action", and "whether to observe more is decided by decision gain and cost".

## Checking awards and standing

| Paper | Official evidence checked |
| --- | --- |
| Planning and Acting in Partially Observable Stochastic Domains, Kaelbling · Littman · Cassandra, 1998 | **2021 AIJ Classic Paper Award**. The AIJ official award list describes its contribution in establishing the POMDP as a main framework for AI and robot decision-making. |
| Between MDPs and Semi-MDPs: A Framework for Temporal Abstraction in Reinforcement Learning, Sutton · Precup · Singh, 1999 | **2019 AIJ Classic Paper Award**. The official list states the influence of options for representing actions at different time scales. |
| The other four studies below | The originals and official publications were checked, but awards for the papers themselves were not confirmed in this research. They are not presented as award winners. |

Basis: [AIJ official award list](https://aij.ijcai.org/aij-awards-list-of-previous-winners/). Awards and theoretical influence are evidence of the research's value; they do not mean the performance or safety of a product entrusted with a whole home has been validated.

## 1. POMDP: decisions that separate what is observed from the real state

**Kaelbling, Littman, Cassandra (1998), Artificial Intelligence 101, 99–134.**  
[Authors' MIT original](https://people.csail.mit.edu/lpk/papers/aij98-pomdp.pdf), [publisher bibliography](https://www.sciencedirect.com/science/article/pii/S000437029800023X).

### Key points of the original

§3.2–3.4 keep a **belief state** summarising past actions and observations, update it with the new observation and the last action, then choose an action. Taking only the single most likely state loses the uncertainty. Information-gathering and environment-changing actions are handled in the same decision frame. §4 explains policies and value functions that consider branches per future observation.

The paper deals with planning problems where the world transition and observation models and the reward structure are given. The growth of the state and history space in exact solutions is a main limit. See original §1, §3, §4, §7. If the model is wrong, theoretical optimality cannot carry over to reality.

### Our application proposal

- Do not represent the situation by the single value "gas ON". Represent different pieces of evidence: device state, observable combustion state, cooking tools and food, the person's recent actions, elapsed time and so on.
- Do not jump straight from "the person is not on screen" to "not cooking". Keep the estimated state separately from its evidence and unconfirmed content.
- If an action's precondition cannot be judged, add a sensor query or an observation at another time that would distinguish that condition as an action candidate.
- The initial belief implementation can be an explicit facts / unknowns / alternative hypotheses structure. Using this structure does not bring the guarantees of a formal Bayesian POMDP.

**API experiment key:** make pairs with the same current observation but different histories. Have a history where cooking really continues and one where cooking has finished both end in the same ON state, and see whether the action should differ. For pairs that cannot be told apart from the current input alone, don't demand the hidden answer.

## 2. Active Perception: actions that get needed information on their own

**Ruzena Bajcsy (1988), Proceedings of the IEEE 76(8), 996–1005, invited paper.**  
[Original](https://people.eecs.berkeley.edu/~yang/courses/cs294-6/papers/Bajcsy.active%20Perception.pdf), [author's university publication list](https://people.eecs.berkeley.edu/~bajcsy/).

### Key points of the original

§II defines active sensing, which adjusts how data is acquired according to the perception goal and the current interpretation. It is different from an "active sensor" in the simple sense of a sensor emitting signals. §VIII deals with losses including not only estimation error but the number of observations and sensor control costs, and with ending observation. It gives examples such as focus and stereo; it is not research validating general home action decisions.

### Our application proposal

Do not leave OBSERVE as an abstract "check more". Output at least:

- The missing fact: e.g. whether rain is coming in through the window.
- Why it separates the current candidates: whether it is coming in can change the priority of acting on the window.
- The feasible observation: querying the camera facing that window, or a related sensor.
- Expected returns: coming in / not coming in / observation failed.
- Branches and limits after observing: which candidate to re-evaluate for which result, and how long one can wait.

**Information that changes the decision** matters more than simply maximising information. For example, when deciding whether to clean, knowing the wall colour more precisely does not help much. Observation costs can include not only API costs but movement, time, privacy burden and losses from delay. This is an application to our problem.

## 3. Horvitz: the gain from acting first and the cost of disturbance

**Eric Horvitz (1999), Principles of Mixed-Initiative User Interfaces, CHI '99, 159–166.**  
[Microsoft Research official page](https://www.microsoft.com/en-us/research/publication/principles-mixed-initiative-user-interfaces/), [original from the author's institution](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/11/chi99horvitz.pdf).

### Key points of the original

The original's "From Beliefs to Actions" combines the likelihood that the user wants a service with the utilities of acting and not acting. "Dialog as an Option for Action" treats asking as an alternative with costs and benefits too. "User Attention and the Timing of Service" deals with when to intervene and with delay. The case is LookOut calendar management, not a home robot experiment.

### Our application proposal

The goal of minimising questions to the user means avoiding an "ASK whenever uncertain" policy. Instead, compare whether automatic observation, waiting briefly or a less intrusive measure is enough. Always carrying out uncertain tasks to get questions down to zero does not fit the goal either.

Whether to run the robot vacuum in a dusty room is not decided by the benefit of cleaning alone. The costs and conflicts of candidate actions must be evaluated: whether the room is in use, noise-sensitive hours, whether it can move, tasks in progress and so on. "Proactive" is not "always intervening a lot".

**API experiment key:** in the same dusty scene, change only whether the room is in use and see whether the choice among cleaning now, scheduling and waiting matches the policy. Utilities and priorities belong to the system's goals, so numbers the model freely makes up are not taken as answers.

## 4. Options: an action lasts longer than one output

**Sutton, Precup, Singh (1999), Artificial Intelligence 112(1–2), 181–211.**  
[Publisher original · bibliography](https://www.sciencedirect.com/science/article/pii/S0004370299000521), [paper copy](https://people.eecs.berkeley.edu/~russell/classes/cs294/f05/papers/sutton%2Bal-1999.pdf). Text extraction from some copies has bad encoding, so the publisher's bibliography is used as the reference.

### Key points of the original

Options are closed-loop policies carried out over time. They are expressed as states where they can start, an internal policy and a termination condition, and can be planned and learned alongside ordinary actions. The paper deals with interrupting options mid-run, learning from partial runs and subgoals. The fully observed MDP-based frame must not be taken as is as a solution to partially observed home problems.

### Our application proposal

Keep the task state even after "start cleaning".

- Start condition: required device and access conditions met.
- Execution state: start requested / in progress / paused / succeeded / failed / cancelled.
- Success condition: distinguish successfully sending the request from actually finishing cleaning.
- Stop and re-decide conditions: new user activity, a higher-priority event, a device error, etc.
- Avoiding duplicates: don't send the same start command every time while already cleaning.

Using this idea does not need reinforcement learning from the start. Existing device functions can be wrapped into such execution units, and the API tested on choosing which unit to start, keep or cancel. Defining options and learning option policies and termination conditions are different tasks.

## 5. BDI: separating what can be done, wanted outcomes and what has actually been taken on

**Rao and Georgeff (1995), BDI Agents: From Theory to Practice, ICMAS '95.**  
[AAAI original PDF](https://cdn.aaai.org/ICMAS/1995/ICMAS95-042.pdf).

### Key points of the original

Belief, desire and intention separate the information state, goal states and currently adopted plans. The loop in "Abstract Architecture" includes generating candidates from events, deliberation, updating intentions, execution, receiving new events and dropping completed or impossible intentions. Commitment is a balance between changing plans every moment and being insensitive to changing situations. It describes the OASIS air traffic management application, but it is not a single learning algorithm that automatically resolves all judgement under uncertainty.

### Our application proposal

In a whole home, window, kitchen and cleaning problems happen at the same time. Independent judgements per object alone have trouble resolving conflicts. There must be a separate list of goal candidates and the tasks currently in progress.

The word BDI is no reason to have exactly three LLMs, or one LLM per room. Even calling one model, this structure can be implemented by separating the event and state store and the execution management code. Compare multi-agent setups when real distributed execution or information separation is needed.

**API experiment key:** include a scenario where a more urgent event appears after cleaning starts, a scenario where the same event is delivered repeatedly, and a scenario of clinging to a goal that has already become impossible.

## 6. Simplex: separating the decision model's performance from execution guarantees

**Rivera et al. (1996), An Architectural Description of the Simplex Architecture, CMU/SEI-96-TR-006.**  
[CMU SEI report · abstract](https://www.sei.cmu.edu/library/an-architectural-description-of-the-simplex-architecture/), [original PDF](https://www.sei.cmu.edu/documents/1146/1996_005_001_16463.pdf).

### Key points of the original

An architecture that separates a complex controller from a simple high-assurance controller and chooses which has control at run time. §2.2.1 states that the state and performance must be evaluable fast enough and that a simple safety controller must be designable. The report reviews the structure's safety and liveness properties with a CSP model and the FDR tool. Attaching an if statement behind an arbitrary LLM does not produce the same guarantee.

### Our application proposal

Separate the action the model recommends from the execution command. Check state versions, per-device preconditions, allowed command ranges, conflicts between simultaneous actions, response deadlines and so on in the execution layer. Situations that cannot wait for long language model deliberation may need a separate response path.

In gas-related cases, what a given sensor state counts as and which measures are allowed are questions of device and on-site safety requirements. Rules made up by a general LLM are not treated as validated policy for real gas control. This stage is limited to comparing judgements on synthetic scenarios.

## Comparing candidate designs based on the papers — the researcher's proposal

| Candidate | Strength | Main weakness | Where to use it this time |
| --- | --- | --- | --- |
| give one API the whole record and ask only for the next action | easy to implement | state, plan history and information gathering mix, making causes hard to analyse | minimal baseline |
| explicit state and event store + one API decision maker + execution management | model swappable, error location traceable, duplicate and stale commands managed | the state representation and policy must be set by hand | first main experiment candidate |
| explicit POMDP/VOI planning in a small domain | observation and action compared computationally, assumptions clear | needs transition and observation probabilities, rewards and a simulator | comparison baseline for small problems such as the window or the cup |
| several LLM agents | information and expert roles can be divided | communication cost, conflicting conclusions, shared errors, a final decider needed | compare when a concrete failure of the single model is confirmed |
| a fine-tuned local model | can specialise in frequently repeated judgements, outputs and tool policies | needs labels, evaluation data and a stable policy | consider after first securing failure types and correction data |

Here module separation is not a synonym for multi-agent. Structuring situation estimation and candidate evaluation does not mean network weights must be modified either. Whether to modify the model is better decided by performance, latency and cost results under the same evaluation conditions than by design intent.

## The value of further observation: a narrow calculation example usable in the first experiment

Compare the expected utility of the best action under the current belief with the average utility of choosing again after receiving the possible results of observation q.

```text
value of further observation (q)
= average value of the best action per observation result
  - value of the best action chosen right now
  - observation cost
  - delay cost of waiting for the observation
```

This is a one-step approximation example close to a static environment. If the state changes during observation, or several observations are needed in a chain, a more general sequential model is needed. A model outputting plausible numbers does not show it performed this calculation properly.

In the first experiment, comparison is possible in a small synthetic world with known answers. For example, for the same input the researcher states "possible states A/B", the allowed actions and losses in each state, and the observation success rate and cost. Compare what the API judges with what the small calculation baseline chooses. Do not claim that real sensor probabilities were measured.

## Easy-to-miss points in data and evaluation

1. Observation records need not only times but sources, observation times, object IDs, freshness and chance of error. Adding duplicate records as independent evidence can inflate confidence.
2. State estimates distinguish confirmed facts, unconfirmed values and conflicting evidence. A confident natural-language explanation does not mean the belief has been calibrated numerically.
3. Besides act, observe and wait, the action set considers keeping, stopping and cancelling tasks in progress. A decision maker that only generates new execution candidates struggles with the flow of daily life as a whole.
4. Evaluate information gathering not by "did it observe something" but by "did it get the information needed for the actual decision, and how many useless observations and repeats did it make".
5. Whole-home evaluation includes multiple events, resource conflicts and time limits. Judging cleaning and windows well separately does not validate priority judgement.
6. Look together at over-intervention across the whole episode, missed needed interventions, action completion, response to interruptions, API time and number of calls. Single-time action accuracy alone has trouble separating a policy that only waits from over-acting.
7. Even if evaluation labels use information about the future or hidden intent, if the model could not observe that information, acceptable observe / wait alternatives must be set too. Do not demand omniscient answers.
8. The common sense of the synthetic data author and of the model may share the same bias. Set counterexample pairs, edge cases and failure feedback first, and do not change the answers to fit the results after running the model.

## Recommended reading order

The order that tackles the design question directly is **POMDP §3 → Active Perception §II · §VIII → Horvitz's From Beliefs to Actions → Options → BDI → Simplex**. No need to implement them all. The first three sort out "what is known, what to look at more, and when to act", and the last three can make concrete "how long to keep going, when to change, and who approves execution".
