# Proactive home AI decision-making — request for an independent opinion

This document is the first independent input, containing only the problem and conditions. Codex's opinions, solutions, paper recommendations, earlier explanations and research records are not included. Do not look for and read existing work files or other models' opinions; write an independent opinion based only on the requirements given. The model must be the specified Claude Opus 5.5, effort max. If unsupported, do not substitute another model.

## The current request (in English)

It is more complex. For example: what to do when it is raining and a window is open; when the gas is on but no one is cooking; or when someone is cooking and the gas is on (then the gas must not be turned off); when there is a lot of dust in the master bedroom (then the robot vacuum should run). In short, it has to judge on its own according to the environment and situation in the home. What information is needed to judge, how to judge, and how to make action decisions all have to be thought through, and this is the really hard part. This time an API will be used, but should the real implementation be multi-agent, fine-tuned or a modified model? Or are there well-known papers on action decision-making (there must be many prominent, validated, award-winning ones)? The aim is to take ideas from them. Think about it for about 30 minutes; it is a very important decision and will not be made right away but through continued meetings.
First think it through, then independently give it to Claude Opus 5.5 max to see what it thinks. That gives two views, Claude's and Codex's. Pass each view to the other and have them give each other feedback. Then summarise and report, so the two views after feedback can be read.

## The explanation just before (in English)

Almost no information should come from the user. The topic is preemptive, i.e. proactive: assume the data has all been collected, and the AI decides. What is being studied is the AI's action decision-making logic, which is said to be a very active and very hard research area, and it should be used as well as possible.
An AI will probably be used (later perhaps a local Qwen, since it allows fine control), but for now the DeepSeek API will be tried. Various data will come in as input (decide what: basically time-series data, and for the cup example, the data so far about the cup, and possibly data from more areas). Then it decides internally (this is the important part) whether more data is needed (e.g. to decide, it needs to see whether there is something in the cup) or whether it can decide on an action. State your understanding of this, without doing anything.

## Settled conditions

- The first experiment makes synthetic data, feeds it to a real model API and observes the results.
- The API currently intended is DeepSeek, with local Qwen and others to be considered later. The final model and structure are unsettled.
- Explanations understandable to non-specialists are wanted.
- This meeting does not implement real products or control devices; it reviews several alternatives.
- The explanatory frame given earlier is four stages: perception, evaluation, decision, execution and feedback. This frame is not a mandatory condition to adopt.
- The requested procedure is that after the first independent opinions, the two models see each other's opinions, exchange real feedback, and both revised opinions are shown.

## This independent response

From your point of view, explain the nature of the problem, the information needed, how to judge, choosing further observation and actions, possible implementation approaches with pros and cons, major papers and ideas to take, and what to check in the first experiment. If recommending a direction, write its grounds together with counterexamples and conditions under which the choice would change.

Separate what is known for certain about papers' existence, venues, awards and numbers from what needs external checking. Do not describe unchecked material as read. Do not guess and match other models' opinions in the current conversation, or oppose them by force. This is not the stage of settling the final design or making models agree. Write a Korean research opinion that is concrete enough.
