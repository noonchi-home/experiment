"""물건 찾기만 YOLOE(낱말 목록을 주면 그 안에서만 고름)로 다시 돌린다. 몸 점·시선은 기존 결과(--base) 그대로 두고
yolo·yolo_low만 바꿔 끼운 raw를 --out/raw에 쓴다 (12-07 결정 낱말 목록, decisions.md).

    python run_yoloe.py --base <기존 결과 폴더(raw/ 있음)> --out <새 결과 폴더> [--videos 영상 폴더] [--only kw-tv] [--limit 5]

속도: 추적 한 번(track)의 시간을 run_models.py와 같게 잰다(첫 영상 앞 20장은 예열로 버림). --out/time.json에 영상마다 중간값.

추적·약한 결과 저장은 run_models.py와 같게: 확신 YOLO_CONF, tracktrack.yaml, 같은 0.1초 간격 사진.
"""
import argparse
import json
import time
from pathlib import Path

import numpy as np
import torch

from common import VIDEOS, sample_frames_n
from run_models import YOLO_CONF, outline

YOLOE_W = "yoloe-26l-seg.pt"
WORDS = ["person", "cup", "bowl", "remote", "laptop", "book", "handbag", "bottle",
         "chair", "couch", "dining table", "sink", "tv", "refrigerator"]


def dets_of(r, names, track):
    out = []
    if r.boxes is None or not len(r.boxes):
        return out
    tid = r.boxes.id.int().tolist() if track and r.boxes.is_track else [None] * len(r.boxes)
    polys = r.masks.xy if r.masks is not None else [None] * len(r.boxes)
    for i in range(len(r.boxes)):
        d = {"cls": names[int(r.boxes.cls[i])], "conf": round(float(r.boxes.conf[i]), 3),
             "box": [round(float(v), 1) for v in r.boxes.xyxy[i].tolist()], "poly": outline(polys[i])}
        out.append({"id": tid[i], **d} if track else d)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--only", default="")
    ap.add_argument("--limit", type=int, default=0, help="앞 몇 장만(시간 재기)")
    ap.add_argument("--device", default="cpu")
    ap.add_argument("--videos", default=str(VIDEOS))
    a = ap.parse_args()
    from ultralytics import YOLOE
    out = Path(a.out) / "raw"
    out.mkdir(parents=True, exist_ok=True)
    stems = [a.only] if a.only else ["kw-water2", "kw-tv", "kw-reenter"]
    times = {}

    def sync():
        if torch.cuda.is_available():
            torch.cuda.synchronize()
    for vi, stem in enumerate(stems):
        base = {round(r["t"], 3): r for r in map(json.loads, open(Path(a.base) / "raw" / f"{stem}.jsonl", encoding="utf-8"))}
        m = YOLOE(YOLOE_W)
        m.set_classes(WORDS)
        rows, ms = [], []
        for t, num, frame in sample_frames_n(Path(a.videos) / f"{stem}.mp4", 0.1):
            if a.limit and len(rows) >= a.limit:
                break
            sync(); t0 = time.perf_counter()
            r = m.track(frame, persist=True, tracker="tracktrack.yaml", conf=YOLO_CONF, verbose=False, device=a.device)[0]
            sync(); t1 = time.perf_counter()
            p = m.predict(frame, conf=YOLO_CONF, verbose=False, device=a.device)[0]
            if not (vi == 0 and len(rows) < 20):
                ms.append((t1 - t0) * 1000)
            row = dict(base[round(t, 3)])
            row["yolo"], row["yolo_low"] = dets_of(r, m.names, True), dets_of(p, m.names, False)
            rows.append(row)
        if not a.limit:
            with open(out / f"{stem}.jsonl", "w", encoding="utf-8") as f:
                for row in rows:
                    f.write(json.dumps(row, ensure_ascii=False) + "\n")
        times[stem] = {"photos": len(rows), "track_ms_median": round(float(np.median(ms)), 1) if ms else None,
                       "track_ms_p95": round(float(np.percentile(ms, 95)), 1) if ms else None}
        print(stem, times[stem], flush=True)
    times["device"] = torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu"
    (Path(a.out) / "time.json").write_text(json.dumps(times, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
