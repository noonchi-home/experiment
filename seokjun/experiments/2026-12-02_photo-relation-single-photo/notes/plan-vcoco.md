# Test plan: "pick one" on 70 public photos (V-COCO) (before review, 2026-12-02)

The dataset and a confusing list were to be chosen by me. The plan is reviewed before the run (`docs/keyword-pipeline.md`, Section 8, in the app repository).

## Photos

- Taken from the test split (7,768 people) of **V-COCO** (COCO 2014 photos where each person's actions, 26 kinds, are marked by hand; github.com/s-gupta/v-coco).
- The kind of object held and the person's position come from the COCO 2014 object annotations (`instances_val2014.json`).
- 10 people per group, drawn at random with a fixed seed (20261202), under two conditions:
  - the person's box covers more than 5% of the photo (very small people left out)
  - "just sitting" only for people sitting on a chair, sofa or bench
- Each photo is cropped around that person (40% margin left and right, 25% above and below) before sending. The photos are downloaded from the public COCO addresses; this folder keeps only the addresses and labels (`../data/vcoco-set-labels.json`).

## Groups and label rules (from the V-COCO marks)

| Answer | V-COCO marks |
|---|---|
| drinking | drink = 1 |
| holding_cup (only holding something to drink) | hold = 1 and the object is a cup, bottle or wine glass; drink = eat = 0 |
| eating | eat = 1, drink = 0 |
| using_laptop (laptop or computer) | work_on_computer = 1, the three above = 0 |
| talking_on_phone | talk_on_phone = 1, the four above = 0 |
| reading | read = 1, the five above = 0 |
| just_sitting | sit = 1, the six above and hold = 0 |

Where it is made confusing:
- drinking / only holding / eating / phone call: scenes with a hand near the face
- using a laptop / reading / just sitting: scenes of sitting and looking ahead

## The question to the model (sent in English)

> Pick the one item from this list that best describes what the person in the middle of this photo is doing now: drinking, holding_cup, eating, using_laptop, talking_on_phone, reading, just_sitting, other. Answer with JSON only: {"activity": "<one>"}

No answer hints, temperature 0, thinking off. The same five models as the earlier tests (Qwen3-VL-8B, 30B-A3B, 235B-A22B, gpt-5.4-mini, gpt-5.5). Each photo once.

## Photos filtered in advance (decided before the run)

Even hand-made V-COCO labels can be wrong or unclear. After looking at a contact sheet of thumbnails, the 13 photos below were marked "unclear". Results are given for **all 70 photos** and for **the 57 without the unclear ones**. This list is not changed after seeing the results.

| No. | Answer | Why unclear |
|---|---|---|
| 10 | using_laptop | only the laptop is visible, the person hardly at all |
| 05 | using_laptop | next to a laptop, but unclear whether using it |
| 33 | reading | only a hand holding paper is visible |
| 57 | holding_cup | the object looks like a disc, not a cup |
| 53 | holding_cup | a cake stands out more than the cup |
| 54, 58 | holding_cup | several people, unclear who |
| 64, 66 | drinking | several people, or unclear whether drinking |
| 28 | just_sitting | several people, unclear who |
| 13, 14 | eating | no eating visible |
| 41 | talking_on_phone | no phone visible |

## Scoring

- Per model: correct per group / 10, and correct overall.
- **Wrong "drinking":** picks of drinking when the answer is not drinking (the error that matters most to us), especially on holding_cup, eating and talking_on_phone.
- Confusion table: answer group × picked group.

## Cost

70 photos × 5 models = 350 calls. Judging by the earlier test (4 photos × 5 = 20 calls, 0.06–2.5 cents), under one dollar. The OpenRouter balance is read before and after the run (now $33.09).

## Limitations

- Most photos are outdoors or at events, unlike our home camera (a hand-held phone, indoors).
- Some V-COCO labels may be wrong (filtered above, but from thumbnails).
- Qwen3-VL-4B, which we will actually use, is not available.

## Files

- `../code/vcoco-pools.py`: splits people into groups from the V-COCO marks.
- `../code/vcoco-sample.py`: draws 10 people per group, downloads and crops the photos.
- `../data/vcoco-set-labels.json`: the 70 people drawn (number, answer, object held, COCO photo id and address). No photos.

## Changes before the run (2026-12-02, just before approval)

- 4 photos that made no sense were removed (28 just sitting, 33 reading, 48 phone call, 70 drinking).
- 50 more photos were added (71–120, seed 20261203, `../code/vcoco-sample2.py`) under narrower conditions: the person's box covers more than 10% of the photo, at most 3 people in the photo. 8 drinking, 7 for each other group.
- **Test photos, 116:** drinking 17, only holding 17, eating 17, laptop 17, phone call 16, reading 16, just sitting 16.
- **21 photos filtered as unclear** (decided before the run, not changed after seeing the results): the 11 of the 13 above that remain (05, 10, 13, 14, 41, 53, 54, 57, 58, 64, 66), and 10 of the 50 new ones (71, 74, 78 labelled drinking but seemingly only holding / 82, 88, 92, 96 only hands and objects, no face / 83 labelled only holding but something is at the mouth / 111 labelled reading but a snowboard / 118 labelled just sitting but seemingly using a computer).
- Results are given for **all 116 photos** and for **the 95 without the 21 filtered ones**.
