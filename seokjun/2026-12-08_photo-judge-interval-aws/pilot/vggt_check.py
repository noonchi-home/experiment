"""확인용: twin_pose.npz(vggt_align.py가 만들고 world3d.py가 쓰는 카메라 길)로 트윈 가구를 실제 영상 사진 위에 그린다.
초록 = 윗면 사각형과 가운데 세로선(바닥~윗면). 사진 속 가구와 빗나가면 맞춤이 틀린 것.

    python vggt_check.py <twin_pose.npz 폴더> <영상> <그림 폴더> <원래 영상 초,초,...> [토막이 원래 영상 몇 초에서 시작하나]
"""
import json
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

from world3d import HOME, World

TYPES = {"dining_table", "coffee_table", "dining_chair", "armchair", "sofa", "fridge", "sink_counter", "tv", "tv_stand"}


def twin_furniture(home=HOME):
    out = []
    for i in json.load(open(home / "placement.json", encoding="utf-8"))["items"]:
        if i["type"] in TYPES:
            c = json.load(open(home / "catalog" / f"{i['type']}.json", encoding="utf-8"))
            out.append((i["type"], np.array(i["position"], float), c["footprint"], i.get("facing_deg", 0.0), c["height"]))
    for i in json.load(open(home / "drawn_fixtures.json", encoding="utf-8"))["items"]:
        if i["kind"] in TYPES:
            out.append((i["kind"], np.array(i["position"], float), i["footprint"], i.get("facing_deg", 0.0), i["height"]))
    return out


def top_corners(xy, size, facing, h):
    a = np.radians(facing)
    dd, dw = np.array([np.cos(a), np.sin(a)]) * size[1] / 2, np.array([-np.sin(a), np.cos(a)]) * size[0] / 2
    return [np.r_[xy + sd * dd + sw * dw, h] for sd, sw in ((1, 1), (1, -1), (-1, -1), (-1, 1))]


def main():
    res, video, outdir = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
    times = [float(x) for x in sys.argv[4].split(",")]
    offset = float(sys.argv[5]) if len(sys.argv) > 5 else 0.0
    outdir.mkdir(parents=True, exist_ok=True)
    items, tiles, world = twin_furniture(), [], None
    for t in times:
        f = outdir / "f.png"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t - offset:.3f}", "-i", video, "-frames:v", "1", str(f)], check=True)
        img = cv2.imdecode(np.fromfile(str(f), np.uint8), 1)
        world = world or World(res, img.shape[1], img.shape[0])
        cam = world.at(t)
        for typ, xy, size, facing, h in items if cam else []:
            pts = [cam.project(q) for q in top_corners(xy, size, facing, h)]
            if all(p is not None for p in pts) and any(-300 < p[0] < img.shape[1] + 300 and -300 < p[1] < img.shape[0] + 300 for p in pts):
                cv2.polylines(img, [np.int32(pts)], True, (0, 255, 0), 3)
                a, b = cam.project(np.r_[xy, 0.0]), cam.project(np.r_[xy, h])
                if a and b:
                    cv2.line(img, np.int32(a), np.int32(b), (0, 255, 0), 2)
                    for col, w in (((0, 0, 0), 5), ((0, 255, 0), 2)):
                        cv2.putText(img, typ, (int(b[0]) + 8, int(b[1]) - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.9, col, w)
        cv2.putText(img, f"{t:.1f}s" + ("" if cam else " no camera"), (20, 50), cv2.FONT_HERSHEY_SIMPLEX, 1.5, (0, 0, 255), 4)
        tiles.append(cv2.resize(img, (640, 360)))
        f.unlink()
    while len(tiles) % 4:
        tiles.append(np.zeros_like(tiles[0]))
    sheet = np.vstack([np.hstack(tiles[i:i + 4]) for i in range(0, len(tiles), 4)])
    cv2.imencode(".jpg", sheet)[1].tofile(str(outdir / "check_sheet.jpg"))
    print(outdir / "check_sheet.jpg")


if __name__ == "__main__":
    main()
