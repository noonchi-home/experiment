**It is right that when a local model is introduced later, the idea is to first try it without further training. But it has not been decided to never train it in the end.**

The Qwen instruct models we would get are already trained, so they can be used for inference right away. But whether they judge our home situations well enough has to be checked separately. [Qwen official docs](https://qwen.readthedocs.io/en/latest/getting_started/quickstart.html)

**And if we do train further, the "action decision-making method" you care about can also be a training target.** For example, a flow like this:

> observation over time → judge what is uncertain → choose the needed observation → check the new information → act or wait

Collect reviewed cases like this and fine-tune the local model to choose observations and actions more appropriately. LoRA is one of the methods that can be considered then. Ordinary LoRA freezes the original weights and trains small additional parameters. [LoRA official explanation](https://huggingface.co/docs/peft/main/en/conceptual_guides/lora)

The order I propose:

1. **Now:** test the judgement flow with the DeepSeek API and record observations, further observations, actions and results. Review the API's answers instead of using them as is as the answers.
2. **When going local:** evaluate candidate models before further training to secure baseline performance.
3. **Then:** if there are repeated judgement errors and correction data, compare fine-tuning. Compare under the same input and tool conditions on evaluation situations not used for training or prompt revision.

Two things must be kept apart. **The home's latest history is information that is recorded and fed to the model when needed**, and **further training is a separate task that improves the way such history is interpreted and judged**. Continuously inputting data does not make the weights learn on their own.

Also, training alone cannot reliably reveal facts that were never actually observed, but **it can teach which observation to request in order to confirm such a fact.**

So my view is: **keep further training as an important candidate, and design from now on so that reviewed judgement data can be collected**. No specific local model's performance or fine-tuning effect has been tested yet.

A review by Claude Opus 5.5 / XHigh was obtained with the [ai-meeting skill](~/.agents/skills/ai-meeting/SKILL.md), and its points on separating memory from training and on evaluation conditions were reflected.
