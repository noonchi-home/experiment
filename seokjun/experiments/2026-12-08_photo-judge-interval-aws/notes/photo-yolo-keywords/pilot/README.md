# New model pilot code

Plan: `../pilot-plan.md`, answers: `answers.json` (= `../pilot-answers-draft.md`, not yet checked).
Videos are in `runtime/pilot-videos/`, results in `runtime/pilot-out/` (neither shared).

| File | What it does | Where |
|---|---|---|
| `run_models.py` | runs YOLO26-l-seg + TrackTrack, RTMW and Gaze-LLE on a photo every 0.1 s; writes `raw/<video>.jsonl`, time and memory to `run.json`, and `overlay/<video>.mp4` drawn with each model's own drawing function (the only addition is one eye → gaze arrow) | GPU server |
| `score.py` | compares with the answers and writes `결과표.md` (results table) | this PC |
| `fake_raw.py` | makes fake results without the models, to check only the scoring code | this PC |

## Order

1. Server: upload the videos and this folder, `pip install -r requirements.txt`, then `python run_models.py --videos <video folder> --out <result folder> [--only <video name>]`.
2. Server: download `raw/`, `overlay/` and `run.json`, then stop the server.
3. This PC: `python score.py`.
