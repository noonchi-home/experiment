# A POMDP primer and papers on proactive daily-living assistance robots

Researched: 2026-10-26 (Korea time)

"POMDG" in the request was taken from context to mean POMDP (Partially Observable Markov Decision Process). If a different concept was meant, this list needs to be reselected. This work is literature research; it did not add a POMDP to the existing reflect FSM implementation or run model experiments.

## Relation to the current experiment

The current implementation is an experiment that keeps a procedural memory, the habit memory, in the form of an FSM (finite state machine: daily stages and per-condition rules), which a VLM (a model that understands photos and text together) refers to when judging actions. The POMDP's updating of state probabilities and choosing actions by cumulative reward are not implemented yet.

A POMDP keeps the real situation, which cannot be known directly, as a probability distribution over several possibilities, updates it as observations come in, and chooses actions considering future benefits and costs. This probability distribution is called the belief, that is, the belief about the current situation. States, actions, state transition probabilities, observation probabilities, rewards and costs, and the planning horizon must be defined. The general explanation rests on the primer below and the [POMDP chapter](https://agentmodels.org/chapters/3c-pomdp) of an authors' public textbook.

An example of applying it to our scenario: when a plate is left on the table and no one is visible, it is uncertain whether the meal is over or the person has stepped away briefly. Use existing observations and new photos to update the two possibilities, and compare the cost of tidying too early, the cost of waiting and the value of further observation. This is a proposed experiment design, not a result already obtained.

## One primer paper

**Iadine Chadès, Luz V. Pascal, Sam Nicol, Cameron S. Fletcher, Jonathan Ferrer-Mestres (2021). A primer on partially observable Markov decision processes (POMDPs). Methods in Ecology and Evolution, 12(11), 2058–2072.**

- [Free full text](https://besjournals.onlinelibrary.wiley.com/doi/10.1111/2041-210X.13692)
- [DOI](https://doi.org/10.1111/2041-210X.13692)

A primer written for applied ecology researchers, not computer science algorithm specialists. It explains whether to spend resources on protection or on further surveys when it is unknown whether an unobserved animal is really absent or simply not yet found. For us this connects to the problem that "the person is not visible" is not the same as "the person has finished eating and gone out".

First read the introduction, section 3.1 (when a POMDP is needed), Figure 1 and section 4.1 (act on current information or gather more). Then move on to the components in section 3.2 and the probability updating and action choice in section 5.1. This does not mean the whole paper is easy material for a complete non-specialist; the later parts need knowledge of formulas and algorithms.

An easier warm-up is Anthony R. Cassandra's [POMDPs for Dummies](https://www.pomdp.org/tutorial/index.html). It is not a formal paper or book, but an author's tutorial that uses pictures and intuition more than formulas. One can start from "I am clue-less". The formal primer requested is the 2021 paper above; this tutorial is supporting material.

## Application paper 1: modelling what to help with at home

**Ioannis Kostavelis, Dimitrios Giakoumis, Sotiris Malassiotis, Dimitrios Tzovaras (2017). A POMDP Design Framework for Decision Making in Assistive Robots. HCI 2017, pp. 467–479.**

- [Publisher bibliography · abstract](https://link.springer.com/chapter/10.1007/978-3-319-58071-5_35)
- [Research project's public full-text PDF](https://ramcip-project.iti.gr/system/files/apomdpdesignframeworkfordecisionmakinginassistiverobots.pdf)
- DOI: 10.1007/978-3-319-58071-5_35

It proposes a way to design a home assistive robot's decision problem as a POMDP. It deals with daily-living help cases such as checking and fetching a missing ingredient while cooking, and checking and responding when the fridge, cupboard or appliances were not properly closed or finished. It considers incomplete sensor information and recognition failures, defines states, actions, observations and rewards, and gives the belief update formula.

**Why it is recommended for us:** a good reference for how to split situations such as needing milk or not knowing whether the meal is over into states and observations, and how to define checking and fetching objects as actions. Being set in a home makes it the most direct of the three.

**Validation scope:** centred on the design framework and simulation checks. Original section 4 explains that the policy's validity was evaluated in simulation, and section 5 leaves integrating the whole task and communication planner as future work. It must not be presented as a result validating all actions together in a real home. This was confirmed on pages 9 and 12 of the public PDF the researcher checked.

## Application paper 2: deciding whether to observe more or help first

**Juan Carlos Saborío et al. (2025). Uncertainty-Resilient Active Intention Recognition for Robotic Assistants. arXiv:2508.19150v1.**

- [Full text HTML](https://arxiv.org/html/2508.19150v1)
- [Bibliography · PDF link](https://arxiv.org/abs/2508.19150)

While a person assembles one of two kinds of insect house, the robot estimates and brings the needed parts. Without explicit instructions from the person, it estimates intent and needs by observing whether parts are present and the state of assembly. A POMDP planner chooses between actions that gather more information and actions that bring parts. Even after recognition errors and action failures, it updates its belief with new observations and outcomes.

**Why it is recommended for us:** the structure for comparing further observation with help in uncertain cases, like "the milk seems missing but may be hidden" or "the meal seems over but it is not certain", can be drawn on. The actual paper uses YOLO-based recognition; putting a VLM in the recognition part would be our own design change.

**Validation scope:** the system was integrated into a real mobile robot and demonstrated, and reproducible quantitative evaluation was done with two kinds of simulation. It handles colour-coded assembly parts, so it is not a paper validating meal understanding in ordinary homes. Computational cost and waiting time are given as limits. Original sections III–V and VI were checked. The text also links demo code, but this research did not check whether that code runs.

## Application paper 3: clearing a table and considering the user's trust

**Min Chen, Stefanos Nikolaidis, Harold Soh, David Hsu, Siddhartha Srinivasa (2018). Planning with Trust for Human-Robot Collaboration. ACM/IEEE HRI 2018.**

- [Lab's public full-text PDF](https://adacomp.org/wp-content/uploads/2018/06/hri18.pdf)
- [DOI](https://doi.org/10.1145/3171221.3171264)

A person and a robot clear objects from a table together. How much the user trusts the robot is not directly visible, so it is modelled as a hidden state and estimated from the user's interventions and action outcomes. It considers long-term team performance, such as whether to pick up a fragile object right away or handle low-risk objects first.

**Why it is recommended for us:** it prompts thinking about the problem of distinguishing "the robot can tidy" from "the user wants it tidied now". Useful when designing future tidying experiments that reflect user interventions or preferences. But what this paper estimates is mainly trust, not variables such as "whether the meal is over" or "permission to tidy". Adding such variables is our extension.

**Validation scope:** the paper reports a simulation-based user study with 201 people and a real-robot user study with 20. It deals with carrying out a tidying task appropriately, but must not be described as research that works out the end of a meal and leaving from daily-life video alone. The abstract and the text's trust-POMDP and user study parts were checked.

## Recommended reading order and questions leading to implementation

1. Understand "the real state and the observation differ" through the primer's examples. If it is hard, read the supporting tutorial first.
2. Use the home design paper to set out the states, actions, observations and costs of our meal scenario.
3. Use the 2025 intention recognition paper to look at the structure linking photo recognition and probability updates with further observation and action choice.
4. Read the 2018 table-clearing paper when dealing with user reactions and long-term trust.

The proposed division of roles is below. It is not yet an implemented or validated conclusion.

- Reflect FSM: remembers this user's repeated daily procedures and help rules.
- VLM: extracts observable cues from consecutive photos.
- POMDP: updates the probabilities of possible situations from the observation history, and compares the costs and future outcomes of actions.
- Output: instead of real robot control, presented as text such as "fetch the milk", "move the cup to the sink", "wait and observe again". If an asking action is included, the observations of answers and non-answers must be modelled too.

Putting in the reflect FSM's natural-language rules as is, or using only the confidence a VLM states, does not make a POMDP implementation. It needs probability models of state transitions and observations, rewards and costs, belief updating, and planning or a policy that uses them. Probabilities stated by a VLM are not assumed to equal validated observation probabilities. How to reflect the reflect FSM's memory in the probability model also needs separate design and checking.

Decision experiments are possible without a real robot, but evaluating multi-step planning requires simulating or providing the outcomes and next observations after the chosen actions. Proposed: an experiment giving the same scenes to the method using only the existing reflect FSM and to the method combined with a POMDP, comparing wrong help, missed help and delay. This must be stated as a reflect FSM + POMDP extension experiment beyond the scope of reproducing the original paper.

## Research record

- Public material from authors, conferences, publishers and labs was checked first. The collection time of search results was not used as a paper's publication year.
- Claims confirmed in the originals were kept separate from proposals for applying them to our environment.
- A separate research agent cross-checked the home design paper's original and robot application candidates, and the main agent checked the primer and public originals and compiled this document.
- The README, code, existing model results and public ZIP were not modified. No new VLM API calls or experiment costs were incurred.
