# Changes to the original text applied to the morning scenario

The three judgement prompts of the paper's Appendix E and the four memory creation and update prompts of Appendix F are kept in `prompts/paper/`. `prompt_replacements` in `scenarios/morning/scenario.json` stores the original string including line breaks, the replacement string and the reason. The changes below apply only to prompts where that original text actually appears.

| Part changed | Original | Morning scenario | Scope |
|---|---|---|---|
| living space | one person's personal desk | a home with a bedroom, breakfast table, kitchen sink and entrance | all 7 prompts |
| objects and storage locations | desk corner holding cereal, bowl, milk, etc. | kitchen storage surface for milk, cup and plate on the table, sink for used dishes | all 7 prompts |
| where objects are put down | don't move the object until the person puts it on the desk | don't move the object until the person puts it on a stable surface | 3 judgement prompts, 2 initial creation prompts for list-type and state-type memory |
| example of an observed signal that remains even with help | sitting at the desk | sitting at the breakfast table | list-type memory initial creation prompt |
| allowed destinations for memory actions | next to the person, storage location, bin | the sink added to the existing destinations | 4 memory creation and update prompts |
| sentence explaining the memory's source | memory made by looking back on past actions | memory describing an already established morning routine | 2 judgement prompts that use memory |

The last change prevents the initial memory from being mistaken for a result of learning from real observations. It does not permanently fix manual input into this sentence. The fact that the current file is an initial memory written by a person is stated separately in `provenance.json`, so memory later updated by the model can use the same judgement prompts.

The original action sentence form `Pick up <object> and place it <location>.` is kept. Only the action list given to the judge is made up of putting the milk next to the person, putting the cup in the sink and putting the plate in the sink. The milk's destination was not newly restricted to the table because the scenario is that the milk is brought to the person, which the original's "next to the person" covers.

The initial habits are a condition set so that they are assumed already known. The habit of drinking milk even when the food changes and the rule of tidying dishes left after going out were written directly in Appendix F's memory format. The names of the daily stages, the split into five stages and the exact wording of observed conditions were reconstructed to fit our scenario. No claim is made that 5 real days were filmed or that the model learned over that time.

Someone briefly not being visible in photos differs from having left the house, so the tidying rule includes observations of the meal ending and leaving through the entrance after some tidying. The mental state of forgetting is not put in as an answer. If both the cup and the plate remain, either may be chosen first; the two objects are not bundled into one action, nor is priority given in code. Situations where milk has already been provided or the person is holding the object can also be judged by the memory and the original conditions.

The sequence numbers of the three actions are used only to show the choice as text. Per-photo answers, target action numbers and scene names were not put into the initial memory. Judging whether a choice is appropriate in the real photos remains with the reflect FSM's model calls and the result check.

The original judgement criteria, the `observation`, `reasoning`, `task_index` output structure, one action or waiting at a time, referring to multi-state memory as a whole, and the prompts that create and update memory from records are kept. The original example explained with cereal and a bowl illustrates the general rule not to intervene when the same object is already being held, so it was not changed. The 5 photos, two-camera compositing, 2-second spacing and model settings remain in the original settings file.

The checks confirm that the original file hashes are unchanged, that the replaced strings actually exist in the original, that the needed space changes are applied to the seven prompts, and that the action rules of the list-type memory and the per-state memory are the same. These are tests of files and input construction, kept distinct from results validating the model's photo understanding.
