# Interval experiment condition table (prep task 13, 2026-12-08)

When the photo AI and the judge AI share one GPU (L40S), find how often to look at photos (photo interval) and when to call the judge AI (decision mode)
to notice the person's changes fastest and most accurately. The main run (task 18) is done after approval.

## 19 conditions

| Group | Photo interval (s) | Decision mode | Count |
|---|---|---|---|
| Baseline: photos only | 0.1 | not called | 1 |
| Baseline: judging only | no photos | right after the last, every 2 s | 2 |
| Main conditions | 0.1, 0.2, 0.5, 1.0 | right after the last, every 2 s, every 2.5 s, as soon as a new line appears | 16 |

- Decision modes
  - Right after the last: the next decision starts as soon as one ends (about every 0.8 s).
  - Every 2 s: the same as the current app.
  - As soon as a new line appears: called only when a new keyword line appears (after the current decision if one is running).
- Videos: kw-water2, kw-tv, kw-reenter, kw-s3 (5 min 5 s in total). Each condition streams the four videos in real time.
- Judge AI: the final method (several signals + copying basis lines), answer length limit 600 tokens.
- The judge AI server (vLLM) processes up to 8,192 tokens of text at once (12-09). With 2,048-token chunks, when the last chunk was very short (trial: 2,053 tokens = 2,048 + 5) it stalled for about 14 s the first time. The old speed test (12-08) and trials 1–3 used 2,048, so speed comparisons carry this difference.
- Decision texts: texts made in advance for each photo interval (speed-prompts-10-p<interval>.json, make_prompts.sh, fixed 12-09).
  - Keywords: for 0.1 s, our final keywords (prep-r7); for 0.2, 0.5 and 1 s, remade from only the photos at that interval out of the 0.1-second photo results.
  - Lines are visible from the time the robot learns of them. While running, the text at the time of the last photo the photo AI has finished is sent (empty text if none yet).
  - The baseline conditions that do not look at photos send the 0.1-second text at the current time.
- Rough number of decisions per condition
  - Right after the last: 400–480 (old speed test 386 and 477)
  - Every 2 s: 151
  - Every 2.5 s: about 122
  - As soon as a new line appears: 200–220 (counted from the decision texts)

## What is measured

**Speed (on the GPU)**
- Photo AI: processing time per photo, share of dropped photos, photo lag.
- Judge AI: time per decision, number of decisions.
- GPU: memory, utilisation.

**Accuracy (on this PC, accuracy.py)**
1. Remake the keywords from only the photos actually processed in that condition.
2. For each decision, ask the judge AI again (the same model on OpenRouter) with only the lines known at that time.
3. Count right signals, fakes and format failures.
4. Measure lateness: from the answer time to when the first decision that emitted that signal ended.

There are two test sets: our keywords and the answer keywords. The two judging-only baselines have no photos, so their accuracy is not measured.

## Repeats

- **One GPU run per condition.** Each condition has hundreds of decisions and photos, so the medians are stable. Instead, two conditions are run once more at the end to see the difference between the two runs.
  - photos 0.1 s, right after the last
  - photos 0.2 s, every 2 s
- **3 re-asks per condition.** The judge AI's answers vary a little even for the same text.
- **Conditions where the judge AI stalled are run once more at the end of the run (12-09).**
  - Stall: a decision takes more than 5 s longer than its answer length suggests (0.5 s + 12 ms per answer token) (stalls.py). In the trial, 1 of 297 decisions (14.8 s for an 11-token answer).
  - The rerun (redo-<condition>) is used for choosing, and the first one is kept in the table too. If it stalls again it is used as is and noted in the table. At most 8.
  - The judge AI log (throughput and running request count every 10 s) is kept in S3 to see the cause.

## Choosing the best interval (12-09, set before running — pick_best.py)

Narrow down the 16 main conditions in order.
1. Drop conditions with GPU decision failures.
2. Signals caught with our keywords (median of the 3 re-asks): keep conditions whose difference from the best condition is within the wobble, as the same level.
3. Fake signals: keep conditions whose difference from the fewest is within the wobble.
4. Headroom: the condition with the smallest sum of photo AI and judge AI busy time (share of video time spent working). Room is left for the robot to do other work.
5. If several remain, the condition with the shorter median lateness.

- Wobble = the larger of the differences in hits and fakes between two runs of the same condition in the two repeat-check pairs.
- GPU utilisation is recorded for reference only. CPU work between photos makes it look idler than it is (trial "photos only 0.1 s": GPU utilisation 24%, photo AI busy time 78%).
- The report includes the whole picture with the chosen condition: comparing photos only, judging only and both to see how much they slow each other, and per photo interval the dropped photos, decision time, hits and lateness.

## Limits (stated in the report)

- The line on/off rules count "0.5 s" as "5 photos". When the GPU is busy and skips photos, 5 photos become 0.5–0.7 s, so only in conditions that drop many photos do lines switch on 0.1–0.2 s later.
- The decision texts are made in advance, so in conditions that drop photos (in the trial only 0.1 s + right after the last, 24.5%), when the judge AI is called and the text it is sent follow lines made from photos that were not dropped. Accuracy is measured with lines remade from only the photos actually processed, so the effect is only on when it is called.
- Accuracy is measured not with the GPU's answers but by asking the same model on OpenRouter again. In two trials, the signals the two picked differed in 22 of 138 (16%) and 31 of 134 (23%).

## Time and cost (rough)

| Task | Time | Cost |
|---|---|---|
| Short GPU trial (task 15) | about 15 min | about $1 |
| GPU main run: starting the server and loading models about 20 min + 21 × about 6.5 min (19 conditions + 2 repeat checks) | about 2 h 40 min | about $7.4 |
| Re-asks: 16 conditions × 2 test sets × 3 runs ≈ 22,400 calls (6 lines in parallel, overlapping the GPU run) | about 1 h 15 min | about $6.3 |
| Rerunning stalled conditions: about 7 min of GPU each + re-asks | about 7 min each | about $0.7 each (at most 8, $5.6) |
| Total | about 3 hours (excluding reruns) | about $15 (excluding reruns) |

**Basis for the costs**
- GPU: g6e.2xlarge in Seoul, $2.75652 per hour (AWS price list, checked 12-08).
- One re-ask $0.00028: from spending $0.128 on 453 decisions on 12-08.
- About 6.5 min per condition is from the old speed test log (6.4–6.6 min).

**Guarding money and the server**
- OpenRouter balance $27.69 (evening of 12-08).
- Stop and report if it looks like exceeding $25.
- The GPU is set to shut itself down when the last condition ends. The shutdown is confirmed in AWS.
