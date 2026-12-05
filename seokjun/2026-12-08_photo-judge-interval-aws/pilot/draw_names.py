"""원본 영상에 우리 물건 이름·든 손 선·지나온 길·지금 이어지는 키워드를 그린다(plan-keyword-rules.md 작업 5).

    python draw_names.py --out ../../../../runtime/pilot-out/gpu-2차/out2/tracktrack --video read_193230597

색: 손에 듦 빨강, 만짐 주황, 그 밖 초록. 가려진 채 든 물건은 손 자리에 점선 원.
"""
import argparse
import shutil
import subprocess
from pathlib import Path

import cv2
import numpy as np

from common import FURNITURE, OBJECTS, OUT, VIDEOS, read_raw, sample_frames
from hands import hand_center
from keywords import Debounce, photo_atoms
from keywords_rules import TRAIL_S
from objects import Memory

RED, ORANGE, GREEN, WHITE = (0, 0, 255), (0, 165, 255), (0, 200, 0), (255, 255, 255)


def text(img, s, org, color, scale=0.9):
    cv2.putText(img, s, org, cv2.FONT_HERSHEY_SIMPLEX, scale, (0, 0, 0), 5, cv2.LINE_AA)
    cv2.putText(img, s, org, cv2.FONT_HERSHEY_SIMPLEX, scale, color, 2, cv2.LINE_AA)


def draw(frame, row, objs, ongoing):
    img = frame.copy()
    t = row["t"]
    for o in objs:
        if o.gone:
            continue
        color = RED if o.held_by else ORANGE if o.touch_by else GREEN
        pts = [(int(x), int(y)) for tt, x, y in o.trail if t - tt <= TRAIL_S]
        if len(pts) > 1:
            cv2.polylines(img, [np.array(pts, np.int32)], False, color, 3, cv2.LINE_AA)
        if o.seen_now:
            x1, y1, x2, y2 = map(int, o.box)
            cv2.rectangle(img, (x1, y1), (x2, y2), color, 4)
            text(img, o.name, (x1, max(30, y1 - 10)), color)
            anchor = (int(o.center[0]), int(o.center[1]))
        elif o.held_by:
            hx, hy = map(int, hand_center(row["kpts"], o.held_by))
            for a in range(0, 360, 30):
                cv2.ellipse(img, (hx, hy), (60, 60), 0, a, a + 15, color, 4)
            text(img, f"{o.name} (hidden in hand)", (hx - 60, hy - 75), color)
            anchor = (hx, hy)
        else:
            continue
        side = o.held_by or o.touch_by
        if side:
            hx, hy = map(int, hand_center(row["kpts"], side))
            cv2.line(img, (hx, hy), anchor, color, 3, cv2.LINE_AA)
            cv2.circle(img, (hx, hy), 10, color, -1)
    text(img, f"{t:.1f}s", (20, 45), WHITE, 1.2)
    for i, (since, a) in enumerate(ongoing):
        text(img, f"{a}  since {since:.1f}s", (20, 95 + 42 * i), WHITE, 0.9)
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--video", required=True, help="영상 이름(확장자 없이)")
    ap.add_argument("--videos", default=str(VIDEOS))
    ap.add_argument("--width", type=int, default=1280)
    a = ap.parse_args()
    out = Path(a.out)
    rows = {r["t"]: r for r in read_raw(out / "raw" / f"{a.video}.jsonl")}
    interval = round(sorted(rows)[1] - sorted(rows)[0], 3)
    mem, deb = Memory(OBJECTS, FURNITURE), Debounce()
    dst = out / "keywords" / f"{a.video}-names.mp4"
    dst.parent.mkdir(parents=True, exist_ok=True)
    writer, n = None, 0
    for t, frame in sample_frames(Path(a.videos) / f"{a.video}.mp4", interval):
        row = rows.get(t)
        if row is None:
            continue
        objs = mem.step(row)
        deb.step(t, photo_atoms(row, objs))
        img = draw(frame, row, objs, deb.ongoing())
        s = a.width / max(img.shape[:2])
        img = cv2.resize(img, (round(img.shape[1] * s), round(img.shape[0] * s)))
        if writer is None:
            writer = cv2.VideoWriter(str(dst), cv2.VideoWriter_fourcc(*"mp4v"), 1 / interval, (img.shape[1], img.shape[0]))
        writer.write(img)
        n += 1
    writer.release()
    print(f"{dst} ({n}장)")
    if shutil.which("ffmpeg"):
        h264 = dst.with_name(f"{a.video}-names-h264.mp4")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(dst), "-c:v", "libx264", "-pix_fmt", "yuv420p", str(h264)], check=True)
        print(h264)


if __name__ == "__main__":
    main()
