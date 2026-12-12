# Experiment correction harness (2026-12-03 on)

A frame for re-evaluating past experiments one by one against fixed criteria and tidying the repository. Work in order, and update the status column of this document when an item is done.

## Rules

1. **Original records and numbers are never deleted.** A new "Re-evaluation (2026-12-03)" section is added to the experiment README. If an original number was wrong, it is not deleted; the re-evaluation is added next to it.
2. **"Rescore" and "rerun" are recorded separately.**
   - Rescore: measure the remaining records against new criteria. No AI calls.
   - Rerun: call the AI again. Saved in a new run folder.
3. **Scoring criteria are written down and reviewed before scoring.** They are not changed after seeing the results. If they must change, the reason and the numbers before and after are both written down.
4. **AI steps with a temperature are run at least 3 times under the same conditions, and the range (lowest to highest) is reported.** A number from a single run is labelled "1 run".
5. **Every rerun leaves a `run.json`** (template below).
6. **Gates** — stop and ask for approval at these points.
   - Criteria: show the scoring criteria and have them reviewed.
   - Money: before running, show the unit price (checked on the model page) and the balance, and get a go-ahead.
   - Upload: before uploading to GitHub, show the list of changed files and get a go-ahead.

## `run.json` template (for every rerun)

```json
{
  "experiment": "2026-11-04_four-day-routine-videos",
  "run": "rerun-2026-12-03-1",
  "started": "2026-12-03T15:00:00+09:00",
  "code": { "repo": "noonchi-home/experiment", "commit": "abc1234", "dirty": false },
  "model": { "provider": "…", "name": "…", "temperature": 0.3, "thinking": true },
  "inputs": ["data/day1.jsonl"],
  "lists_sha256": "…",
  "prompts_sha256": "…",
  "cost_usd": 0.12,
  "balance_before_usd": 88.48,
  "balance_after_usd": 88.36
}
```

No keys (API keys). No computer paths.

## To do

| No. | Task | Kind | Gate | Status |
|---|---|---|---|---|
| A1 | FSM scoring criteria (`experiments/2026-12-01_user-fsm-replay/notes/scoring.md`) | criteria | criteria review | done (approved 12-03) |
| A2 | FSM scoring script | code | — | done (`score.mjs`) |
| A3 | Rescore the 11 FSM records, rewrite the README conclusions | rescore | — | done (`scores.md`, two READMEs) |
| B1 | Align the adoption test's chance threshold (0.1% / 1%) with the real code values | docs | — | done (both right: main 0.1%, the beer branch 1%; which branch is now stated) |
| B2 | Bring the description "the chunking step is in the product" up to date | docs | — | done (still in main; removed only on the beer branch, now stated) |
| B3 | Add "1 run, varied 0.04–0.15" to 11-04's "memory 0.41 / none 0.04" | docs | — | done (seokjun README, 11-04 README) |
| B4 | Describe the 11-06 intent comparison as "a pilot, weak evidence (15 scenes, 10 vs 6, p = 0.27)" | docs | — | done (seokjun README, 11-06 README) |
| B5 | Describe 11-14 and 11-15 correctly as "checks of the calculation code" | docs | — | done (both READMEs already said so; added only to the index table) |
| B6 | Write "not recorded" for experiments whose run commit was not kept | docs | — | done (only the beer experiment kept its commit. "Not recorded" for the other 12 is written once in the re-evaluation section of the index README. From 12-03 on, run.json) |
| C1 | Tidy version folders (`data_고치기전` = "data before fixes", etc.) into `runs/<date>-<what changed>/` | cleanup | — | done (11-15 version folders renamed in English, such as data-v1-before-fixes; README updated) |
| C2 | Korean file and folder names into English | cleanup | — | partly (11-04, 11-15 and 11-18 folder names in English, 11-18 code and answer keys aligned. The 11-10 answer-sheet tool and notes/ were Korean originals and the code builds Korean paths, so they were left) |
| C3 | Decide what to do with the run database files (12 `noonchi.db`) | cleanup | decision | left as they are (they are the full record of each run and cannot be recovered if deleted; the beer README says what they contain) |
| C4 | Add the keyword video experiment and the user FSM experiment to the index of `seokjun/README.md` | docs | — | done |
| D1 | Rerun 11-04 with and without memory, 3 times each under the same conditions | rerun | money | not possible (the night reflection sends 200 photos at once, which exceeds the external API limits. The original run also rented a RunPod H100. A rerun under the same conditions needs a rented GPU) |
| D2 | Rerun the beer experiment 3 times with the fixed code under the same conditions | rerun | money | done (1 of 3 succeeded: both rules for Saturday 18–21h. The same 1/3 as before the fixes, but 0 connection failures, 69 min per night. Cost $0.555) |
| E1 | Upload to the experiment repository | upload | upload | done (experiment 831557a, 12-03) |
| E2 | Fix and upload the wrong sentences in team documents (ticket S01-PSJ-08, daily log of 12-01) | upload | upload | done (docs 1fa8d39, 12-03) |
| E3 | 0.41/0.04 in the team code repository's README (after the D1 result, as a PR) | upload | upload | not done (PR #9 was opened and then closed by decision. The team README already says "each run once") |
| F1 | LaTeX reports of at most 3 pages, only for the solid experiments | docs | decision | done (photo experiment report-short.pdf, 2 pages; user FSM report.pdf, 2 pages. Tectonic 0.17.0 installed) |

## Findings so far (added while running the harness)

- 2026-12-03: beer rerun ×3 — 1 succeeded; 1 got 0/3 because its candidate was "walks to the fridge" (the person is already going to get the beer); 1 was rejected by the meaning check because "getting ready to rest" is not an observed fact. The same success rate as the 3 real time-marking runs before the fixes (realmark-1 to 3). The remaining weak point is the candidates written by the reflection step.

- 2026-12-03: the 2 "clear cup" actions in e-1 and e-3 of the FSM water-video-as-two-days runs were wrong help. They came from a bug that took the "Timeout → clear cup" arrow while aligning the state, fixed at 12-01 22:21 (local commit 036d0bac). The person was holding the cup at the time (e-1 at 31 s; the cup went into the sink at 35 s). In e-3 the person was sitting (27 s).
- 2026-12-03: "made-up help disappeared" in team ticket S01-PSJ-08 and the 12-01 daily log is only half right. The robot actually gave made-up help once (1-a), but made-up help arrows remained inside the FSM in 4 of the 6 runs 1-b to e. → fixed in E2.
- 2026-12-03: the evaluation said "the chance threshold 0.1%/1% differs between documents" and "the chunking step description is wrong", but neither was wrong: they only did not say which branch they meant. main has 0.1% and the chunking step. The beer branch (`feat/context-rules`, not merged into main) has 1% and no chunking step.
- 2026-12-03: there was no LaTeX compiler, so Tectonic 0.17.0 was installed in `~/.local/bin` (first-run cache 48 MB).
- 2026-12-03: 11-04's `결과.md` (results) pointed to a folder `그림/` (figures) that did not exist. It was fixed to the real folder `figures/` and the file renamed `results.ko.md` (later translated into `notes/results.md`).
