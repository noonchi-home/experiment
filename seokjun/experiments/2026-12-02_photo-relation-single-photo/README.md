# Can a vision model tell what a person is doing from a single photo? (2026-12-02)

**Short report: [report-short.pdf](report-short.pdf)** (2 pages) · Full report: [report.pdf](report.pdf) (LaTeX sources: `report-short.tex`, `report.tex`)

## Why I ran this experiment

Our robot's photo AI writes a scene graph for every photo. We had to decide how high-level its relation words may be: should it only write what it literally sees (`holding`, `mouth_on`, `looking_at`) and leave "is the person drinking?" to a later step, or may it write `drinking_from` directly? That is only safe if one photo is enough to tell drinking from merely holding a drink.

## What I did

We ran five tests on five vision–language models, from Qwen3-VL-8B to GPT-5.5, from 4 of our own photos up to 115 photos with deliberately confusing "only holding" pairs:

- 1,785 model calls in total.
- Total cost was about 88 US cents.

Each test's setup and scoring rule are in the report and in the plans in [`notes/`](notes/).

## Results

- **One photo is mostly enough.** On the hardest test (115 photos, 13 classes), every model named the right activity in 76–82% of the photos.
- **Model size barely matters.** Qwen3-VL-8B and GPT-5.5 both scored 79%.
- **False "drinking" is rare.** Models wrote "drinking" when the person was not drinking 0–4 times each.
- **Pouring is never drinking.** All 10 pouring frames from our own home videos were answered "pouring" by all five models in both versions (100/100).
- **Offering "unknown" did not help.** It was chosen 3 times in 1,150 calls.
- **The weak spots** are "holding a book" vs reading and "only looking at a laptop" vs using it.
- **Many errors were label problems.** About a third of all errors came from 8 photos whose public label was wrong or that showed two activities at once, such as talking on the phone while holding a bottle.

### What we decided

We added `drinking_from`, `looking_at` (for any object, the TV included) and `pouring_into` to the robot's relation vocabulary ([noonchi PR #6](https://github.com/noonchi-home/noonchi/pull/6)).

One question is still open. Tests 3–5 asked for one label per photo, while the robot's real prompt asks for all relations at once. The next step is to run that real scene-graph prompt on the same 115 photos.

## How to rerun

Each test is one script in [`code/`](code/), for example `python -I code/run5-pick-one-unknown.py <photo folder> <answers.json>`, and its score with `python -I code/score5.py runs/answers-run5.json <result.md>`. The scripts read the API key only from the `OPENROUTER_API_KEY` environment variable. The photo lists and labels are in [`data/`](data/); the photos themselves are not included (see Files).

## Files

| File | Contents |
|---|---|
| `report.pdf`, `report.tex` | The report, with many per-photo examples |
| `runs/confusion-run5-*.tex`, `runs/examples-run5.tex` | Tables generated for the report |
| `code/run*.py`, `code/score*.py`, `code/vcoco-*.py` | Scripts that run and score each test |
| `runs/answers-run*.json` | Raw model answers |
| `data/vcoco-set-labels.json`, `data/run5-set-labels.json` | Photo lists, sources and labels |
| `notes/results-detail.md` | Every test with all its tables (tests 1–5, cost, limitations) |
| `notes/plan-vcoco.md`, `notes/plan-run5.md` | The plans reviewed before tests 4 and 5 |

The scripts read the API key only from the `OPENROUTER_API_KEY` environment variable.

No photos are included:

- COCO and Stanford 40 images are referenced by their public id or file name.
- Our own photos and video frames show a team member's face, so they stay off the repository.

Data sources:

- V-COCO (<https://github.com/s-gupta/v-coco>) on COCO 2014 (<https://cocodataset.org>)
- Stanford 40 Actions (<http://vision.stanford.edu/Datasets/40actions.html>)
