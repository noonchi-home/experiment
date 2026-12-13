# The current question

Below is the question as it was posed, in English. The leading # was the instruction to have Claude review the Codex draft objectively.

---
# Current state: gas valve, flame and burner temperature, windows, vacuum, gas / carbon monoxide / smoke levels, dust per room, rain detection
Time course: how long something has been on (gas 42 minutes), trends (pot temperature rising), when a person was last detected
People: occupancy per room, estimated activity (cooking, sleeping, out), whether there are children or elderly people, usual daily patterns
External: weather forecast, outdoor fine dust, time of day
Device actions: possible actions, side effects, execution conditions (e.g. noise while someone is asleep)
Household policy: set once at installation (e.g. gas: warning first)
Object memory (cup example): a record of what happened to each object
How is this input data going to be interpreted?

Layer 0 safety rules (code): shut off immediately if gas or smoke levels exceed the threshold. The LLM cannot override this, and it works even if the API responds late.
Layer 1 interpretation (LLM): estimates invisible states and writes the evidence and degree of confidence.
Layer 2 proposal (LLM): for each candidate action, writes the expected effect, the harm if wrong, and whether it can be undone.
Layer 3 approval (code): chooses the final action with a harm cost table and rules.
Layer 4 feedback: stores actions the user reverted (e.g. turning the gas back on after the AI turned it off) as misjudgement records.
Each of these would have a huge amount of logic inside.

And are there really no good papers?
Something like "when there is this data, the AI reaches this conclusion".
The first situation will be the cup: whether to tidy it or not.
All input data will be made as synthetic data for now.
"ContextAgent (2025)" is the closest among current papers (though still not great): it judges the situation proactively and acts. Our topic is proactive.
---

# Existing conditions needed

- The goal is a proactive AI that judges the need for help from the situation in the home on its own, without being commanded each time. Information and questions received from the user should be almost none.
- The first experiment is judging whether to tidy a cup, and all input is synthetic data.
- Experiments currently use the DeepSeek API, with plans to consider local Qwen and training / model modification later. The current model and structure are not settled.
- When information is insufficient to decide an action, the model should be able to decide what extra information to get. The original example: checking whether there is something in the cup.
- The aim is to get concrete ideas from well-known, validated research on action decisions. This request is research and explanation, not a request for real robot control, API experiments or training runs.
- The reference date is 2026-10-23.

# Scope of this review

Review the original text of the Codex answer, passed as a separate candidate, against the requirements above and the attached source material. This is a new review context, and earlier models' opinions or agreement are not provided. Experiments not in the material are not taken as having been run.
