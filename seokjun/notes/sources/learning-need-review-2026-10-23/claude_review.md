## Candidate review: the relation between using a local model and further training

**Verdict: needs partial revision (revise).** Nothing is wrong, and the first sentence answers the question directly. But two places where a non-specialist could misunderstand are better strengthened.

**Review scope:** only the candidate text included in the message was read. No external search, actual training or reading of other files. The original text of "Claude's initial proposal" was not received, so whether the candidate summarised it accurately cannot be judged.

### What is right
- **Public models usable right away:** models released after pretraining and instruction tuning, like Qwen instruct models, can be used for inference right away without further training. Separating "it runs" from "it does our task well" is also right.
- **Whether weights change:** designing input, memory, tools and procedures does not change model weights. Fine-tuning changes model behaviour. LoRA freezes the original weights and trains only small additional parameters.
- **Training targets:** the explanation that observation choice and choosing whether to act or wait can be training targets is sound. Supervised learning on reviewed judgement records is possible.
- **Careful premises:** not using DeepSeek's answers as is as answers, not assuming what worked on DeepSeek works on a local model, and that problems where the information itself is missing cannot be solved by training — all appropriate.

### What needs revision
**1. The relation between time history and training**
- The sentence "training on cases that look at the time history and current observations…" can be misread in two ways:
  - after training, the model remembers our home's history.
  - the model keeps learning automatically while in use.
- In fact, facts like "the window was opened yesterday" do not go into the weights. Fine-tuning does not happen automatically during use either.
- Example sentence to add: "The home's history and daily patterns are input each time through a record and memory store, not training. Further training is a separate job run occasionally on collected cases, and what it learns is the way of judging: 'how to read the history and what to check more'."

**2. What the baseline and separate evaluation mean**
- There is the sentence "check on situations not used for training", but why, and under what conditions the comparison is made, are missing.
- Example sentence to add: "Evaluation situations are set aside and fixed before training. Before- and after-training models are compared with the same input format and tools. The comparison should be a pre-training model with a well-refined prompt so that the training effect is not inflated. Evaluating on problems used for training mistakes memorisation for ability."
- There is also a counterexample from synthetic data. If evaluation problems are made with the same generator and the same templates, they are twin problems differing only on the surface, and scores can be inflated. Evaluation problems are better made with different templates or different combinations.
- Accuracy alone is not enough as an evaluation criterion either. The number of questions asked of the user, unnecessary actions and safety-related errors should be looked at too.

### Recommendations (not required)
- **The LoRA cell in the table:** "yes… original weights are frozen" looks contradictory. Changing it to something like "yes, the model's behaviour changes. Full fine-tuning modifies the original weights, while LoRA leaves them as they are and trains small additional parameters attached to them" is less confusing.
- **The "information is missing" paragraph:** if the observation tools already exist, "noticing that information is lacking and choosing an observation" is a training target. Adding one line on this distinction links better to the core goal.
- **Safety-related actions such as gas:** recommended to add a line that, whether trained or not, there are mechanisms blocking them by rules or getting confirmation from a person.
- **Using DeepSeek output for training:** the terms of use need checking for whether it can be used as training data. Not checked directly here, so it cannot be judged.

### What is wrong
Nothing.
