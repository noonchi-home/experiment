**It is right that a local model is first tried without further training. But it has not been decided to never train it in the end.** The idea is to secure the performance before further training as a baseline and compare the effect of the training our task needs.

Among models like Qwen, some are released already through pretraining and instruction tuning so that they can answer questions. Such models can be downloaded and used for inference right away. But "it runs" and "it handles our home decision-making well enough" are different questions, so it has to be actually tested.

Our work can be thought of in two parts.

| Work | What it does | Does it change the model's trained parameters? |
| --- | --- | --- |
| designing input, memory, tools and the judgement procedure | give the time history and current state, query needed information, and receive action results back | usually not |
| further training · fine-tuning | train on reviewed cases to adjust situation interpretation, observation choice and act/wait choice to our task | yes. With LoRA, usually the original weights are frozen and small additional parameters are trained |

**If we train, it is not just teaching the answer format; the action decision-making you care about can also be a training target.** For example, training on cases that look at the time history and current observations, choose what further information is needed, and act or wait depending on that observation's result. Whether performance actually improves must be checked separately.

My proposal is to prepare data from now on with further training in mind.

1. Test the judgement flow on synthetic situations with the DeepSeek API, and record observations, chosen tools, tool results, actions, successes and failures.
2. Do not use the API's answers as is as answers; collect reviewed and corrected records as training candidates.
3. Evaluate local model candidates on the same task before further training too. Do not assume a small local model does well because DeepSeek did.
4. When information is sufficient but judgement and observation choice keep going wrong, and correction data is ready, compare with a fine-tuned model. Check whether it also improves on situations not used for training.

Conversely, if the problem is that information itself, such as whether a person is present, is missing and so cannot be told apart, training alone cannot find the real answer. Then the observation tools and input setup need strengthening first. If a model does well enough, the possibility of using it without further training is also kept open.

So the current proposal is **not "no training", but to make before-and-after-training comparison possible and decide on further training fitted to our way of judging based on the evidence**.
