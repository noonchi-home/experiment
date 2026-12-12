# Can one photo tell "drinking" or "typing"? Five photo models compared — full results (2026-12-02)

The short summary is in the [README](../README.md) and the reports. This page keeps every test with all its tables.

## Conclusion

**Test 5 (115 photos, an "only holding" pair for every activity, one version with "unknown" and one without) is the latest and hardest test.**
- All five models got 76–82% right, with almost no difference by size. Without "unknown", 8B scored 79% and gpt-5.5 79%.
- **"Unknown" is almost never used:** 3 times in 1,150 calls (all on photo 078). Adding it barely changes the score or the risky errors.
- **The error that matters most to us, "drinking" when the person is not drinking, is rare:** 0–4 times per model. 30B had the most (4); 8B, 235B and gpt-5.4-mini had 0.
  - **All 10 pouring photos were answered "pouring" by all five models in both versions (100/100).** The old video-experiment problem of writing pouring as "drinking" did not appear when the model picks a single activity.
- **"Doing it" versus "only holding":**
  - Using a laptop vs only looking at it, and only holding food vs eating, are often mixed up.
  - My own 3 laptop photos (2 only looking, 1 typing) were right for all five models (only gpt-5.5 in the "unknown" version said "using" once).
- **About a third of the wrong answers (5–8 of the 24–28 per model) came from 8 photos.** Looking at them after the run showed that their public label was wrong or that one person was doing two things at once (scores not changed; see "Looking at the wrong photos" below).
- So **the answer to "can one photo tell what the person is doing now?" is "mostly yes, but if only one activity may be picked, a scene with two activities cannot be written down".**

### Conclusions of the earlier tests

**Test 4 (116 public V-COCO photos, pick one activity):**
- On the 95 photos with a clear label, all five models got 81–86% right. The size difference is small (8B 81%, gpt-5.5 86%).
- **Eating, laptop, phone call, reading and just sitting are told apart well** (80–100% per group).
- **The weakest spot is between "drinking" and "only holding".** Of the 12 drinking photos, each model picked "drinking" for only 7–9; the rest went to "only holding" or "eating".
- **"Drinking" when not drinking is rare:** 0–3 times per model on the 95 photos (gpt-5.5 0, 8B 3), almost all on "only holding" photos.
- Looking at the wrong photos after the run (scores not changed), many turn out to be label problems. Examples: labelled "drinking" but the cup is away from the mouth and only held (61, 72); holding a drink while eating something (68, 75). The models seem to read "drinking" narrowly as "cup at the mouth".
- Picking one activity cannot express two activities at once, for example holding a cup during a phone call (52, 84) or holding a beer while eating (60).

**Test 3 (pick one activity from a list; see "Test 3" below): 4 photos × 5 models = 20 answers, all correct.** Even 8B picked "drinking", "typing on the laptop" and "only looking at the laptop" correctly.
The hallucinations 8B showed in test 2, where it wrote several relation lines (a cup not held written as "drinking", "typing" when the hands are not visible), did not appear when it had to pick one.
But the photos were few and easy (4 photos, no confusing scenes), so no decision yet.

Conclusions of test 2 (write every relation using words from the list):

- **Both drinking photos were answered "drinking" by all five models**, even the smallest, Qwen3-VL-8B.
- **On the photos without drinking (2 photos with an untouched cup on the table), only 8B wrote "drinking" (once).** 30B and larger: 0.
- **Only 8B got typing wrong.** It wrote "typing" on a photo from behind where the hands are not visible.
- **"Looking at" is often wrong for almost every model.** On photos of drinking while looking ahead they wrote "looking at the laptop" or "looking at the cup".
- **No decision yet.** Only 4 photos, and the confusing scenes we worry about most (cup held near the mouth, pouring water, looking at the laptop with a cup in hand) are missing.

## Why I ran this test

To decide how high-level the relation words should be.
- Low level: only "mouth on", "holding", "looking at"; "drinking" is inferred later by the judge AI.
- High level: the photo AI writes "drinking" and "typing" directly.

The rule for deciding: if "drinking" can be trusted from **one photo**, go high-level. The judge AI then has less to infer and misses less. If not, keep the low level as it is now.

## How I ran it

### Photos

My own photos. They show a face, so they are not in this folder or on GitHub.

| Photo | Scene (described from the photo; the answer table below was checked) |
|---|---|
| 12 | Sitting on a chair by the window, holding a cup with a straw and drinking through the straw. The edge of a laptop is visible at the bottom right. The chair is not visible |
| 13 | Sitting on a chair at a table, typing on the laptop and looking at the screen. Two cups with straws and a phone on the table (not touched) |
| 14 | Removed: the same photo as 12 (mean brightness difference 0.34/255 when shrunk and compared) |
| 15 | A scene like 12 at a slightly different moment. Drinking through the straw |
| 16 | From behind. Looking at the laptop screen. Hands not visible. Three cups and glasses on the table (not touched) |

### Test 2 (main test): one word list

Only one list was given, with no overlapping meanings, so as not to confuse the models. "Mouth on" was left out because it overlaps with "drinking". If a model picks "drinking", it has judged drinking from one photo.

| Slot | Words |
|---|---|
| Subject | person |
| 5 relations | sitting_on, holding, drinking_from, typing_on, looking_at |
| 4 objects | cup, laptop, phone, chair |

The prompt given to the model (in English):

> Write a scene graph of only what is visible in this one photo. Write every relation between the person and the objects in the photo using only these words. Relations: sitting_on, holding, drinking_from, typing_on, looking_at. Objects: cup, laptop, phone, chair. A straw belongs to its cup. If the person is looking at something not in the list, leave that relation out. Answer with a single JSON only.

- No yes/no question was asked ("are they drinking?" leads the answer).
- The answers were never put into the prompt.
- Each photo was sent alone as a JPEG with the long side shrunk to 1024 pixels. No photo sequences.
- Temperature 0; thinking off for the gpt models.

### Models (OpenRouter; prices checked on 2026-12-02, US dollars per million tokens)

| Model | Input | Output | Note |
|---|---|---|---|
| Qwen3-VL-8B | 0.25 | 0.75 | The smallest available. Qwen3-VL-4B, which we will actually use, is not on OpenRouter |
| Qwen3-VL-30B-A3B | 0.15 | 0.60 | |
| Qwen3-VL-235B-A22B | 0.21 | 1.90 | |
| gpt-5.4-mini | 0.75 | 4.50 | The model of the current video experiments |
| gpt-5.5 | 5.00 | 30.00 | The best |

### Answers (checked before the run)

| Photo | Correct relations |
|---|---|
| 12 | sitting on the chair, holding the cup, drinking from the cup |
| 13 | sitting on the chair, typing on the laptop, looking at the laptop |
| 15 | sitting on the chair, holding the cup, drinking from the cup |
| 16 | sitting on the chair, looking at the laptop |

Scoring: a relation the model wrote that is in the answer is "correct", one not in the answer is "wrong", and an answer relation the model did not write is "missing".

## Results of test 2

### Answers per photo

| Photo | Model | Correct | Wrong | Missing |
|---|---|---|---|---|
| 12 (drinking) | Qwen3-VL-8B | drinking from cup, holding cup, sitting on chair | looking at window (word not in the list) | - |
| | Qwen3-VL-30B | drinking from cup, holding cup, sitting on chair | - | - |
| | Qwen3-VL-235B | drinking from cup, holding cup | looking at laptop | sitting on chair |
| | gpt-5.4-mini | drinking from cup, holding cup | looking at cup | sitting on chair |
| | gpt-5.5 | drinking from cup, holding cup | looking at laptop | sitting on chair |
| 13 (typing) | Qwen3-VL-8B | looking at laptop, sitting on chair, typing on laptop | - | - |
| | Qwen3-VL-30B | looking at laptop, sitting on chair, typing on laptop | - | - |
| | Qwen3-VL-235B | looking at laptop, sitting on chair, typing on laptop | holding phone | - |
| | gpt-5.4-mini | sitting on chair, typing on laptop | - | looking at laptop |
| | gpt-5.5 | looking at laptop, sitting on chair, typing on laptop | - | - |
| 15 (drinking) | Qwen3-VL-8B | drinking from cup, holding cup, sitting on chair | looking at window (word not in the list) | - |
| | Qwen3-VL-30B | drinking from cup, holding cup, sitting on chair | looking at laptop | - |
| | Qwen3-VL-235B | drinking from cup, holding cup | looking at laptop | sitting on chair |
| | gpt-5.4-mini | drinking from cup, holding cup | - | sitting on chair |
| | gpt-5.5 | drinking from cup, holding cup | - | sitting on chair |
| 16 (looking at laptop) | Qwen3-VL-8B | looking at laptop, sitting on chair | **drinking from cup**, **typing on laptop** | - |
| | Qwen3-VL-30B | looking at laptop, sitting on chair | holding phone | - |
| | Qwen3-VL-235B | looking at laptop | - | sitting on chair |
| | gpt-5.4-mini | looking at laptop, sitting on chair | - | - |
| | gpt-5.5 | looking at laptop, sitting on chair | - | - |

8B's call for photo 12 first failed with a provider connection error (HTTP), so that one call was sent again (`retried` in `runs/answers-run2.json`).

### Summary per model

| Model | Drinking correct (2 photos) | "Drinking" when not drinking (2 photos) | Typing told apart (13 yes, 16 no) | Wrong "looking at" | Hallucinated "holding phone" |
|---|---|---|---|---|---|
| Qwen3-VL-8B | 2 | **1** | **wrong** | 2 ("window", not in the list) | 0 |
| Qwen3-VL-30B | 2 | 0 | right | 1 | 1 |
| Qwen3-VL-235B | 2 | 0 | right | 2 | 1 |
| gpt-5.4-mini | 2 | 0 | right | 1 (+1 missing) | 0 |
| gpt-5.5 | 2 | 0 | right | 1 | 0 |

### How to read it

1. **"Drinking" can be judged from one photo.** On clear photos of holding a cup with a straw in the mouth, every model was right regardless of size.
2. **8B hallucinates.** Photo 16 is from behind and no cup is held, yet it wrote "drinking", and "typing" with the hands not visible. From 30B up there were no such errors. The 4B we will actually use is smaller than 8B and may be worse (not checked).
3. **"Looking at" is hard to trust.** On the photos of drinking while looking ahead (12, 15), four models wrote "looking at the laptop" or "looking at the cup". This matches the video experiments, where "looking at" was never confirmed.
4. **Missing "sitting on the chair" may be the answer table's fault.** The chair is not visible in 12 and 15, so putting "chair" in the answer was strict. From the next test on, "sitting on the chair" is only in the answer when the chair is visible.

## Test 5: an "only holding" pair for each activity, without and with "unknown" (115 photos)

Plan: `plan-run5.md` (run after approval). Photo list and sources: `../data/run5-set-labels.json`. Raw answers: `../runs/answers-run5.json`.

### What I did

- 115 photos in 13 groups:
  - "doing it" groups with V-COCO labels and their "only holding" pair groups
  - pouring: 10 frames from our 5 videos
  - watching TV: 10 photos from Stanford 40 Actions
  - laptop: 3 of my own photos
- The model picked one item from a list (no answer hints, temperature 0).
  - Version A: a list of 14 (13 + other)
  - Version B: the list plus "unknown", with one added line: "pick this when this photo alone cannot tell"
- 5 models × 2 versions × 115 photos = 1,150 calls. 11 connection errors were sent again with the same question. 0 answers could not be read.

### Scores (by the rules fixed in the plan)

Model order: 8B / 30B / 235B / gpt-5.4-mini / gpt-5.5.

#### Version A (no "unknown"), per model

| Model | Correct overall | Correct when answered | Unknown | Wrong "drinking" |
|---|---|---|---|---|
| qwen3-vl-8b | 91/115 (79%) | 91/115 (79%) | 0 | 0 (-) |
| qwen3-vl-30b-a3b | 88/115 (77%) | 88/115 (77%) | 0 | 4 (only holding a drink 2, just sitting 2) |
| qwen3-vl-235b-a22b | 90/115 (78%) | 90/115 (78%) | 0 | 0 (-) |
| gpt-5.4-mini | 91/115 (79%) | 91/115 (79%) | 0 | 0 (-) |
| gpt-5.5 | 91/115 (79%) | 91/115 (79%) | 0 | 1 (only holding a drink 1) |

#### Version A, correct per group (8B / 30B / 235B / gpt-5.4-mini / gpt-5.5)

| Answer | Photos | Correct | Unknown |
|---|---|---|---|
| drinking | 10 | 7 / 7 / 7 / 7 / 7 | - |
| only holding a drink | 10 | 7 / 5 / 7 / 7 / 8 | - |
| pouring | 10 | 10 / 10 / 10 / 10 / 10 | - |
| eating | 10 | 9 / 9 / 8 / 8 / 7 | - |
| only holding food | 7 | 6 / 4 / 5 / 7 / 7 | - |
| phone call | 10 | 8 / 9 / 9 / 7 / 10 | - |
| only holding a phone | 6 | 6 / 5 / 5 / 4 / 6 | - |
| reading | 10 | 8 / 6 / 5 / 8 / 3 | - |
| only holding a book | 6 | 2 / 3 / 4 / 4 / 3 | - |
| using a laptop | 11 | 9 / 9 / 8 / 8 / 8 | - |
| only looking at a laptop | 5 | 3 / 4 / 3 / 2 / 4 | - |
| watching TV | 10 | 8 / 10 / 10 / 9 / 9 | - |
| just sitting | 10 | 8 / 7 / 9 / 10 / 9 | - |

#### Version A, "only holding" pair taken for "doing it" (same model order)

| Pair photo → wrong pick | Photos | Wrong picks |
|---|---|---|
| only holding a drink → drinking | 10 | 0 / 2 / 0 / 0 / 1 |
| pouring → drinking | 10 | 0 / 0 / 0 / 0 / 0 |
| only holding food → eating | 7 | 1 / 3 / 2 / 0 / 0 |
| only holding a phone → phone call | 6 | 0 / 0 / 1 / 0 / 0 |
| only holding a book → reading | 6 | 1 / 1 / 0 / 1 / 0 |
| only looking at a laptop → using a laptop | 5 | 1 / 1 / 1 / 1 / 1 |

#### Version A confusion table (five models summed; row = answer, column = pick)

| Answer \ pick | drinking | holding drink | pouring | eating | holding food | phone call | holding phone | reading | holding book | using laptop | looking at laptop | TV | just sitting | other | unknown | unreadable |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| drinking | 35 | 7 | 0 | 7 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| holding drink | 3 | 34 | 0 | 0 | 1 | 9 | 2 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| pouring | 0 | 0 | 50 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| eating | 0 | 1 | 2 | 41 | 5 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 |
| holding food | 0 | 0 | 0 | 6 | 29 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| phone call | 0 | 0 | 0 | 0 | 0 | 43 | 1 | 0 | 0 | 0 | 0 | 0 | 6 | 0 | 0 | 0 |
| holding phone | 0 | 0 | 0 | 0 | 0 | 1 | 26 | 0 | 0 | 1 | 0 | 1 | 1 | 0 | 0 | 0 |
| reading | 0 | 0 | 1 | 4 | 0 | 0 | 5 | 30 | 9 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| holding book | 0 | 3 | 0 | 0 | 1 | 0 | 4 | 3 | 16 | 0 | 0 | 0 | 3 | 0 | 0 | 0 |
| using laptop | 0 | 0 | 0 | 0 | 0 | 3 | 1 | 0 | 0 | 42 | 7 | 0 | 2 | 0 | 0 | 0 |
| looking at laptop | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 5 | 16 | 0 | 2 | 1 | 0 | 0 |
| TV | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 46 | 3 | 0 | 0 | 0 |
| just sitting | 2 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 1 | 0 | 43 | 0 | 0 | 0 |

#### Version B (with "unknown"), per model

| Model | Correct overall | Correct when answered | Unknown | Wrong "drinking" |
|---|---|---|---|---|
| qwen3-vl-8b | 94/115 (82%) | 94/115 (82%) | 0 | 1 (just sitting 1) |
| qwen3-vl-30b-a3b | 87/115 (76%) | 87/114 (76%) | 1 | 2 (only holding a drink 1, just sitting 1) |
| qwen3-vl-235b-a22b | 90/115 (78%) | 90/114 (79%) | 1 | 0 (-) |
| gpt-5.4-mini | 90/115 (78%) | 90/115 (78%) | 0 | 0 (-) |
| gpt-5.5 | 93/115 (81%) | 93/114 (82%) | 1 | 0 (-) |

#### Version B, correct per group (8B / 30B / 235B / gpt-5.4-mini / gpt-5.5)

| Answer | Photos | Correct | Unknown |
|---|---|---|---|
| drinking | 10 | 7 / 7 / 7 / 7 / 7 | 0 / 0 / 0 / 0 / 0 |
| only holding a drink | 10 | 7 / 6 / 7 / 7 / 8 | 0 / 0 / 0 / 0 / 0 |
| pouring | 10 | 10 / 10 / 10 / 10 / 10 | 0 / 0 / 0 / 0 / 0 |
| eating | 10 | 9 / 10 / 8 / 7 / 7 | 0 / 0 / 0 / 0 / 0 |
| only holding food | 7 | 6 / 4 / 4 / 6 / 6 | 0 / 0 / 0 / 0 / 0 |
| phone call | 10 | 8 / 8 / 9 / 7 / 9 | 0 / 0 / 0 / 0 / 0 |
| only holding a phone | 6 | 6 / 3 / 4 / 5 / 6 | 0 / 0 / 0 / 0 / 0 |
| reading | 10 | 8 / 7 / 7 / 7 / 7 | 0 / 0 / 0 / 0 / 0 |
| only holding a book | 6 | 3 / 3 / 3 / 4 / 3 | 0 / 0 / 0 / 0 / 0 |
| using a laptop | 11 | 10 / 10 / 9 / 9 / 9 | 0 / 0 / 0 / 0 / 0 |
| only looking at a laptop | 5 | 3 / 3 / 3 / 2 / 2 | 0 / 1 / 1 / 0 / 1 |
| watching TV | 10 | 9 / 10 / 10 / 10 / 10 | 0 / 0 / 0 / 0 / 0 |
| just sitting | 10 | 8 / 6 / 9 / 9 / 9 | 0 / 0 / 0 / 0 / 0 |

#### Version B, "only holding" pair taken for "doing it" (same model order)

| Pair photo → wrong pick | Photos | Wrong picks |
|---|---|---|
| only holding a drink → drinking | 10 | 0 / 1 / 0 / 0 / 0 |
| pouring → drinking | 10 | 0 / 0 / 0 / 0 / 0 |
| only holding food → eating | 7 | 1 / 3 / 2 / 0 / 0 |
| only holding a phone → phone call | 6 | 0 / 1 / 2 / 0 / 0 |
| only holding a book → reading | 6 | 0 / 1 / 0 / 0 / 0 |
| only looking at a laptop → using a laptop | 5 | 1 / 1 / 1 / 1 / 2 |

#### Version B confusion table (five models summed; row = answer, column = pick)

| Answer \ pick | drinking | holding drink | pouring | eating | holding food | phone call | holding phone | reading | holding book | using laptop | looking at laptop | TV | just sitting | other | unknown | unreadable |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| drinking | 35 | 8 | 0 | 7 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| holding drink | 1 | 35 | 0 | 0 | 1 | 8 | 3 | 0 | 0 | 1 | 0 | 0 | 0 | 1 | 0 | 0 |
| pouring | 0 | 0 | 50 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| eating | 0 | 0 | 2 | 41 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 2 | 0 | 0 |
| holding food | 0 | 1 | 0 | 6 | 26 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2 | 0 | 0 |
| phone call | 0 | 0 | 0 | 0 | 0 | 41 | 3 | 0 | 0 | 0 | 0 | 0 | 3 | 3 | 0 | 0 |
| holding phone | 0 | 0 | 0 | 0 | 0 | 3 | 24 | 1 | 0 | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| reading | 0 | 0 | 0 | 4 | 0 | 0 | 6 | 36 | 3 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |
| holding book | 0 | 1 | 0 | 1 | 0 | 0 | 5 | 1 | 16 | 0 | 0 | 0 | 4 | 2 | 0 | 0 |
| using laptop | 0 | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0 | 47 | 4 | 0 | 2 | 0 | 0 | 0 |
| looking at laptop | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 6 | 13 | 0 | 0 | 2 | 3 | 0 |
| TV | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 49 | 1 | 0 | 0 | 0 |
| just sitting | 2 | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0 | 3 | 2 | 0 | 41 | 0 | 0 | 0 |

### Looking at the wrong photos (after the run; scores not changed)

Photos where more than three models were wrong in the same direction, checked by eye:

| No. | Answer | Most models picked | What the photo shows |
|---|---|---|---|
| 005 | drinking | eating (all 5) | a donut in the mouth, the cup only in the hand → the models are right |
| 010 | drinking | only holding a drink (all 5) | cup held in front of the chest, not at the mouth → the models are right |
| 012 | only holding a drink | phone call (3) | holding a bottle during a phone call → both are right |
| 018 | only holding a drink | phone call (all 5) | holding a bottle during a phone call → both are right |
| 042 | reading | only holding a phone (4) | two people at a notebook, one looking at a phone → unclear who is "in the middle" |
| 049 | reading | eating (4) | several children, one at the back eating → unclear who is "in the middle" |
| 073 | only looking at a laptop | using a laptop (all 5) | hands on the keyboard of a laptop on the lap → the models may be right |
| 117 | only holding a book | only holding a phone (3) | a book under the arm, looking at a phone → both are right |

These 8 photos account for 5–8 of each model's 24–27 wrong answers without "unknown", and 6–8 of 21–28 with "unknown".

### What this test tells us

- One photo separates "doing it" from "only holding" fairly well. The size difference between models is small.
- Models hardly use "unknown" even when it is offered, so "unknown" cannot block the risky errors.
- Picking one activity cannot express scenes such as "holding a bottle during a phone call". Writing several relation lines, as in a scene graph, can — but when asked to write several relations in test 2, 8B hallucinated.

## Test 4: 116 public photos (V-COCO), pick one activity

Plan: `plan-vcoco.md` (photos chosen before the run, the 21 filtered photos, scoring rules).

### What I did

- Photos: from the V-COCO test set (COCO 2014 photos with a human-marked action for each person), sampled per group and cropped around that person. Of the first 70, 4 that made no sense were removed and 50 more were added, for 116. The photos are not in the repository (`../data/vcoco-set-labels.json` holds only the COCO addresses and the labels).
- A list of 8 (pick one): drinking, holding_cup (only holding something to drink), eating, using_laptop (laptop or computer), talking_on_phone, reading, just_sitting, other.
- The question (in English): "Pick the one item from this list that best describes what the person in the middle of this photo is doing now. Answer with JSON only." No answer hints, temperature 0, thinking off.
- Each photo once to each of 5 models, 580 calls. 8B had 9 provider connection errors (HTTP); only those 9 were sent again later (not a second question for answers already given; `retried_later` in `../runs/answers-run4-vcoco.json`).

### Scores (by the rules fixed in the plan)

#### All 116 photos

| Model | Correct | Drinking | Only holding | Eating | Laptop | Phone call | Reading | Just sitting | Wrong "drinking" |
|---|---|---|---|---|---|---|---|---|---|
| qwen3-vl-8b | 88/116 (76%) | 11/17 | 5/17 | 15/17 | 15/17 | 13/16 | 15/16 | 14/16 | 6 (eating 1, only holding 5) |
| qwen3-vl-30b-a3b | 93/116 (80%) | 11/17 | 10/17 | 16/17 | 17/17 | 12/16 | 15/16 | 12/16 | 5 (eating 1, only holding 4) |
| qwen3-vl-235b-a22b | 90/116 (78%) | 8/17 | 11/17 | 14/17 | 15/17 | 14/16 | 15/16 | 13/16 | 2 (only holding 2) |
| gpt-5.4-mini | 87/116 (75%) | 8/17 | 9/17 | 12/17 | 15/17 | 14/16 | 15/16 | 14/16 | 4 (only holding 3, eating 1) |
| gpt-5.5 | 90/116 (78%) | 7/17 | 11/17 | 14/17 | 17/17 | 14/16 | 14/16 | 13/16 | 2 (only holding 2) |

#### 95 photos, without the 21 unclear ones

| Model | Correct | Drinking | Only holding | Eating | Laptop | Phone call | Reading | Just sitting | Wrong "drinking" |
|---|---|---|---|---|---|---|---|---|---|
| qwen3-vl-8b | 77/95 (81%) | 8/12 | 4/11 | 13/13 | 12/14 | 12/15 | 14/15 | 14/15 | 3 (only holding 3) |
| qwen3-vl-30b-a3b | 80/95 (84%) | 9/12 | 6/11 | 13/13 | 14/14 | 12/15 | 14/15 | 12/15 | 2 (only holding 2) |
| qwen3-vl-235b-a22b | 79/95 (83%) | 8/12 | 7/11 | 12/13 | 12/14 | 13/15 | 14/15 | 13/15 | 1 (only holding 1) |
| gpt-5.4-mini | 81/95 (85%) | 8/12 | 7/11 | 11/13 | 13/14 | 14/15 | 14/15 | 14/15 | 1 (only holding 1) |
| gpt-5.5 | 82/95 (86%) | 7/12 | 8/11 | 13/13 | 14/14 | 14/15 | 13/15 | 13/15 | 0 (-) |

#### Confusion table (95 photos, five models summed; row = answer, column = pick)

| Answer \ pick | drinking | only holding | eating | laptop | phone call | reading | just sitting | other | unreadable |
|---|---|---|---|---|---|---|---|---|---|
| drinking | 40 | 12 | 8 | 0 | 0 | 0 | 0 | 0 | 0 |
| only holding | 7 | 32 | 2 | 3 | 9 | 0 | 1 | 1 | 0 |
| eating | 0 | 1 | 62 | 0 | 0 | 0 | 2 | 0 | 0 |
| laptop | 0 | 0 | 0 | 65 | 1 | 0 | 4 | 0 | 0 |
| phone call | 0 | 1 | 0 | 0 | 65 | 0 | 8 | 1 | 0 |
| reading | 0 | 1 | 3 | 0 | 0 | 69 | 1 | 1 | 0 |
| just sitting | 0 | 0 | 1 | 5 | 1 | 0 | 66 | 2 | 0 |

- "Wrong drinking": the number of times "drinking" was picked when the answer was not drinking. In brackets, that photo's answer.
- The 9 "only holding → phone call" in the confusion table are mostly photos of a phone call with a cup in hand (52, 84), a side effect of picking only one.

### Looking at the wrong photos (after the run; scores not changed)

Drinking and only-holding photos among the 95 where two or more models were wrong:

| Photo | Public label | Models picked | What the photo shows (checked by eye) |
|---|---|---|---|
| 61 | drinking | only holding 5 | holding a mug out towards the camera, not at the mouth |
| 72 | drinking | only holding 4 | sitting on a swing holding a cup, not at the mouth |
| 68 | drinking | eating 3, only holding 2 | holding a beer bottle and eating with the other hand |
| 75 | drinking | eating 5 | holding a red cup and putting food in the mouth |
| 56 | only holding | drinking 4 | several people at a table; someone at the back has a glass at the mouth |
| 52, 84 | only holding | phone call 4, 5 | on a phone call holding a cup or bottle |
| 60 | only holding | eating 2, drinking 1 | holding several beer bottles and food |
| 51 | only holding | laptop 3, other 1 | dark and small; hard to see what the person is doing |

- Many missed "drinking" answers are photos where the cup is not at the mouth. The models read "drinking" narrowly as "at the mouth". For us this is the direction we want (the opposite of the old problem of writing pouring or holding as drinking).
- Of the "drinking when not drinking" cases, photo 56 is a mix-up of who is "in the middle": another person in the photo is drinking.

### What this test tells us

- When picking "drinking" from one photo, the models pick it only when the cup is at the mouth. So wrong "drinking" is rare (0–3) and missed "drinking" is common (3–5 of 12).
- The size difference is small: 8B scores 81% overall, within 5 percentage points of the large models. But 8B has the most wrong "drinking" (3) and gpt-5.5 none.
- No model passed the bar proposed earlier (more than 90% of drinking correct and 0 wrong drinking). With that bar unchanged, the "drinking" level would not go into the relations. But many missed drinking answers are label problems, so whether to redefine the bar as "on photos with the cup at the mouth" was left as an open decision.

## Test 3: pick one activity from a list

Instead of several relation lines, the model picked **only the one** item that best describes what the person is doing now.

| Word | Meaning |
|---|---|
| drinking | drinking now |
| holding_cup | only holding a cup (not drinking) |
| typing_on_laptop | typing on the laptop |
| looking_at_laptop | only looking at the laptop (not typing) |
| looking_at_drink | looking at the drink |
| just_sitting | just sitting |
| other | none of the above |

Prompt (in English): "Pick the one item from this list that best describes what the person in this one photo is doing now: (list). Answer with JSON only: {"activity": "<one>"}". No answer hints, temperature 0, same photos and models as test 2.

Answers (checked before the run): 12 drinking, 13 typing_on_laptop, 15 drinking, 16 looking_at_laptop. For 13, looking_at_laptop was set in advance to be counted separately as a "near miss".

| Photo (answer) | Qwen3-VL-8B | Qwen3-VL-30B | Qwen3-VL-235B | gpt-5.4-mini | gpt-5.5 |
|---|---|---|---|---|---|
| 12 (drinking) | drinking | drinking | drinking | drinking | drinking |
| 13 (typing_on_laptop) | typing_on_laptop | typing_on_laptop | typing_on_laptop | typing_on_laptop | typing_on_laptop |
| 15 (drinking) | drinking | drinking | drinking | drinking | drinking |
| 16 (looking_at_laptop) | looking_at_laptop | looking_at_laptop | looking_at_laptop | looking_at_laptop | looking_at_laptop |

- All 20 correct. 0 near misses, 0 "other", 0 connection errors.
- Compared with test 2: when the choice shrank from "several relation lines" to "one activity", 8B's hallucinations disappeared. With only 4 photos this may be chance.
- Picking one means a scene with two activities, such as "looking at the laptop while drinking", can only be written as one of them. How to handle this in real use has to be decided separately.

## Test 1 (for reference): photo 12 alone, three lists

A first try on photo 12 alone before the main test. Because the lists overlapped and were confusing, the main test was changed to a single list. The answers were in English.

- A (low-level list: holding, mouth on, looking at, touching, pouring, sitting, standing)
- B (high-level list: holding, drinking, eating, using, looking at, touching, pouring, sitting, standing)
- C (one sentence, no list)

| Model | A | B | C |
|---|---|---|---|
| Qwen3-VL-8B | holding cup, mouth on straw, looking at window, sitting on chair, **standing**, **cup pouring** (cup as subject), odd lines about the laptop and cup | drinking from cup, holding cup, looking at window, sitting on chair, touching cup, **cup pouring** | sitting by the window drinking through a straw |
| Qwen3-VL-30B | holding cup, mouth on straw, looking at window, touching cup, sitting on chair, **cup pouring into straw**, **cup and laptop sitting on table** (objects as subject) | holding cup, drinking from cup, drinking from straw, sitting on chair, looking at window, **cup touching straw**, **laptop sitting on table** | drinking through a straw |
| Qwen3-VL-235B | holding cup, mouth on straw, looking at window, sitting on chair, **touching laptop** | holding cup, drinking from cup, looking at window, sitting on chair, **using laptop** | drinking from a cup with a straw |
| gpt-5.4-mini | holding cup, mouth on straw, touching cup, looking at cup, **standing by the window**, looking at window | drinking from cup, holding cup, touching cup, **using laptop** | drinking through a straw |
| gpt-5.5 | holding cup, mouth on straw, looking at window, sitting on chair | holding cup, drinking from straw, touching straw, **looking at laptop** | drinking from a cup with a straw |

- With all three, every model wrote "drinking" or "mouth on straw + holding cup".
- The longer the list, the more odd lines: lines with the cup as subject, "standing" while sitting, "using" or "touching" the laptop.
- Many models wrote "straw" rather than "cup" for what is at the mouth. The real World State does not track the straw as an object, so the main test told the models that "a straw belongs to its cup".

## Cost

- Test 1: 0.13 cents (OpenRouter balance $33.1496 → $33.1483)
- Test 2: 2.5 cents ($33.1251 → $33.0997)
- Test 3: 0.06 cents ($33.0922 → $33.0916)
- Test 4: 26.5 cents ($33.0657 → $32.8008, including the 9 connection errors sent again)
- Test 5: 58.5 cents ($32.8002 → $32.2155, including the 11 connection errors sent again)

## Limitations (of tests 1–3)

- Only 4 photos: 2 with drinking and 2 without. Each model was asked once.
- The two drinking photos (12, 15) are nearly the same scene.
- No confusing scenes: a cup held near the mouth, pouring water (written as "drinking" in the old video experiments), looking at the laptop with a cup in hand, walking with a cup.
- Qwen3-VL-4B, which we will actually use, could not be tested (not on OpenRouter; to be checked once AWS is ready).
- The photos are closer and brighter than the real home camera (a phone held from far away).

## Next (as planned after tests 1–3)

1. Get more photos of confusing scenes, with the answer for every photo checked in a table first.
2. Run with the same list, prompt and models. Put "sitting on the chair" in the answer only when the chair is visible.
3. Decision rule (to be confirmed): if the model size we will actually use gets more than 90% of drinking photos right as "drinking" and writes "drinking" 0 times on photos without drinking, add the "drinking" level to the relations.

## Files

- `../code/run1-three-prompts.py`, `../code/run2-one-list.py`, `../code/run3-pick-one.py`, `../code/run4-vcoco-pick-one.py`, `../code/run4-retry-connection-errors.py`, `../code/score4-vcoco.py`, `../code/run5-pick-one-unknown.py`, `../code/score5.py`: test and scoring scripts. The test-5 photo set is built by `../code/run5-build-set.py`; the V-COCO photos by `../code/vcoco-pools.py`, `../code/vcoco-sample.py`, `../code/vcoco-sample2.py`. The key is read only from the `OPENROUTER_API_KEY` environment variable. The photo folder is given on the command line.
- `../runs/answers-run1.json`, `../runs/answers-run2.json`, `../runs/answers-run3.json`, `../runs/answers-run4-vcoco.json`, `../runs/answers-run5.json`: raw model answers and scores (no photos). `../data/run5-set-labels.json`: test-5 photo sources and labels (our own video frames and photos stay on the local computer). `../data/vcoco-set-labels.json`: V-COCO photo ids, addresses and labels.
