# Interval experiment runbook (prep task 14, 2026-12-08)

Conditions, repeats, time and money follow `../../notes/interval-conditions.md`. The trial (dry, task 15) runs automatically; the main run (full, task 18) after approval.
All commands run in Git Bash from this folder (`interval-run/`). `A="aws --profile team --region ap-northeast-2"`.

## Order

| Step | Task | Command | Check |
|---|---|---|---|
| 0 | make the decision texts (this PC) | `JUDGE_APP=<app copy> bash make_prompts.sh` | the 4 files speed-prompts-10-p0.1, p0.2, p0.5, p1.0.json |
| 1 | upload | `bash stage.sh` | 16 uploads (4 code, 4 server texts, 4 decision texts, 4 videos) + md5 list |
| 2 | start the server | `$A ec2 start-instances --instance-ids i-04d9b669b52a354f3` → `$A ec2 wait instance-running …` | SSM connection (PingStatus Online in `$A ssm describe-instance-information`) |
| 3 | prepare | `python -I ssm.py server/setup.sh 1200 <safety shutdown minutes>` (trial 40, main run 300 — including time to rerun stalled conditions) | last line `SETUP-OK`, key checks 401, 200, 0 |
| 4 | launch | `python -I ssm.py server/start.sh 120 dry` (main run: `full`) | the first condition's "start" line |
| 5 | watch | `python -I ssm.py server/status.sh 60 dry` every few minutes | rc 0, 0 judge failures, GPU and disk, "stalled → once more" lines |
| 6 | confirm shutdown | `$A ec2 describe-instances --instance-ids i-04d9b669b52a354f3 --query "Reservations[0].Instances[0].State.Name"` twice | `stopped` |
| 7 | download | `$A s3 cp s3://judge-size-tmp-20261203212755/pilot/interval/out-dry ../../../../runtime/pilot-out/interval-dry --recursive`, judge AI log `…/pilot/interval/vllm-dry.log` | number of condition folders (including redo-) |
| 8 | compare GPU answers | `../../../../runtime/pilot-venv/Scripts/python.exe ../pilot/compare_vllm.py <condition folder> ../../../../runtime/pilot-out/judge/speed-prompts-10-p<that condition's photo interval>.json` (p0.1 for conditions without photos) | share of identical chosen signals |
| 9 | accuracy | `JUDGE_APP=<app copy> bash acc_run.sh <condition folders>` | 0 missing answers, judge.json |
| 10 | table | `python ../pilot/speed_report.py <result folder> <table.md>` | one line per condition |
| 11 | choose | `python ../pilot/pick_best.py <result folder> <choice.json>` (main run only; needs 2 repeat-check pairs) | conditions left at each step, the chosen condition |

## When to stop

- If a condition's rc is not 0 or a judge failure appears: look at that condition's log with `status.sh`; if it cannot be fixed, stop the server (`$A ec2 stop-instances …`).
- Money: stop if a single run looks like it will exceed $25. GPU $2.75652 per hour.
- The server shuts itself down at the end of run.sh, and setup.sh also sets a safety shutdown. Always confirm the shutdown with step 6.

## Keys

- The vLLM key is made inside the server and used only from files: `docker --env-file` (VLLM_API_KEY), and `-H @file` for curl. The key never appears in command arguments or on screen.
- setup.sh checks "401 without the key, 200 with it, 0 occurrences of the key in the vLLM log" and stops otherwise. run.sh deletes the key file at the end.
- The OpenRouter key is used only from this PC's environment variable (OPENROUTER_API_KEY).
