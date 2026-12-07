"""물건 찾기만 낱말 목록 모델(YOLOE 또는 YOLO-World: 낱말 목록을 주면 그 안에서만 고름)로 다시 돌린다. 몸 점·시선은 기존 결과(--base) 그대로 두고
yolo·yolo_low만 바꿔 끼운 raw를 --out/raw에 쓴다 (12-07 결정 낱말 목록, decisions.md).

    python run_yoloe.py --base <기존 결과 폴더(raw/ 있음)> --out <새 결과 폴더> [--model yoloe|world] [--words short|long]
                        [--videos 영상 폴더] [--only kw-tv] [--limit 5]

낱말: short = 우리 이름 그대로(12-07 결정, 가방 뺌), long = 설명하는 낱말(12-07 3회차, 돌리기 전에 정함).
long은 한 이름에 낱말이 여럿일 수 있어, 모델 결과를 우리 이름으로 바꾼 뒤 같은 이름 상자가 SAME_IOU 이상 겹치면 확신 큰 것만 남긴다.
YOLO-World는 윤곽이 없어 상자 네 모서리를 윤곽으로 쓴다.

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

WEIGHTS = {"yoloe": "yoloe-26l-seg.pt", "world": "yolov8x-worldv2.pt"}
SHORT = ["person", "cup", "bowl", "remote", "laptop", "book", "bottle",
         "chair", "couch", "dining table", "sink", "tv", "refrigerator"]
LONG = {"person": ["person"], "cup": ["cup", "mug", "drinking glass"], "bowl": ["bowl"], "remote": ["tv remote control"],
        "laptop": ["laptop computer"], "book": ["book"], "bottle": ["bottle", "water bottle"], "chair": ["chair"],
        "couch": ["sofa"], "dining table": ["dining table"], "sink": ["kitchen sink"], "tv": ["television"],
        "refrigerator": ["refrigerator"]}
SAME_IOU = 0.7   # ultralytics 기본 NMS 겹침 문턱과 같은 값


def iou(a, b):
    w = min(a[2], b[2]) - max(a[0], b[0]); h = min(a[3], b[3]) - max(a[1], b[1])
    if w <= 0 or h <= 0:
        return 0.0
    i = w * h
    return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i)


def merge_same(dets):
    keep = []
    for d in sorted(dets, key=lambda d: -d["conf"]):
        if not any(k["cls"] == d["cls"] and iou(k["box"], d["box"]) >= SAME_IOU for k in keep):
            keep.append(d)
    return keep


def dets_of(r, names, track, to_ours):
    out = []
    if r.boxes is None or not len(r.boxes):
        return out
    tid = r.boxes.id.int().tolist() if track and r.boxes.is_track else [None] * len(r.boxes)
    polys = r.masks.xy if r.masks is not None else [None] * len(r.boxes)
    for i in range(len(r.boxes)):
        box = [round(float(v), 1) for v in r.boxes.xyxy[i].tolist()]
        poly = outline(polys[i]) or [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]
        d = {"cls": to_ours[names[int(r.boxes.cls[i])]], "conf": round(float(r.boxes.conf[i]), 3), "box": box, "poly": poly}
        out.append({"id": tid[i], **d} if track else d)
    return merge_same(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--only", default="")
    ap.add_argument("--limit", type=int, default=0, help="앞 몇 장만(시간 재기)")
    ap.add_argument("--device", default="cpu")
    ap.add_argument("--videos", default=str(VIDEOS))
    ap.add_argument("--model", default="yoloe", choices=list(WEIGHTS))
    ap.add_argument("--words", default="short", choices=["short", "long"])
    a = ap.parse_args()
    from ultralytics import YOLOE, YOLOWorld
    words = {w: [w] for w in SHORT} if a.words == "short" else LONG
    prompts = [p for ps in words.values() for p in ps]
    to_ours = {p: w for w, ps in words.items() for p in ps}
    out = Path(a.out) / "raw"
    out.mkdir(parents=True, exist_ok=True)
    stems = [a.only] if a.only else ["kw-water2", "kw-tv", "kw-reenter"]
    times = {}

    def sync():
        if torch.cuda.is_available():
            torch.cuda.synchronize()
    for vi, stem in enumerate(stems):
        base = {round(r["t"], 3): r for r in map(json.loads, open(Path(a.base) / "raw" / f"{stem}.jsonl", encoding="utf-8"))}
        m = (YOLOE if a.model == "yoloe" else YOLOWorld)(WEIGHTS[a.model])
        m.set_classes(prompts)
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
            row["yolo"], row["yolo_low"] = dets_of(r, m.names, True, to_ours), dets_of(p, m.names, False, to_ours)
            rows.append(row)
        if not a.limit:
            with open(out / f"{stem}.jsonl", "w", encoding="utf-8") as f:
                for row in rows:
                    f.write(json.dumps(row, ensure_ascii=False) + "\n")
        times[stem] = {"photos": len(rows), "track_ms_median": round(float(np.median(ms)), 1) if ms else None,
                       "track_ms_p95": round(float(np.percentile(ms, 95)), 1) if ms else None}
        print(stem, times[stem], flush=True)
    times["model"], times["words"] = WEIGHTS[a.model], prompts
    times["device"] = torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu"
    (Path(a.out) / "time.json").write_text(json.dumps(times, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
