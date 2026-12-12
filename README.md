# NOONCHI Experiment Repository

Experiments the four of us ran for noonchi, including the ones that did not make it into the product.

- Final product code: [noonchi-home/noonchi](https://github.com/noonchi-home/noonchi)
- Dev blog: [noonchi-home/blog](https://github.com/noonchi-home/blog)

## Folders by person

| Folder | Person | Main work |
|---|---|---|
| [seokjun/](seokjun/) | Seokjun Park | Reproduced the PAM paper, then tested habit learning: memory, nightly self-reflection, and an adoption test that filters trigger candidates. Later work replays real videos and compares judge and photo model sizes on AWS |
| [junhyeong/](junhyeong/) | Junhyeong Kim | A POMDP judge model on top of the habit-memory structure (one coffee video) and COACHI mode for users with developmental disabilities (9 AI-generated videos). Both were dropped because they did not fit the final project |
| [jihoon/](jihoon/) | Jihun Shin | Real LG TV control (Arduino IR for on/off, Wi-Fi to check power), task-planning generalization with EAI, and photo descriptions as free text vs ontology |
| [jeong-o/](jeong-o/) | Jeong-O Heo | Getting a vision model's answers as a keyword scene graph (A/B on gpt-5.5), and preparing the cup-clearing plan before the user leaves |

Each folder has its own README that lists that person's experiments.

## Layout of an experiment folder

Folders are named `date_experiment-name`. Example: `seokjun/experiments/2026-11-18_real-video-cup-clearing/`

```
date_experiment-name/
  README.md   ← why · what was done · results · findings · limitations and next steps
  code/       ← the code used to run this experiment
  data/       ← input data
  runs/       ← outputs from actual runs
```

The layout varies a little from experiment to experiment. What is where is listed in the "Files" section of each experiment README.

## What is not uploaded

- API keys and passwords
- Original videos and photos that show faces
- Files containing paths from someone's own computer
