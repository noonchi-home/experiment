"""합친 영상: 모델 그림(YOLO 윤곽·RTMW 관절·Gaze-LLE 시선) + 우리 규칙(물건 이름·든 손 선·지나온 길·지금 키워드).

    runtime/pilot-venv/Scripts/python.exe draw_names.py --out ../../../../runtime/pilot-out/gpu-3차/out3 --video read_193230597

저장된 결과(raw)로 이 PC에서 그린다(서버 필요 없음). ultralytics·rtmlib이 깔린 환경에서 돌린다(runtime/pilot-venv).
- 윤곽: YOLO 자기 칠하기 함수(Annotator.masks)를 투명도 MASK_ALPHA로. 색은 YOLO처럼 종류마다.
- 사람: 윤곽 + 관절(rtmlib draw_skeleton, 점수 KPT_THR 미만 점은 안 그림). 사람 상자는 안 그림(계산에만 씀).
- 물건: 윤곽 + 우리 이름표(YOLO 자기 함수 Annotator.box_label). 상자 색은 상태: 손에 듦 빨강, 만짐 주황, 그 밖 초록. 가구는 회색 이름표.
- 시선: 열 지도 진한 곳(HEAT_SHOW 이상)만 색칠 + 눈 → 시선 점 화살표.
YOLO 추적기 번호는 그리지 않는다(우리 이름만).
"""
import argparse
import shutil
import subprocess
from pathlib import Path

import cv2
import numpy as np
import ultralytics
from rtmlib import draw_skeleton
from ultralytics.utils import YAML
from ultralytics.utils.plotting import Annotator, colors

from common import FURNITURE, INOUT_THR, KPT_THR, OBJECTS, OUT, VIDEOS, heat_decode, read_raw, sample_frames
from hands import hand_center
from keywords import Debounce, photo_atoms
from keywords_rules import TRAIL_S
from objects import Memory, merge_dets
from run_models import HEAT_SHOW, MASK_ALPHA, eyes

RED, ORANGE, GREEN, GRAY, WHITE = (0, 0, 255), (0, 165, 255), (0, 200, 0), (160, 160, 160), (255, 255, 255)
COCO = {v: k for k, v in YAML.load(Path(ultralytics.__file__).parent / "cfg/datasets/coco.yaml")["names"].items()}  # 종류 이름 → YOLO 색 번호


def text(img, s, org, color, scale=0.9):
    cv2.putText(img, s, org, cv2.FONT_HERSHEY_SIMPLEX, scale, (0, 0, 0), 5, cv2.LINE_AA)
    cv2.putText(img, s, org, cv2.FONT_HERSHEY_SIMPLEX, scale, color, 2, cv2.LINE_AA)


def fill(poly, h, w):
    m = np.zeros((h, w), np.uint8)
    if poly and len(poly) >= 3:
        cv2.fillPoly(m, [np.array(poly, np.int32)], 1)
    return m


def draw(frame, row, objs, ongoing):
    h, w = frame.shape[:2]
    t, kpts = row["t"], row["kpts"]
    named = {tuple(o.box) for o in objs if o.seen_now and not o.gone}
    dets = [d for d in merge_dets(row) if d["cls"] in COCO and (d["conf"] >= 0.25 or tuple(d["box"]) in named)]  # YOLO 그림처럼 0.25 이상 + 우리 이름 붙은 것
    # 1) 윤곽 (YOLO 자기 함수, 옅게)
    ann = Annotator(frame.copy())
    if dets:
        ann.masks(np.stack([fill(d["poly"], h, w) for d in dets]), colors=[colors(COCO[d["cls"]], True) for d in dets], alpha=MASK_ALPHA)
    img = np.ascontiguousarray(ann.result())
    # 2) 관절 (rtmlib 자기 함수, 점수 KPT_THR 미만 안 그림)
    if kpts:
        k = np.array(kpts, np.float32)
        img = draw_skeleton(img, k[None, :, :2], k[None, :, 2], kpt_thr=KPT_THR)
    # 3) 시선
    g = row.get("gaze")
    if g:
        hm = cv2.resize(heat_decode(g["heat"]), (w, h))
        cm = cv2.applyColorMap((np.clip(hm, 0, 1) * 255).astype(np.uint8), cv2.COLORMAP_JET)
        img = np.where((hm >= HEAT_SHOW)[..., None], (img * 0.5 + cm * 0.5).astype(np.uint8), img)
        e = eyes(kpts, row.get("head_box"), w, h) if kpts else None
        if e and g["inout"] >= INOUT_THR:
            cv2.arrowedLine(img, e, (int(g["x"]), int(g["y"])), RED, 4, tipLength=0.05)
    # 4) 가구 이름표, 우리 물건 이름표·든 손 선·지나온 길
    ann = Annotator(img)
    for d in dets:
        if d["cls"] in FURNITURE:
            ann.box_label(d["box"], d["cls"], color=GRAY)
    img = np.ascontiguousarray(ann.result())
    ann = Annotator(img)
    hidden = []
    for o in objs:
        if o.gone:
            continue
        color = RED if o.held_by else ORANGE if o.touch_by else GREEN
        if o.seen_now:
            ann.box_label(o.box, o.name, color=color)
        elif o.held_by:
            hidden.append((o, color))
    img = np.ascontiguousarray(ann.result())
    for o in objs:
        if o.gone or not (o.seen_now or o.held_by):
            continue
        color = RED if o.held_by else ORANGE if o.touch_by else GREEN
        pts = [(int(x), int(y)) for tt, x, y in o.trail if t - tt <= TRAIL_S]
        if len(pts) > 1:
            cv2.polylines(img, [np.array(pts, np.int32)], False, color, 3, cv2.LINE_AA)
        side = o.held_by or o.touch_by
        if side:
            hx, hy = map(int, hand_center(kpts, side))
            anchor = (int(o.center[0]), int(o.center[1])) if o.seen_now else (hx, hy)
            cv2.line(img, (hx, hy), anchor, color, 3, cv2.LINE_AA)
            cv2.circle(img, (hx, hy), 10, color, -1)
    for o, color in hidden:
        hx, hy = map(int, hand_center(kpts, o.held_by))
        for a in range(0, 360, 30):
            cv2.ellipse(img, (hx, hy), (60, 60), 0, a, a + 15, color, 4)
        text(img, f"{o.name} (hidden in hand)", (hx - 60, hy - 75), color)
    # 5) 시각·지금 이어지는 키워드
    lines = [f"{t:.1f}s"] + [f"{a}  since {since:.1f}s" for since, a in ongoing]
    panel_w = max(cv2.getTextSize(s, cv2.FONT_HERSHEY_SIMPLEX, 1.1, 3)[0][0] for s in lines) + 40
    roi = img[0:30 + 50 * len(lines), 0:panel_w]
    roi[:] = (roi * 0.35).astype(np.uint8)  # 글씨 뒤 어두운 바탕
    for i, s in enumerate(lines):
        cv2.putText(img, s, (20, 50 + 50 * i), cv2.FONT_HERSHEY_SIMPLEX, 1.1, WHITE, 3, cv2.LINE_AA)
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
    ts = sorted(rows)
    interval = round(ts[1] - ts[0], 3)
    mem, deb = Memory(OBJECTS, FURNITURE), Debounce()
    dst = out / "keywords" / f"{a.video}-all.mp4"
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
        img = cv2.resize(img, (int(img.shape[1] * s) // 2 * 2, int(img.shape[0] * s) // 2 * 2))
        if writer is None:
            writer = cv2.VideoWriter(str(dst), cv2.VideoWriter_fourcc(*"mp4v"), 1 / interval, (img.shape[1], img.shape[0]))
        writer.write(img)
        n += 1
    writer.release()
    print(f"{dst} ({n}장)")
    if shutil.which("ffmpeg"):
        h264 = dst.with_name(f"{a.video}-all-h264.mp4")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(dst), "-c:v", "libx264", "-pix_fmt", "yuv420p", str(h264)], check=True)
        print(h264)


if __name__ == "__main__":
    main()
