"""합친 영상: 모델 그림(YOLO 윤곽·RTMW 관절·Gaze-LLE 시선) + 우리 규칙(물건 이름·든 손 선·지나온 길·지금 키워드).

    runtime/pilot-venv/Scripts/python.exe draw_names.py --out ../../../../runtime/pilot-out/gpu-3차/out3 --video read_193230597

저장된 결과(raw)로 이 PC에서 그린다(서버 필요 없음). ultralytics·rtmlib이 깔린 환경에서 돌린다(runtime/pilot-venv).
- 윤곽: YOLO 자기 칠하기 함수(Annotator.masks)를 투명도 MASK_ALPHA로. 색은 YOLO처럼 종류마다.
- 사람: 윤곽 + 관절(rtmlib draw_skeleton, 점수 KPT_THR 미만 점은 안 그림). 사람 상자는 안 그림(계산에만 씀).
- 물건: 윤곽 + 우리 이름표(YOLO 자기 함수 Annotator.box_label). 상자 색은 상태: 잡고 있음 빨강, 그 밖 초록. 가구는 회색 이름표.
- 시선: 열 지도 진한 곳(HEAT_SHOW 이상)만 색칠 + 눈 → 시선 점 화살표.
YOLO 추적기 번호는 그리지 않는다(우리 이름만).
--world <카메라 길 폴더>: 집 안 자리로 잇고(objects.Memory) 오른쪽 위에 작은 도면(카메라·보는 쪽·물건 집 안 자리)을 그린다.
"""
import json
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

from common import FURNITURE, INOUT_THR, KPT_THR, OUT, VIDEOS, heat_decode, read_raw, sample_frames
from hands import hand_center
from keywords import memory_for, run
from keywords_rules import TRAIL_S
from objects import merge_dets
from run_models import HEAT_SHOW, MASK_ALPHA, eyes

RED, GREEN, GRAY, WHITE = (0, 0, 255), (0, 200, 0), (160, 160, 160), (255, 255, 255)
COCO = {v: k for k, v in YAML.load(Path(ultralytics.__file__).parent / "cfg/datasets/coco.yaml")["names"].items()}  # 종류 이름 → YOLO 색 번호


def text(img, s, org, color, scale=0.9):
    cv2.putText(img, s, org, cv2.FONT_HERSHEY_SIMPLEX, scale, (0, 0, 0), 5, cv2.LINE_AA)
    cv2.putText(img, s, org, cv2.FONT_HERSHEY_SIMPLEX, scale, color, 2, cv2.LINE_AA)


def fill(poly, h, w):
    m = np.zeros((h, w), np.uint8)
    if poly and len(poly) >= 3:
        cv2.fillPoly(m, [np.array(poly, np.int32)], 1)
    return m


MAP_BOX, MAP_PX = ((4.8, -0.9), (12.4, 5.0)), 55          # 작은 도면에 그릴 곳(주방·식당·식탁, m)과 1m 픽셀
HOME_BOX = ((0.0, -0.5), (16.2, 14.2))                     # 집 전체(floorplan.json 벽 끝)
FEED_N, FEED_SCALE = 8, 0.5                                 # 오른쪽 아래 키워드: 줄 수, 글자 크기(가로 1280 기준)


def map_box(centers, margin=2.5):
    """카메라가 지나간 곳(집 안 xy) 둘레 margin m — 영상마다 로봇이 있는 곳을 작은 도면에 담는다(12-09). 집 밖은 자른다."""
    (hx0, hy0), (hx1, hy1) = HOME_BOX
    c = np.asarray(centers, float)[:, :2]
    return ((max(hx0, c[:, 0].min() - margin), max(hy0, c[:, 1].min() - margin)),
            (min(hx1, c[:, 0].max() + margin), min(hy1, c[:, 1].max() + margin)))


def feed_lines(events, t, n=FEED_N):
    """t초까지 «올라온»(알게 된 시각 known ≤ t) 키워드 줄 중 마지막 n개, 오래된 것이 위. 판정 AI 글과 같은 꼴."""
    got = sorted((e["known"], e["t"], i, e) for i, e in enumerate(events) if e["known"] <= t + 1e-6)[-n:]
    return [(f"{int(et) // 3600:02d}:{int(et) // 60 % 60:02d}:{int(et) % 60:02d} {e['kind']} {e['atom']}", e["kind"]) for _, et, _, e in got]


def draw_feed(img, lines):
    """오른쪽 아래, 작은 글씨, 새 줄이 맨 아래(위로 밀려 올라감). 시작은 흰색, 끝은 회색."""
    if not lines:
        return
    h, w = img.shape[:2]
    sc = FEED_SCALE * w / 1280
    th = max(1, round(sc * 2))
    lh = int(56 * sc)                                       # 줄 높이
    tw = max(cv2.getTextSize(s, cv2.FONT_HERSHEY_SIMPLEX, sc, th)[0][0] for s, _ in lines)
    x0, y0 = w - tw - int(24 * w / 1280), h - lh * len(lines) - int(16 * w / 1280)
    roi = img[max(0, y0 - lh // 2):h - int(6 * w / 1280), max(0, x0 - 10):w - int(6 * w / 1280)]
    roi[:] = (roi * 0.35).astype(np.uint8)
    for i, (s, kind) in enumerate(lines):
        cv2.putText(img, s, (x0, y0 + lh * i + lh // 2), cv2.FONT_HERSHEY_SIMPLEX, sc, WHITE if kind == "start" else GRAY, th, cv2.LINE_AA)


def draw_map(img, mem, objs, box=MAP_BOX, px=MAP_PX):
    """오른쪽 위 작은 도면: 벽·가구 윗면·카메라(보는 쪽)·물건의 기억한 집 안 자리."""
    from world3d import HOME
    (x0, y0), (x1, y1) = box
    MAP_PX = px
    mw, mh = int((x1 - x0) * MAP_PX), int((y1 - y0) * MAP_PX)
    ox = img.shape[1] - mw - 10
    roi = img[10:10 + mh, ox:ox + mw]
    roi[:] = (roi * 0.15 + 20).astype(np.uint8)
    P = lambda p: (int(ox + (p[0] - x0) * MAP_PX), int(10 + (p[1] - y0) * MAP_PX))
    if not hasattr(draw_map, "walls"):
        draw_map.walls = json.load(open(HOME / "floorplan.json", encoding="utf-8"))["walls"]
    cv2.rectangle(img, (ox, 10), (ox + mw, 10 + mh), WHITE, 1)
    clip = lambda p: (min(max(p[0], ox), ox + mw), min(max(p[1], 10), 10 + mh))
    for w in draw_map.walls:
        a, b = P(w["a"]), P(w["b"])
        if cv2.clipLine((ox, 10, mw, mh), a, b)[0]:
            cv2.line(img, clip(a), clip(b), WHITE, 2)
    for sf in mem.world.surfaces:
        a = np.radians(sf["facing"])
        dx, dy = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
        hd, hw = sf["size"][1] / 2, sf["size"][0] / 2
        pts = [P(sf["center"] + i * hd * dx + j * hw * dy) for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
        cv2.polylines(img, [np.array(pts, np.int32)], True, GRAY, 1)
    cam = mem.cam
    if cam is not None:
        c = P(cam.c[:2])
        for k in (-0.5, 0.5):                                             # 보는 쪽: 사진 왼쪽·오른쪽 끝 방향
            d = cam.A @ (cam.Ki @ np.array([cam.w * (0.5 + k), cam.h / 2, 1.0]))
            d = d[:2] / (np.linalg.norm(d[:2]) + 1e-9)
            cv2.line(img, c, P(cam.c[:2] + 1.5 * d), (0, 255, 255), 1, cv2.LINE_AA)
        cv2.circle(img, c, 6, (0, 255, 255), -1)
    for o in objs:
        sp = mem.pos.get(o.name)
        if sp is None:
            continue
        color = GRAY if o.gone else RED if o.held_by else GREEN
        p = P(sp.xy)
        cv2.circle(img, p, 5, color, -1)
        label = o.name + (" (in hand)" if o.held_by else "")
        cv2.putText(img, label, (p[0] + 6, p[1] - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.45, color, 1, cv2.LINE_AA)


def draw(frame, row, objs, feed, mem=None, box=MAP_BOX, px=MAP_PX):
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
        color = RED if o.held_by else GREEN
        if o.seen_now:
            ann.box_label(o.box, o.name, color=color)
        elif o.held_by:
            hidden.append((o, color))
    img = np.ascontiguousarray(ann.result())
    for o in objs:
        if o.gone or not (o.seen_now or o.held_by):
            continue
        color = RED if o.held_by else GREEN
        pts = [(int(x), int(y)) for tt, x, y in o.trail if t - tt <= TRAIL_S]
        if len(pts) > 1:
            cv2.polylines(img, [np.array(pts, np.int32)], False, color, 3, cv2.LINE_AA)
        side = o.held_by
        if side and kpts:                           # 사람이 안 보여도 잡은 채일 수 있음(원칙 10): 손 선은 사람이 보일 때만
            hx, hy = map(int, hand_center(kpts, side))
            anchor = (int(o.center[0]), int(o.center[1])) if o.seen_now else (hx, hy)
            cv2.line(img, (hx, hy), anchor, color, 3, cv2.LINE_AA)
            cv2.circle(img, (hx, hy), 10, color, -1)
    for o in objs:                                  # 못 찾았지만 기억으로 그린 윤곽(원칙 11): 점선
        if o.view and not o.seen_now and not o.gone:
            p = np.array(o.view, np.int32)
            for i in range(len(p)):
                if i % 2 == 0:
                    cv2.line(img, tuple(p[i]), tuple(p[(i + 1) % len(p)]), WHITE, 2, cv2.LINE_AA)
    for o, color in hidden if kpts else []:
        hx, hy = map(int, hand_center(kpts, o.held_by))
        for a in range(0, 360, 30):
            cv2.ellipse(img, (hx, hy), (60, 60), 0, a, a + 15, color, 4)
        text(img, f"{o.name} (hidden in hand)", (hx - 60, hy - 75), color)
    if mem is not None:
        draw_map(img, mem, objs, box, px)
    # 5) 왼쪽 위 시각, 오른쪽 아래 올라온 키워드 줄(12-09: 큰 «지금 이어지는 키워드» 칸 대신)
    img[0:int(80 * w / 1280), 0:int(150 * w / 1280)] = (img[0:int(80 * w / 1280), 0:int(150 * w / 1280)] * 0.35).astype(np.uint8)   # 시각 뒤 어두운 바탕
    text(img, f"{t:.1f}s", (int(14 * w / 1280), int(56 * w / 1280)), WHITE, 1.2 * w / 1280)
    draw_feed(img, feed)
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--video", required=True, help="영상 이름(확장자 없이)")
    ap.add_argument("--videos", default=str(VIDEOS))
    ap.add_argument("--width", type=int, default=1280)
    ap.add_argument("--world", required=True, help="카메라 길 폴더(twin_pose.npz). 집 안 자리로 잇고 작은 도면을 그린다")
    a = ap.parse_args()
    out = Path(a.out)
    rows = {r["t"]: r for r in read_raw(out / "raw" / f"{a.video}.jsonl")}
    ts = sorted(rows)
    interval = round(ts[1] - ts[0], 3)
    mem = memory_for([rows[t] for t in ts], a.world)
    dst = out / "keywords-3d" / f"{a.video}-all.mp4"
    dst.parent.mkdir(parents=True, exist_ok=True)
    res = run(out / "raw" / f"{a.video}.jsonl", dst.parent, a.world)    # 키워드 줄은 keywords.py 결과 그대로
    box = map_box(np.load(Path(a.world) / "twin_pose.npz")["center"])
    writer, n, px = None, 0, None
    for t, frame in sample_frames(Path(a.videos) / f"{a.video}.mp4", interval):
        row = rows.get(t)
        if row is None:
            continue
        objs = mem.step(row)
        if px is None:   # 작은 도면이 사진 가로 4분의 1, 세로 40%를 넘지 않게
            (x0, y0), (x1, y1) = box
            px = int(min(frame.shape[1] / 4 / (x1 - x0), frame.shape[0] * 0.4 / (y1 - y0)))
        img = draw(frame, row, objs, feed_lines(res["events"], t), mem, box, px)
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
