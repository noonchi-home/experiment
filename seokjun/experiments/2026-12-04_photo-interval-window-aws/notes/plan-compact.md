# Whitespace-free photo answers test (2026-12-04, fixed before the run)

## Question
If the photo model is stopped from writing spaces and indentation in its JSON answer (server setting `disable_any_whitespace`), the answer should shrink from about 280 tokens to about 160 (counted with the server tokenizer on 40 real answers). Does the time per photo then drop, and does the judgment time drop when the photo model and the judge share one GPU?

## Kept the same / made different
- Same: model (Qwen3.5-35B-A3B-FP8 for both photo and judge), one GPU, prompts and code (8d7f73e6), the 5 videos at original speed, no photo-model re-ask, 10 s photo timeout, the judge on the "5 photos" exam.
- Different: only `--structured-outputs-config '{"disable_any_whitespace": true}'` added when the server is restarted. Off (now) vs on.
- The judge is called **one question every 2 s**, as on the real robot (the earlier "combined check" answered back to back). While the photo model runs, the exam is repeated from the start. If it falls behind, the backlog (lagMs) is recorded.
- 3 intervals (2 s, 1.5 s, 1 s) × off/on = 6 runs, once each. For "on", after restarting the server, 1 warm-up run (discarded).

## What is counted
1. Photo model: time per photo (median, 95%, max), answer tokens, share dropped for timeout, share dropped for malformed answers, number of requests already in progress when sending.
2. Judge: time per judgment (median, 95%, max), share over 2 s, backlog (lagMs median, max).
3. Accuracy check: only whether the share of malformed answers did not rise with "on". Keyword accuracy is not scored this time (the change should keep the content the same, so it is checked through malformed answers).

## Rules
- The criteria are not changed after seeing the results. If they are changed, the reason and the numbers before and after are written down.
- Each run once, so small differences may be chance. Median times are over hundreds of requests.
- The judge exam is prepared in advance, so the judge input stays the same even if the text made by the photo stage changes. Judge accuracy is not looked at this time.
- Cost: $2.7565 per hour (AWS price list, Seoul on-demand g6e.2xlarge, checked 2026-12-04) × server hours.
