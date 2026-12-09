# COACHI Mode on AI-Generated Videos — Proactive Help for Users with Developmental Disabilities (2026-11-22)

## Summary

I built a coach mode (COACHI) on a copy of noonchi and ran it on 9 AI-generated videos (6 appliance scenes, 3 medicine-taking scenes). Two scenarios worked, but most failed, and the mode was judged unsuitable for the final project and was discarded.

## Why I ran this experiment

- I wanted to check whether noonchi could also serve users with developmental disabilities: acting on appliance signals and making sure essential habits (such as taking medicine) are kept.

## What I did

- Copied noonchi, added a care profile with its own seed FSM, habit records, and rule-based actions.
- Streamed the videos to the server as a phone would. VLM and decision model: OpenAI `gpt-5.4-mini`.

## Results

| Scenario | Result |
|---|---|
| Fridge door opens → prepare cup and plate | Success |
| Essential habit (medicine) → bring medicine and water without asking | Success (habit records were entered by hand) |
| Record medicine-taking from video | Partial: recognized in 1 of 9 runs |
| Leaves the table mid-meal → follow and watch | Failed |
| Finishes eating and watches TV → clear the table | Failed |
| Watch beside the user after a plan | Not confirmed |

## Conclusion

Discarded. It was judged unsuitable for the final project: the meal state could not be kept once the user left the view, medicine-taking was rarely recognized, and the mode needed its own copy of the whole app.

## Files

Only this README is kept. The app copy, report, and run records are in the repository history (commit `0f7d576` for the app copy, commit `43f3fed` for the report and timelines). The generated videos and frames are not uploaded.
