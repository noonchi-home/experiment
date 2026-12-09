# NOONCHI Experiment Repository

Experiments the four of us ran for noonchi, including the ones that did not make it into the product.

- Final product code: [noonchi-home/noonchi](https://github.com/noonchi-home/noonchi)
- Dev blog: [noonchi-home/blog](https://github.com/noonchi-home/blog)

## Folders by person

| Folder | Person | Main work |
|---|---|---|
| [seokjun/](seokjun/) | Seokjun Park | PAM paper reproduction → learning habits (memory, nightly self-reflection, adoption test) |
| [junhyeong/](junhyeong/) | Junhyeong Kim | COACHI mode (proactive help for users with developmental disabilities) test → removed as it was judged not meaningful as the project progressed |
| [jihoon/](jihoon/) | Jihun Shin | Real LG TV control (Arduino IR on/off, power check over Wi-Fi) and a Wi-Fi power check for noonchi's IR path; photo description as free text vs ontology |
| [jeong-o/](jeong-o/) | Jeong-O Heo | (to be filled in by the owner) |

Each folder has its own README that lists that person's experiments.

## Layout of an experiment folder

Folders are named `date_experiment-name`. Example: `seokjun/2026-11-18_real-video-cup-clearing/`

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
