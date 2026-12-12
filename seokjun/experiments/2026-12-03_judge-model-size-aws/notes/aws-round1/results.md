# Judge model size comparison: results (AWS round 1, 2026-12-03 to 04)

## Conclusion in one line

**Provisional recommendation for the judge: 35B-A3B (FP8).** It judges **4.7× faster** than 27B (1.31 s vs 6.22 s per judgment) and is **as accurate or slightly more** (74.4% vs 73.3%).
But all four models are only **3–6 percentage points above** "always answer unknown" (68.3%). Problems before the judge (late keywords, answer format) drive the result more than model size, hence "provisional".

![Speed and accuracy](../../figures/fig1-speed-accuracy.png)

---

## 1. What I wanted to know

Whether the **judge**, which decides the person's state (e.g. "drinking ongoing", "drinking done"), **can be switched from 27B to a smaller model**.
- Four candidates, all Qwen3.5: 27B, 35B-A3B, 9B, 4B.
- Two measures: (1) how often it judges correctly, (2) how many seconds one judgment takes.

## 2. How I ran it

### 2.1 Pipeline

```
video (one photo every 2 s)
  → YOLO (object detection, CPU)
  → photo model Qwen3.5-9B (numbered keyword answer: {person}{relation no.}{object})
  → judgment text (the recent keyword lines)
  → judge (27B / 35B-A3B / 9B / 4B)
  → state and signal
```

1. **Keywords first:** judgment text was made from 5 videos with YOLO and the 9B photo model. Run 3 times; the first run was fixed as the exam.
2. **Judge test:** with the photo model unloaded, the four judges were tested one by one on the same exam, 3 times each.

### 2.2 Setup

| Item | Value |
|---|---|
| Server | AWS g6e.2xlarge (one L40S GPU, 46 GB; 8 CPUs), Seoul |
| Model server | vLLM 0.17.0, one instance per model |
| Weights | 27B and 35B-A3B in FP8 (numbers cut to 8 bits); 9B and 4B uncompressed |
| Loaded together | 9B and 4B shared the GPU, but only one was asked at a time. 27B and 35B-A3B were loaded alone |
| Judge settings | thinking off, temperature 0 (the same answer every time), 600 s timeout |
| Warm-up | the first 5 questions of each model were answered and discarded |
| Videos | 5 (drinking water, drinking water 2, sink, TV, coming back in), slowed 1.5×, a photo every 2 s |
| Exam method | the judge gets **its own previous judgment** rather than the answer (as on the real robot) |
| Timing | from calling the judge to receiving its answer (same server, so no network time) |

### 2.3 Scoring (decided 12-04)

- **TV questions were left out**, because no TV-on signal was put into the judgment text. **180** of the 199 questions were scored.
- **A late answer still counts if it is correct.** The time taken is measured separately as judgment time.
- **Episode:** a span where the correct state continues ("drinking ongoing" 5 + "drinking done" 5 = 10). An episode is "caught" if the judge names that state at least once between the episode's start and the start of the next.
- **False alarm:** an answer other than "unknown" that is wrong, e.g. "drinking ongoing" when nobody is drinking.
- **Answer failure:** an empty or broken model answer. The code treats it as "unknown", so it was scored as "unknown", and the count is given separately.

## 3. Results

### 3.1 Judges (Table 1)

| Judge | Weights | Episodes caught (of 10) | Correct (of 180) | Share correct | False alarms | Answer failures | Judge time median | 95% | Max |
|---|---|---|---|---|---|---|---|---|---|
| 27B | FP8 | 4 | 132 | 73.3% | **24** | **0** | 6.22 s | 8.07 s | 10.5 s |
| **35B-A3B** | FP8 | 6 | **134** | **74.4%** | 32 | 1 | **1.31 s** | **1.74 s** | 22.1 s |
| 9B | uncompressed | **7** | 129 | 71.7% | 34 | 3 | 2.44 s | 3.50 s | 26.9 s |
| 4B | uncompressed | 6 | 128 | 71.1% | 43 | 1 | 1.42 s | 1.89 s | 27.0 s |
| (baseline) always "unknown" | — | 0 | 123 | 68.3% | 0 | 0 | — | — | — |

- With temperature 0, **each model got the same score in all 3 runs.** The median judgment time also differed by less than 0.01 s between runs.
- "95%" means "95 of 100 judgments finished within this time".

![Judgment time distribution](../../figures/fig2-judge-time.png)

### 3.2 Per episode (Table 2)

| No. | Video | Episode | Start (s in the original video) | 27B | 35B-A3B | 9B | 4B |
|---|---|---|---|---|---|---|---|
| 1 | drinking water | drinking ongoing | 14.2 | X | O | O | O |
| 2 | drinking water | drinking done | 19.9 | X | X | X | X |
| 3 | coming back in | drinking ongoing | 22.5 | X | O | O | X |
| 4 | coming back in | drinking done | 28.1 | O | O | O | O |
| 5 | coming back in | drinking ongoing | 68.5 | X | X | O | O |
| 6 | coming back in | drinking done | 76.8 | O | O | O | O |
| 7 | drinking water 2 | drinking ongoing | 23.9 | X | X | X | X |
| 8 | drinking water 2 | drinking done | 30.8 | O | O | O | O |
| 9 | sink | drinking ongoing | 31.9 | X | X | X | X |
| 10 | sink | drinking done | 37.5 | O | O | O | O |

![Per episode](../../figures/fig4-episodes.png)

### 3.3 Photo model and YOLO time (Table 3, 3 runs per video combined)

| Video | YOLO median | YOLO 95% | Photo model median | Photo model 95% | Photo model max | Photos used | Photos dropped |
|---|---|---|---|---|---|---|---|
| drinking water | 0.33 s | 0.47 s | 7.08 s | 14.2 s | 15.4 s | 116 | 3 |
| drinking water 2 | 0.33 s | 0.48 s | 7.10 s | 13.3 s | 16.9 s | 152 | 4 |
| sink | 0.33 s | 0.48 s | 7.18 s | 14.1 s | 16.7 s | 160 | 7 |
| TV | 0.33 s | 0.48 s | 6.67 s | 15.9 s | 16.9 s | 146 | 6 |
| coming back in | 0.33 s | 0.50 s | 7.78 s | 14.3 s | 17.2 s | 232 | 2 |
| **All** | **0.33 s** | **0.48 s** | **7.18 s** | **14.1 s** | **17.2 s** | **806** | **22** |

- The 22 dropped photos (2.7%) are those whose answer was malformed twice in a row. 0 photos were dropped for being late.

![Photo model and YOLO time](../../figures/fig3-photo-stage-time.png)

## 4. Interpretation

1. **35B-A3B looks able to replace 27B.**
   - 2 more questions correct (134 vs 132) and 2 more episodes caught (6 vs 4).
   - Its 95% judgment time of 1.74 s fits within the 2 s photo interval. 27B's 95% is 8.07 s, so it makes one judgment while 4 photos pile up.
   - It is fast because only 3B parameters compute per step, but its model file is the largest of the four (37.5 GB) and takes the most GPU memory.
2. **The smaller the model, the more often it says "drinking ongoing".** So it catches more episodes but also raises more false alarms (27B 24 → 4B 43).
3. **27B never caught "drinking ongoing" (0/5).** When the drinking scene entered the judgment text late, 27B moved on to "drinking done" or "unknown".
4. **Three episodes were missed by all four models** (2, 7, 9). This looks like a problem of the judgment text rather than the models: the photo model takes more than 7 s per photo, and the "2 of the last 3 photos must agree" rule delays the keywords further. This is a guess, not checked.
5. **Small models sometimes fail to finish an answer.** 9B on 3 questions and 4B on 1 repeated the same answer or gave an empty one, taking 22–27 s. 27B: 0.

## 5. How far this result can be trusted

- **The differences are small.** The largest gap in correct questions between models is 6 (of 180), and there are only 10 episodes. All that can be said is **"similar accuracy, 4.7× faster"**, not "35B-A3B is more accurate than 27B".
- **Answers were taken once at temperature 0.** The real server uses 0.3; several runs at 0.3 may make the scores vary.
- **One person, 5 videos, slowed 1.5×.**
- **TV was left out of scoring.** It needs a rerun with the TV-on signal.
- **The judge's answer format is the team's original** (free-text "observation" and "reason" + a state name). Decision 20 ("the judge also answers with numbers") is not in yet.
- **Judgment times are with the GPU to itself.** On the real robot the judge shares the GPU with the photo model and may be slower.
- Many signals the judge picked were discarded as "evidence does not match the judgment text" (102 of 199 questions for 9B). The cause was not checked.

## 6. Next experiments (recommended order)

1. **Retest the judge with numbered answers** (decision 20). Keep the keywords and redo only the judge test.
2. **Split the cause of the late "drinking ongoing":** the photo model's time, or the "2 of 3 photos" rule.
3. **Add the TV-on signal and rescore the TV questions.**
4. **Run several times at temperature 0.3 to see how much the scores vary.**
5. **Measure speed with 35B-A3B and the photo model on one GPU**, the real robot condition. But 35B-A3B FP8 (37.5 GB) and 9B (19.3 GB) do not fit together on a 46 GB GPU, so the photo model must be compressed or smaller.

---

### Files

- Tables: `table1-judges.md`, `table2-episodes.md`, `table3-photo-stage-time.md`; the CSV `표3-사진AI-YOLO-시간.csv` (table 3, photo model and YOLO time) as the script wrote it. The final English tables are in `../../runs/tables/`.
- Figures: `../../figures/` (`.png`)
- Raw records: `../../runs/` (judge answers `judge/*.jsonl`, photo model and YOLO records `kw/r*/*/raw.jsonl`, GPU usage logs `*-gpu.csv`)
- Code that builds the tables and figures: `../../code/scripts/aws_tables.py`
