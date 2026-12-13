# Proactive home AI judgement — recent research and evidence
Reviewed: 2026-10-23. Centred on originals and conference and author material. No API experiments or model training were run.

## Key findings

The papers for this task are better read in separate groups: "planners that carry out a given command", "proactivity that finds the need to intervene without a command", "accumulated memory and environment state", "information gathering that finds out what is unknown", and "evaluation of the execution process". It is hard to say that one famous paper validated all of them.

- For the current API experiment, ReAct's observe → choose → run tool → new observation structure and EAI's representation of objects, relations and preconditions and its error classification are directly relevant.
- Proactive Agent is closer to proactivity itself, but its context is largely digital work where help is suggested to the user. It must not be read as validating the success of physical automatic execution in a home.
- Fine-tuning has real evidence of improvement, but it is a choice made after the data and evaluation scope are set. PARTNR and Proactive Agent are not evidence that small models always replace large ones in general.
- PARTNR's "multi-agent" means collaboration among several physical actors. It is not the same as a design that splits internal judgement into several LLM roles. Its centralised/decentralised results must not be read as a universal benefit of LLM debate.

## 1. ReAct — the basic structure that alternates gathering information and acting

**ICLR 2023.** [Original](https://arxiv.org/html/2210.03629), [authors' explanation · code](https://react-lm.github.io/).

Original §2 and §4 alternate the model's written reasoning, actions on the environment and the returned observations. Evaluated on ALFWorld's text environment, WebShop and others. In WebShop Table 4, Act success is 30.1% and ReAct 40.0%; the comparison of prompting styles on the same language model must be kept separate from the comparison with learned baselines. ALFWorld's famous 71% is a best-of-6 prompt trial; the average is 57%. [Original §4 · Tables 3–4](https://arxiv.org/html/2210.03629#S4).

**Our application reading:** suitable as a skeleton where "query the inside of the cup" and "re-observe the current kitchen activity" are also actions, and the model decides again whether to act after receiving the result. This alone does not guarantee optimised observation cost, calibrated confidence or proactive goal generation. Command-following benchmarks are its main validation scope. Nor need the published reasoning text be treated as a complete account of the real internal cognitive process.

## 2. Generative Agents — a memory structure linking accumulated records to current judgement

**UIST 2023 Best Paper.** The conference states it directly in its award list. [UIST official awards](https://uist.acm.org/2023/), [original](https://arxiv.org/html/2304.03442).

Original §4 retrieves needed records from event memory by recency, importance and relevance, and links abstracted reflections with planning and replanning. It is a small-town simulation of 25 virtual characters, and §6's 100 raters compared the plausibility of behaviour. There are ablations of memory, planning and reflection, but it is not research measuring the accuracy or safety of physical control in a home. It also reports missed memory retrieval and embellished content. [Original §4 · §6](https://arxiv.org/html/2304.03442#S4).

**Our application reading:** rather than "attaching all past sensor data every time", the structure of retrieving per-object history, recent events and records related to the current candidates can be taken. Raw observations and model-made estimate summaries must be stored separately. For example, "no cooking activity observed for a long time" and "cooking has finished" must not be made into the same fact. The award shows the value of the design idea but does not replace validation in our domain.

## 3. Proactive Agent — learning when to suggest help

**ICLR 2025.** [Official bibliography](https://proceedings.iclr.cc/paper_files/paper/2025/hash/75c37811e830bf029584b1c6fac17726-Abstract-Conference.html), [official PDF](https://proceedings.iclr.cc/paper_files/paper/2025/file/75c37811e830bf029584b1c6fac17726-Paper-Conference.pdf).

ProactiveBench includes 6,790 training events and 233 evaluation events. It uses time-ordered context from keyboard, mouse, browser and so on, a synthetic environment, and accept/reject judgements. In original §4.2 · Table 3, the same Qwen2-7B goes from F1 60.74% → 66.47% before and after fine-tuning, with the same prompt, greedy decoding and the same evaluation split. But automatic evaluation is the judgement of a learned reward model. Even after fine-tuning, precision is 49.78% and false alarms 50.22%, and the authors also point to wrong interventions as a limit. [PDF §4.2 · Table 3 · Limitations](https://proceedings.iclr.cc/paper_files/paper/2025/file/75c37811e830bf029584b1c6fac17726-Paper-Conference.pdf#page=7).

**Our application reading:** learning only from cases where it acted can create a bias toward always intervening. It is grounds for including "nothing to do" and "should wait" as normal cases, and for measuring missed needed interventions and unnecessary interventions separately. There is no reason to adopt as is a structure that asks the user every time. Whether the same improvement appears after switching to home data is a separate question. Some sentences in the arXiv text disagree with the table numbers, so the report used the numbers in Table 3 of the official PDF.

## 4. PARTNR — real comparisons of collaboration, state representation and small-model fine-tuning

**ICLR 2025.** [Official ICLR paper](https://openreview.net/forum?id=T5QLRRHyL1), [authors' original HTML](https://arxiv.org/html/2411.00081), [project](https://aihabitat.org/partnr/).

It uses a world graph of houses, rooms, furniture and objects, action history and prepared skills. The data has 100,000 instructions and 60 houses. §4 compares centralised/decentralised, observation range and oracle/learned skills separately. The fine-tuning in Appendix A.10 trains an 8B model on a large model's successful ReAct records.

**Conditions behind the numbers:** under partial observation with oracle skills, §4.2 Table 2 reports 70B ReAct .73, fine-tuned 8B .70, inference 8.6× faster. These match the validation values in Appendix Table 10. In the test set of Appendix Table 11 they are .63 and .51, so the generalisation "small models are as good as large ones" should be avoided. The centralised/decentralised comparison includes differences in access to the other's state and intent. [Original §4 · Appendices A.10–A.11](https://arxiv.org/html/2411.00081).

**Our application reading:** grounds for the order of first designing object-centred state + action history, then compressing into a local model once records with verified successes and failures build up. Separate "kitchen model, window model, cleaning model" can conflict over state, resources and priorities, so role decomposition must be distinguished from introducing several independent deciders. But PARTNR is a problem of cooperation among distributed robots and people, so it is not direct comparative evidence for dividing internal LLM roles.

## 5. Embodied Agent Interface (EAI) — measuring judgement by error cause

**NeurIPS 2024 Datasets and Benchmarks Track.** [Official bibliography](https://proceedings.nips.cc/paper_files/paper/2024/hash/b631da756d1573c24c9ba9c702fde5a9-Abstract-Datasets_and_Benchmarks_Track.html), [original](https://arxiv.org/html/2410.07166).

§2 represents objects, states, relations, actions and goals, and separates four abilities: goal interpretation, subgoal decomposition, action sequencing and transition modelling. On VirtualHome and BEHAVIOR it analyses errors such as grammar, hallucination, missing steps, wrong order and preconditions. Appendices G/H compare pipelines, feedback and replanning separately. The original's evaluation modules test one ability with the LLM and fix the rest with data or tools to isolate causes. [Original §2 · Figure 4 · Appendices G/H](https://arxiv.org/html/2410.07166#S2).

**Our application reading:** don't look only at "the share that chose to turn off the gas"; distinguish whether it misestimated the cooking activity, chose the wrong goal priority, or missed an execution condition. In particular, a domain model is needed that does not lump a single `on` in the input together as gas valve open, flame present, burner power and cooking activity. This paper's four abilities are not the same classification as the four psychological stages given for the task. It evaluates given goals, so it is not read as validating proactivity itself.

## 6. IS-Bench — evaluating problems in the order of execution, not just the end state

**AAAI 2026.** [Official paper page](https://ojs.aaai.org/index.php/AAAI/article/view/40880), [PDF](https://ojs.aaai.org/index.php/AAAI/article/view/40880/44841).

It builds 161 scenarios and 388 hazards in a simulator, and evaluates at the process level whether hazard mitigation is done before or after the actions that need it. In Table 2, emphasising safety CoT on the same GPT-4o improves some safety metrics, but task success drops from 81.3% → 53.8%. This is evidence that one must not assume a "think more" prompt improves all goals at once. Results where the correct safety goals are given (L3) must be kept separate from the ability to find hazards on one's own. [PDF Table 2 · analysis](https://ojs.aaai.org/index.php/AAAI/article/view/40880/44841#page=6).

**Our application reading:** even in synthetic experiments, defining the answer only as "the gas ended up off" misses the error of suddenly turning it off mid-cooking. Intermediate states, required time, the order of intervention and whether the user's activity was disrupted must also be evaluated. Real gas equipment control policy cannot be set from this paper's numbers; for now it is used as an evaluation idea for simulated judgement experiments.

## 7. EmbodiedBench — separating high-level judgement from low-level control

**ICML 2025.** [Official bibliography](https://proceedings.mlr.press/v267/yang25f.html), [project](https://embodiedbench.github.io/).

It evaluates 1,128 tests, 4 environments and 24 MLLMs, looking separately at abilities such as common sense, vision, space and long-horizon planning. It reports the performance gap between high-level semantic tasks and low-level movement and manipulation. The numbers shown vary with model and page update times, so old "best model" numbers are not cited as the limits of all current models.

**Our application reading:** synthetic JSON → action choice is a high-level judgement experiment. It is not compared directly with overall scores that include real image input and robot control. It is not material for concluding that the task is "too hard to do", but material for marking out first what to fix in order to measure which ability. The first implementation of this task does not necessarily need a large physics simulator.

## Separating awards from applicability

| Confirmed item | Official evidence | What it means for us |
| --- | --- | --- |
| Generative Agents: UIST 2023 Best Paper | [UIST 2023 Awards](https://uist.acm.org/2023/) | a research contribution to memory, planning and reaction structures. Not validation of automatic home control |
| KnowNo: CoRL 2023 Best Student Paper | [CoRL 2023 Awards](https://www.corl2023.org/awards) | a rigorous reference for uncertainty calibration. Not copied as is into our goal of minimal questions to the user |
| ReAct · PARTNR · Proactive Agent · EAI · IS-Bench · EmbodiedBench | each conference's official paper above | publication confirmed. Awards were not checked in this research and they are not marked as award winners |

"Won an award", "published at a good conference", "code released", "benchmark reproducible" and "long-term operation in real homes" are different kinds of evidence.

## What can be proposed for the first API experiment (not paper results)

1. Represent the state as objects, places, activities, relations, times, sources and uncertainty. Separate raw observations from estimated states such as "cooking".
2. Candidate actions include not only device actions but queries, observations, waiting and cancelling. Link needed observations to concrete tools.
3. Build a baseline with one API decision maker, then compare role splitting, reviewers and fine-tuning on the same data and call/token budget.
4. Even with several deciders, the final execution authority and the latest state must be coordinated in one place to observe and prevent conflicts such as sending open and close to the same window at once.
5. Run comparisons that each remove memory retrieval, further observation and execution-result feedback. Changing a whole complex prompt at once makes causes hard to know.
6. Do not input the hidden real state of the synthetic answer as is. Instead of the answer "not cooking", provide the observations that judgement would use, and allow observe / hold for insufficient cases.
7. These papers do not prove the need for general model architecture changes. First split failures into state estimation, memory retrieval, goal choice, action order and execution checking to see which part is the bottleneck.

## Not checked in this research

- The real performance, latency and cost of the DeepSeek API or a local Qwen on this task.
- An equal-compute comparison showing internal role-based multi-LLM setups beat a single LLM.
- Performance and safety when connected to sensors and real home equipment.
- Synergy when the methods above are combined. An integrated design is a new subject for experiment.

## Additional candidate: ProHSR — directly related research to review after getting the original

**A cloud-edge collaborative framework with confidence-aware perception and cognitive dual-stream memory for proactive service robot decision-making.** Expert Systems with Applications 327 (2026), 132623. DOI:10.1016/j.eswa.2026.132623. [Publisher](https://www.sciencedirect.com/science/article/pii/S0957417426015368).

Opening the page directly failed with 403, and the authors' public text and code could not be obtained in this research. Below is the range confirmed from the abstract and introduction exposed in the publisher's search index.

- A home proactive service framework linking perception → memory → judgement → feedback.
- A Visual Confidence Estimator on the edge and a dual-stream memory of short-term events / long-term user profiles.
- A lightweight language model fine-tuned on 2,500 HomeProactive cases judges the need to intervene on the edge.
- When proactive service is needed, a large model in the cloud makes the concrete plan.
- The abstract reports evaluation on 1 private and 2 public datasets, but the result tables, models used, splits, latency and success rates could not be checked.

**Reading:** a structure connected to our topic is confirmed, but there is not enough evidence to assess its superiority, reproducibility or reliability across a whole home. It is not placed on the same footing as "award-winning, validated famous methods". It is a candidate for later reading on model compression and edge/cloud separation, and no particular implementation is settled now on its basis.


## Additional key reading: ProAgent — deciding when to look at sensors more often

**ProAgent: Harnessing On-Demand Sensory Contexts for Proactive LLM Agent Systems in the Wild.** First released 2025-12-07, v2 2026-05-07. The LLM wording in the title differs between the arXiv metadata and the HTML. On 2026-09-25 the authors' lab announced **acceptance to IMWUT, to be presented at UbiComp 2027**. Awards were not confirmed. [Versions](https://arxiv.org/abs/2512.06721), [Columbia announcement](https://icsl.ee.columbia.edu/proagent-accepted-to-imwut-ubicomp/).

### Method and experiments confirmed in the original

- **Further observation:** movement and nearby-place signals from IMU/GPS turn on high-frequency observation. The VLM's proactive-help-needed / not-needed output sets the video capture interval to 5 s / 60 s. Repeated activation is suppressed for 20 s (§4.4).
- **Judgement:** real video plus location, movement, audio, recent records and relevant user preferences go into a single VLM, which decides the need for help and tool calls. A video consistency score corresponding to gaze persistence and a repeated-response filter are kept separately (§4.2–4.3).
- **Training:** base Qwen3-VL-4B. LoRA fine-tuning (rank 8, 10 epochs) on data augmented with Qwen2.5-VL-32B's explanation traces. Not just prompting experiments with the pretrained model as is (§4.3.2, 5.1.2).
- **Data:** CAB-Lite 300 items, random 60% train / 40% test. Separately, 92 hours of real life, 20 people, 5 cities. The same 20 people also took part in the user evaluation. Initial preference input and later spoken feedback are used (§5.2, 5.7).
- **Numbers:** the authors report up to 27.7% Acc-P improvement, 20.5% FD reduction, average inference 4.5 s, and 85% positive user responses. In this research the raw chart values and the denominators of the percentages were not recalculated (§5.3, 5.7).
- **Comparison conditions:** a system comparison that matches model size, but in which training, sampling, preference retrieval and the delivery filter differ together (§5.2.3).
- **Difference from ContextAgent:** it merges the two stages video → description → LLM into raw video + context → VLM, and adds control of the real sensor capture cycle over long periods (§2.2, 4.3, 5.2.3).

Basis: [ProAgent v2 text](https://arxiv.org/html/2512.06721v2).

### Reading for our task and open research questions

**It is a direct reference that connects "should we observe more often" to real sensors. But it is not a policy that solves in general "what observation is needed to check whether the cup is empty".** Choosing the capture cycle must not be stretched into optimal choice of observation target, timing, gaze direction and sensor type. An LLM filling in non-existent observations by estimation is also different from a new sensor observation.

In our synthetic experiment, observation actions can be made concrete. For example, if only the gas state is visible, estimate whether it is in use, but have it choose tools with real return values, such as querying the latest record of kitchen activity or checking the current burner image. Do not provide the hidden state before the call; reveal the new observation only after the call. This is our extended hypothesis, not a copy of the paper's implementation.

This paper cannot settle the necessity of fine-tuning or the superiority of multi-agent setups. Its 27.7% is not cited as "the improvement you get just by fine-tuning". Conditions with almost no user preferences must be tested separately, and AR information support numbers are not converted into the reliability of automatic control of windows, gas or vacuums. In the next experiment it is worth comparing **choosing only the action / choosing the observation cycle / choosing purposeful further observation** separately in the same synthetic environment and budget.
