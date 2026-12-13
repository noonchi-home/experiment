# How to run the intent comparison experiment

[Results and score sheet](../README.md) · [Archived raw data](../data/)

The 11 Python files are copies of what was run at the time. They use only the Python 3 standard library. The archived results can be opened directly from the links. The commands below call the models again and cost money. The service must still offer the models.

## Comparing the 15 scenes

Run from this code folder. The OpenAI key is read from OPENAI_API_KEY in the environment. Each command can be run on its own.

~~~powershell
python -X utf8 direct_ask.py
python -X utf8 fsm_test.py
python -X utf8 ip_run.py
~~~

In order: asking with the whole log as prose, asking with the observations turned into state changes, and inverse planning with the base and warning settings. Each result is saved next to the code as direct_ask_raw.json, fsm_test_raw.json and ip_run_raw.json. The first two commands overwrite earlier results; inverse planning skips scenes already in the existing results. To compare from scratch every time, copy only the 11 Python files to a new folder and run there. The raw data for publication is kept separately in the data folder of this experiment.

## Scenes and pilot tests

- ip_scenes.py holds, for each scene, the English observations, the robot's action rules and the Korean answer. The Korean answer is used to check the results.
- logprob_check.py is an early check of whether the model returns output probabilities for the answer candidates.
- logprob_reliability.py, logprob_reliability2.py and yesno_test.py check whether scores change with the order of the choices and with repetition.
- verbal_score_test.py, scoring_methods_test.py and ga_warn_test.py check the effect of answering with a number, of a weighted mean using the output probabilities of the numbers, and of an overconfidence warning.

The pilot tests are also run one by one from this folder. Files that test OpenAI and DeepSeek together also use DEEPSEEK_API_KEY. The cost of the inverse-planning run was computed with the prices written in the code at the time; a rerun costs whatever the service charges for the answer length.

## How the candidate score was chosen

At first the model picked "possible / not possible". The result changed with the order of the choices, or the scores bunched at the two ends. Answering with a number still produced ties in steps of 5, so a method was tested that multiplies each number the model could have output by its output probability and averages them.

<details>
<summary>Show the 6 pilot tests behind the score and their raw data</summary>

For example, "the user wants to drink later" and "the user does not want the drink" can both explain the action "pushed the cup aside". To separate such candidates, the methods below were tried on 8 short intent–action pairs. Whether each should come out "high" or "low" was also set in advance by the AI assistant.

| Pilot test | Observation and next choice | Raw data |
|---|---|---|
| Pick "possible / not possible" as A or B | For some models the score changed a lot when the order of the choices was swapped. | [Choice order and repetition results](../data/logprob_reliability_raw.json) |
| Compare the A/B method with a content-free choice on other models | For gpt-6-sol and gpt-6.1-terra, all 48 results per model came out as 0 or 1. | [Extra tests per model](../data/logprob_reliability2_raw.json) |
| Answer yes or no | gpt-6.1-terra got the expected direction, but all 48 were extreme values, so differences between candidates could hardly be expressed. | [Yes/no results](../data/yesno_raw.json) |
| Say a number from 0 to 100 | Scores spread from 5 to 95, but all were multiples of 5, so ties appeared. | [Number answers](../data/verbal_score_raw.json) |
| Weighted mean of the numbers the model could have answered, by their output probabilities | For the cup-clearing action, "may drink it later" and "does not want it", tied at 90, split into means of 90.6 and 86.8. A version asking for a warning and the reasons on both sides was compared too. | [Number weighted mean and reasons](../data/scoring_methods_raw.json) |
| Weighted mean plus one line warning against overconfidence | The same two candidates averaged 81.3 and 74.7. To see the warning's effect, the 15 scenes were run with both the base and the warning settings. | [Results with the warning](../data/ga_warn_raw.json) |

</details>

In the real 15 scenes, if even the highest-scoring candidate fell below a bar, more candidates were to be generated. The bar was 30 points for the base setting and 40 for the setting with the overconfidence warning. More candidates were generated in 0 scenes, and the top sentence was the same in both settings in 11 scenes. The log of both settings together shows 1,107 calls, 0 errors, 5 min 24 s. [Run log](../data/ip_run_out.txt)
