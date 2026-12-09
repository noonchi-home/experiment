"""GPU 서버에서 돌린다(12-08 속도·간격 시험): 영상을 실제 시간대로 흘리며 사진 AI(YOLOE+추적, RTMW, Gaze-LLE)와
판정 AI(같은 GPU의 vLLM Qwen3.5-35B-A3B FP8)를 함께 돌려, 간격마다 얼마나 걸리고 따라가는지 잰다.

    python live_speed.py --videos vids --prompts speed-prompts.json --photo-every 0.1 --judge fixed2 --out out/p0.1-fixed2

- 사진: every초마다 그 시각의 사진(0.1초 간격으로 미리 풀어 둔 것)을 넣는다. 앞 사진이 안 끝났으면 끝난 뒤 가장 최근 사진 하나만
  바로 넣고 그 사이 사진은 버린다(실시간 카메라처럼). --photo-every 0이면 사진 AI를 안 돌림.
- 판정 AI: 판단 글은 우리 키워드로 0.1초마다 미리 만든 것(judge_dump.ts) 중 로봇이 아는 시각의 것. «(new)»는 직전 판단에 보낸 줄과 비교해 붙인다.
  아는 시각(12-09) = 사진 AI가 처리를 끝낸 마지막 사진의 영상 시각(사진을 안 돌리면 지금 시각). 판단 글은 사진 간격마다
  그 간격의 사진으로 만든 키워드, 줄은 알게 된 시각(known)부터 보인다(judge_text.py --known, interval_keywords.py).
  continuous = 끝나자마자 다음, fixed2·fixed2.5 = 2·2.5초마다(판단 중에 온 차례는 가장 새 것 하나만 기다림, 앱 node.ts와 같음),
  change = 새 줄이 생기면 바로(판단 중이면 끝난 뒤), off = 안 부름.
- 시각은 모두 영상 시작부터 잰 벽시계 초. 열쇠는 파일에서 읽고 찍지 않는다.
"""
import argparse
import json
import math
import re
import subprocess
import threading
import time
import urllib.request
from pathlib import Path

import numpy as np

STEP = 0.1
WATCHED = re.compile(r"^\d{2}:\d{2}:\d{2} ")


def frames_of(path):
    """STEP초마다 (t초, 영상 속 장 번호, 사진) — run_models.py와 같은 사진 고르기(common.sample_frames_n)."""
    from common import sample_frames_n
    return list(sample_frames_n(path, STEP))


def obs_at(obs, T):
    """미리 만든 판단 글 [(t, 글)] 중 t ≤ T인 마지막 것."""
    i = int(math.floor(T / STEP + 1e-6)) - 1
    return obs[max(0, min(i, len(obs) - 1))]


def text_at(obs, T):
    """T초(영상 시각)까지 알던 판단 글 (글 시각, 글). T가 없거나 첫 글보다 이르면 (None, "") — 아직 아는 줄이 없다."""
    if T is None or T < obs[0][0] - 1e-6:
        return None, ""
    return obs_at(obs, T)


def marked(text, seen):
    return "\n".join(f"(new) {l}" if WATCHED.match(l) and l not in seen else l for l in text.split("\n"))


def watched(text):
    return {l for l in text.split("\n") if WATCHED.match(l)}


class Photo:
    def __init__(self, device="cuda"):
        import onnxruntime as ort
        if hasattr(ort, "preload_dlls"):
            ort.preload_dlls()
        import torch
        from rtmlib import RTMPose
        from run_models import GAZE, RTMW_SIZE, RTMW_URL
        self.torch, self.device = torch, device
        self.rtmw = RTMPose(onnx_model=RTMW_URL, model_input_size=RTMW_SIZE, backend="onnxruntime", device=device)
        self.gaze, self.gaze_tf = torch.hub.load("fkryan/gazelle", GAZE, trust_repo=True)
        self.gaze = self.gaze.to(device).eval()

    def new_video(self):
        from ultralytics import YOLOE
        from common import CLASSES
        from run_models import YOLO_W, YOLO_WORDS
        self.yolo = YOLOE(YOLO_W)
        self.yolo.set_classes(YOLO_WORDS)
        self.ids = [k for k, v in self.yolo.names.items() if v in CLASSES]

    def sync(self):
        self.torch.cuda.synchronize()

    def __call__(self, frame, t, num):
        """사진 한 장: run_models.photo_row(추적·RTMW·Gaze-LLE·약한 결과, 12-08부터 약한 결과 포함) → (걸린 ms, raw 한 줄)."""
        from run_models import photo_row
        row, ms, _ = photo_row(frame, t, num, self.yolo, self.ids, self.rtmw, self.gaze, self.gaze_tf, self.device, "tracktrack.yaml", True,
                               sync=self.sync, no_grad=self.torch.no_grad)
        return ms, row


def photo_loop(video, frames, every, model, clock, dur, out, raws=None):
    """raws: 처리한 사진의 raw 줄(run_models와 같은 모양, t = 그 사진의 영상 시각)을 모은다 — 간격별 키워드를 다시 만든다(12-08)."""
    k = 0
    while True:
        due = k * every
        if due >= dur:
            break
        now = clock()
        if now < due:
            time.sleep(due - now)
        start = clock()
        t, num, frame = frames[min(int(round(due / STEP)), len(frames) - 1)]
        ms, row = model(frame, t, num)
        if raws is not None:
            raws.append(row)
        end = clock()
        nk = max(k + 1, int(math.floor(end / every + 1e-9)))   # 끝났을 때 이미 온 가장 새 사진
        out.append({"video": video, "due": round(due, 3), "start": round(start, 4), "end": round(end, 4), "lag": round(start - due, 4),
                    "total_ms": round((end - start) * 1000, 1), **{f"{a}_ms": None if b is None else round(b, 1) for a, b in ms.items()},
                    "dropped_after": nk - k - 1})
        k = nk


def ask(url, key, model, system, user, max_tokens):
    body = {"model": model, "messages": [{"role": "system", "content": system}, {"role": "user", "content": [{"type": "text", "text": user}]}],
            "temperature": 0, "max_tokens": max_tokens, "stream": False, "chat_template_kwargs": {"enable_thinking": False}}
    req = urllib.request.Request(url + "/v1/chat/completions", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"})
    with urllib.request.urlopen(req, timeout=120) as r:
        d = json.loads(r.read())
    return d["choices"][0]["message"]["content"], d.get("usage", {})


def judge_loop(video, p, policy, ask_fn, clock, dur, out, know=None):
    """know: 로봇이 아는 영상 시각을 주는 함수(사진 AI가 처리를 끝낸 마지막 사진 시각, 없으면 None). 없으면 지금 시각."""
    know = know or clock
    seen, k = set(), 0
    period = {"fixed2": 2.0, "fixed2.5": 2.5}.get(policy)
    pending_due = None
    while True:
        now = clock()
        if now >= dur:
            break
        if policy == "continuous":
            due = now
        elif period:
            if pending_due is None:
                k += 1
                due = k * period
                if due >= dur:
                    break
                if now < due:
                    time.sleep(due - now)
            else:
                due = pending_due
        else:   # change: 로봇이 아는 줄에 새 줄이 생기면
            t, text = text_at(p["obs"], know())
            if not (watched(text) - seen):
                time.sleep(0.05)
                continue
            due = now
        start = clock()
        t, text = text_at(p["obs"], know())
        user = p["head"] + "\n" + (marked(text, seen) or "(none)")
        try:
            raw, usage = ask_fn(p["system"], user)
            err = None
        except Exception as e:   # 실패도 기록
            raw, usage, err = None, {}, repr(e)[:200]
        end = clock()
        seen = watched(text)
        out.append({"video": video, "policy": policy, "due": round(due, 3), "start": round(start, 4), "end": round(end, 4),
                    "wait": round(start - due, 4), "ms": round((end - start) * 1000, 1), "obs_t": t, "raw": raw, "error": err,
                    "prompt_tokens": usage.get("prompt_tokens"), "completion_tokens": usage.get("completion_tokens")})
        if period:
            last_tick = int(math.floor(end / period + 1e-9))
            pending_due = last_tick * period if last_tick > k else None   # 판단 중에 온 차례 = 가장 새 것 하나만
            k = max(k, last_tick)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--videos", required=True)
    ap.add_argument("--prompts", required=True)
    ap.add_argument("--photo-every", type=float, default=0.1)
    ap.add_argument("--judge", choices=["off", "continuous", "fixed2", "fixed2.5", "change"], default="fixed2")
    ap.add_argument("--only", nargs="*", default=["kw-water2", "kw-tv", "kw-reenter", "kw-s3"])
    ap.add_argument("--vllm", default="http://127.0.0.1:8001")
    ap.add_argument("--model", default="q35")
    ap.add_argument("--key-file", default="/root/exp-keys.txt")
    ap.add_argument("--max-tokens", type=int, default=600, help="판정 AI 답 길이 한도 — 맞히는 정도 시험(judge_run)과 같게(근거 줄 답 최대 311토큰, 12-08)")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    prompts = json.load(open(a.prompts, encoding="utf-8"))
    key = Path(a.key_file).read_text().strip()
    ask_fn = lambda s, u: ask(a.vllm, key, a.model, s, u, a.max_tokens)
    model = Photo() if a.photo_every > 0 else None
    if a.judge != "off":   # 예열(시간 안 셈)
        p = prompts[a.only[0]]
        ask_fn(p["system"], p["head"] + "\n" + p["obs"][10][1])
    photos, judges, info = [], [], {"photo_every": a.photo_every, "judge": a.judge, "videos": {}}
    smi = subprocess.Popen(["nvidia-smi", "--query-gpu=timestamp,memory.used,utilization.gpu", "--format=csv,noheader,nounits", "-lms", "200"],
                           stdout=open(out / "gpu.csv", "w"))
    try:
        for i, v in enumerate(a.only):
            frames = frames_of(Path(a.videos) / f"{v}.mp4")
            dur = len(frames) * STEP
            if model:
                model.new_video()
                for t, num, f in frames[:20 if i == 0 else 3]:   # 예열(시간 안 셈), 추적은 영상마다 새로
                    model(f, t, num)
                model.new_video()
            raws = []
            t0 = time.perf_counter()
            clock = lambda: time.perf_counter() - t0
            th = []
            if model:
                th.append(threading.Thread(target=photo_loop, args=(v, frames, a.photo_every, model, clock, dur, photos, raws)))
            if a.judge != "off":   # 사진을 돌리면 처리를 끝낸 사진 시각까지만 안다(12-09)
                know = (lambda raws=raws: raws[-1]["t"] if raws else None) if model else None
                th.append(threading.Thread(target=judge_loop, args=(v, prompts[v], a.judge, ask_fn, clock, dur, judges, know)))
            wall0 = time.time()
            for x in th:
                x.start()
            for x in th:
                x.join()
            info["videos"][v] = {"dur": round(dur, 1), "wall_start": wall0, "wall": round(time.time() - wall0, 2)}
            if raws:   # 처리한 사진 결과(run_models raw와 같은 모양) — 간격별 키워드·정확도(accuracy.py)
                (out / "raw").mkdir(exist_ok=True)
                with open(out / "raw" / f"{v}.jsonl", "w", encoding="utf-8") as f:
                    for r in raws:
                        f.write(json.dumps(r, ensure_ascii=False) + "\n")
            print(v, info["videos"][v], "사진", sum(r["video"] == v for r in photos), "판단", sum(r["video"] == v for r in judges), flush=True)
            del frames
    finally:
        smi.terminate()
    for name, rows in (("photos", photos), ("judges", judges)):
        with open(out / f"{name}.jsonl", "w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    (out / "info.json").write_text(json.dumps(info, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
