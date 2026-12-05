"""이 PC 확인용: 모델 없이 가짜 결과 raw/<영상>.jsonl을 만든다(겹쳐 그리기·채점 코드의 오류만 잡는다. 숫자는 뜻이 없다).

    python fake_raw.py && python score.py --out ../../../../runtime/pilot-out-fake && python overlay.py --out ../../../../runtime/pilot-out-fake
"""
import argparse
import json
from pathlib import Path

import numpy as np

from common import OUT, RUNTIME, VIDEOS, FACE, MOUTH, heat_encode, sample_frames


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", default=str(VIDEOS / "read_193230597.mp4"))
    ap.add_argument("--out", default=str(RUNTIME / "pilot-out-fake"))
    ap.add_argument("--interval", type=float, default=0.1)
    a = ap.parse_args()
    out = Path(a.out) / "raw"
    out.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(0)
    rows = []
    for t, frame in sample_frames(a.video, a.interval):
        h, w = frame.shape[:2]
        px, py = w * 0.5, h * 0.45
        book = [px - w * 0.15, py + h * 0.15, px + w * 0.05, py + h * 0.4]
        drinking = 8.5 <= t <= 10
        bx, by = (px, py - h * 0.12) if drinking else (px + w * 0.25, py + h * 0.3)
        bottle = [bx - 30, by - 80, bx + 30, by + 80]
        poly = lambda b: [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]
        dets = [{"id": 1, "cls": "person", "conf": 0.95, "box": [px - w * 0.2, py - h * 0.35, px + w * 0.2, h], "poly": []},
                {"id": 2, "cls": "book", "conf": 0.8, "box": book, "poly": poly(book)},
                {"id": 3 if t < 12 else 4, "cls": "bottle", "conf": 0.7, "box": bottle, "poly": poly(bottle)}]
        k = np.zeros((133, 3))
        k[:, 0] = px + rng.normal(0, w * 0.08, 133)
        k[:, 1] = py + rng.normal(0, h * 0.1, 133)
        k[:, 2] = 0.8
        k[list(FACE), 0] = px + rng.normal(0, 25, len(FACE))
        k[list(FACE), 1] = py - h * 0.12 + rng.normal(0, 30, len(FACE))
        k[list(MOUTH), 1] = py - h * 0.12 + 25
        gx, gy = ((bx, by) if drinking else ((book[0] + book[2]) / 2, (book[1] + book[3]) / 2))
        yy, xx = np.mgrid[0:64, 0:64]
        heat = np.exp(-(((xx + 0.5) / 64 * w - gx) ** 2 + ((yy + 0.5) / 64 * h - gy) ** 2) / (2 * (w * 0.05) ** 2))
        rows.append({"t": t, "w": w, "h": h, "yolo": dets, "kpts": k.round(1).tolist(),
                     "head_box": [(px - 60) / w, (py - h * 0.2) / h, (px + 60) / w, (py - h * 0.04) / h], "head_src": "face",
                     "gaze": {"x": round(gx, 1), "y": round(gy, 1), "inout": 0.3 if 5 <= t <= 6 else 0.9, "heat": heat_encode(heat)}})
    with open(out / f"{Path(a.video).stem}.jsonl", "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r) + "\n")
    print(len(rows), "줄")


if __name__ == "__main__":
    main()
