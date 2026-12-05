"""raw/<영상>.jsonl을 영상 위에 그려 overlay/<영상>.mp4를 만든다(CPU로 된다).
물건 윤곽·종류·추적 번호, 몸·손가락·얼굴 점, 머리 상자, 시선 화살표·열 지도, 아래에 정답 띠와 모델 띠.

    python overlay.py   (기본: 영상 runtime/pilot-videos, 결과 runtime/pilot-out)
"""
import argparse
import shutil
import subprocess
import zlib
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw

from common import (OUT, RUNTIME, VIDEOS, BODY_LINKS, DRINK, FACE, HAND_LINKS, INOUT_THR, KPT_THR, LHAND, RHAND, font, gaze_on,
                    heat_decode, in_spans, load_answers, mouth_near_drink, read_raw, sample_frames)

W = 1280
KO = {"person": "사람", "cup": "컵", "bottle": "병", "bowl": "그릇", "spoon": "숟가락", "fork": "포크", "knife": "칼",
      "remote": "리모컨", "cell phone": "폰", "laptop": "노트북", "book": "책", "umbrella": "우산", "handbag": "가방",
      "mouse": "마우스", "keyboard": "키보드", "chair": "의자", "couch": "소파", "bed": "침대", "dining table": "식탁",
      "sink": "싱크대", "toilet": "변기", "tv": "TV", "refrigerator": "냉장고", "microwave": "전자레인지", "oven": "오븐",
      "potted plant": "화분"}
ROW_H, LABEL_W = 22, 170
F_SMALL, F_BIG = font(15), font(20)


def color(name):
    rng = np.random.default_rng(zlib.crc32(name.encode()))
    return tuple(int(c) for c in rng.integers(60, 255, 3))


def band_rows(ans, rows):
    """띠 줄: (이름, 사진마다 참/거짓 목록, 색). 정답 줄 다음에 모델 줄."""
    ts = [r["t"] for r in rows]
    out = []
    if ans["mouth"] or ans.get("fork_mouth"):
        fm = ans.get("fork_mouth", [])
        out.append(("입에 댐 (정답)", [in_spans(t, ans["mouth"]) or any(abs(t - f) < 0.5 for f in fm) for t in ts], (60, 200, 60)))
        out.append(("입이 컵 근처 (모델)", [mouth_near_drink(r) for r in rows], (60, 140, 255)))
        out.append(("컵·병 보임 (모델)", [any(d["cls"] in DRINK for d in r["yolo"]) for r in rows], (150, 150, 150)))
    for cls, spans in ans["look"].items():
        out.append((f"{KO[cls]} 바라봄 (정답)", [in_spans(t, spans) for t in ts], (60, 200, 60)))
        out.append((f"시선이 {KO[cls]} (모델)", [gaze_on(r, cls) for r in rows], (60, 140, 255)))
        out.append((f"{KO[cls]} 보임 (모델)", [any(d["cls"] == cls for d in r["yolo"]) for r in rows], (150, 150, 150)))
    return out


def draw_band(brows, n):
    h = ROW_H * len(brows) + 18
    img = Image.new("RGB", (W, h), (24, 24, 24))
    d = ImageDraw.Draw(img)
    span = W - LABEL_W - 10
    for i, (name, vals, col) in enumerate(brows):
        y = i * ROW_H
        d.text((6, y + 3), name, font=F_SMALL, fill=(230, 230, 230))
        d.rectangle([LABEL_W, y + 4, LABEL_W + span, y + ROW_H - 4], fill=(45, 45, 45))
        for j, v in enumerate(vals):
            if v:
                x0 = LABEL_W + span * j / n
                d.rectangle([x0, y + 4, x0 + max(1, span / n), y + ROW_H - 4], fill=col)
    return np.array(img)[:, :, ::-1].copy(), span


def draw_frame(frame, r, s):
    img = frame.copy()
    over = img.copy()
    labels = []
    for det in r["yolo"]:
        col = color(det["cls"])[::-1]
        if det["poly"] and det["cls"] != "person":
            cv2.fillPoly(over, [np.array(det["poly"], np.int32)], col)
        x1, y1, x2, y2 = [int(v) for v in det["box"]]
        cv2.rectangle(img, (x1, y1), (x2, y2), col, 2)
        tag = f"{KO.get(det['cls'], det['cls'])} #{det['id']}" if det["id"] is not None else KO.get(det["cls"], det["cls"])
        labels.append(((x1, max(0, y1 - 22)), f"{tag} {det['conf']:.2f}", color(det["cls"])))
    img = cv2.addWeighted(over, 0.35, img, 0.65, 0)
    k = r.get("kpts")
    if k:
        k = np.array(k, np.float32)
        ok = k[:, 2] >= KPT_THR
        p = k[:, :2].astype(int)
        for a, b in BODY_LINKS:
            if ok[a] and ok[b]:
                cv2.line(img, tuple(p[a]), tuple(p[b]), (255, 200, 0), 3)
        for base in (LHAND.start, RHAND.start):
            for a, b in HAND_LINKS:
                if ok[base + a] and ok[base + b]:
                    cv2.line(img, tuple(p[base + a]), tuple(p[base + b]), (0, 255, 255), 2)
        for i in FACE:
            if ok[i]:
                cv2.circle(img, tuple(p[i]), 2, (255, 255, 255), -1)
    g, hb = r.get("gaze"), r.get("head_box")
    h, w = img.shape[:2]
    if hb:
        x1, y1, x2, y2 = hb[0] * w, hb[1] * h, hb[2] * w, hb[3] * h
        cv2.rectangle(img, (int(x1), int(y1)), (int(x2), int(y2)), (255, 255, 255), 2)
    if g:
        if g["inout"] >= INOUT_THR:
            heat = cv2.resize(heat_decode(g["heat"]), (w, h))
            cm = cv2.applyColorMap((heat * 255).astype(np.uint8), cv2.COLORMAP_JET)
            mask = (heat > 0.2)[..., None]
            img = np.where(mask, (img * 0.55 + cm * 0.45).astype(np.uint8), img)
            if hb:
                c = (int((x1 + x2) / 2), int((y1 + y2) / 2))
                cv2.arrowedLine(img, c, (int(g["x"]), int(g["y"])), (0, 0, 255), 4, tipLength=0.04)
            cv2.circle(img, (int(g["x"]), int(g["y"])), 10, (0, 0, 255), 3)
    img = cv2.resize(img, (W, int(h * W / w)))
    pil = Image.fromarray(img[:, :, ::-1])
    d = ImageDraw.Draw(pil)
    for (x, y), text, col in labels:
        d.text((x * s, y * s), text, font=F_SMALL, fill=col, stroke_width=2, stroke_fill=(0, 0, 0))
    gaze_txt = "시선: 없음 (사람 못 찾음)" if not g else (f"시선: 안 ({g['inout']:.2f})" if g["inout"] >= INOUT_THR else f"시선: 밖 ({g['inout']:.2f})")
    head_txt = {"face": "머리: 얼굴 점으로", "head": "머리: 코·눈·귀로", "none": "머리: 못 찾음"}[r.get("head_src", "none")]
    d.text((10, 8), f"{r['t']:.1f}초   {gaze_txt}   {head_txt}", font=F_BIG, fill=(255, 255, 0), stroke_width=2, stroke_fill=(0, 0, 0))
    return np.array(pil)[:, :, ::-1]


def make(video, raw, ans, out):
    rows = read_raw(raw)
    interval = round(rows[1]["t"] - rows[0]["t"], 3) if len(rows) > 1 else 0.1
    brows = band_rows(ans, rows)
    band, span = draw_band(brows, len(rows))
    s = W / rows[0]["w"]
    size = (W, int(rows[0]["h"] * s) + band.shape[0])
    tmp = out.with_suffix(".tmp.mp4")
    vw = cv2.VideoWriter(str(tmp), cv2.VideoWriter_fourcc(*"mp4v"), 1 / interval, size)
    for j, ((t, frame), r) in enumerate(zip(sample_frames(video, interval), rows)):
        top = draw_frame(frame, r, s)
        b = band.copy()
        x = int(LABEL_W + span * (j + 0.5) / len(rows))
        cv2.line(b, (x, 0), (x, b.shape[0]), (255, 255, 255), 2)
        cv2.putText(b, f"{t:.1f}s", (min(x + 4, W - 60), b.shape[0] - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)
        vw.write(np.vstack([top, b]))
    vw.release()
    if shutil.which("ffmpeg"):  # 어느 재생기에서나 열리게 H.264로 바꾼다
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp), "-c:v", "libx264", "-pix_fmt", "yuv420p", str(out)], check=True)
        tmp.unlink()
    else:
        tmp.replace(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--videos", default=str(VIDEOS))
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    answers = load_answers()
    (Path(a.out) / "overlay").mkdir(parents=True, exist_ok=True)
    for raw in sorted((Path(a.out) / "raw").glob("*.jsonl")):
        if a.only and raw.stem != a.only:
            continue
        make(Path(a.videos) / f"{raw.stem}.mp4", raw, answers[raw.stem], Path(a.out) / "overlay" / f"{raw.stem}.mp4")
        print("그림", raw.stem, flush=True)


if __name__ == "__main__":
    main()
