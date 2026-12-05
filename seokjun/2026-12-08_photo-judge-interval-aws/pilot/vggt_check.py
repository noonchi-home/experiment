# 확인용: 맞춘 카메라 자세로 트윈 가구(바닥~윗면 세로선)를 실제 영상 사진 위에 그린다. 빗나가면 맞춤이 틀린 것.
import json, subprocess, sys
from pathlib import Path
import cv2, numpy as np
sys.path.insert(0, sys.argv[1])
import vggt_align as va
res, video, outdir = Path(sys.argv[2]), sys.argv[3], Path(sys.argv[4])
outdir.mkdir(parents=True, exist_ok=True)
cams = dict(np.load(res / "cams.npz")); dets = json.load(open(res / "dets.json", encoding="utf-8"))
R, t = cams["extrinsic"][:, :, :3], cams["extrinsic"][:, :, 3]
C = -np.einsum("sji,sj->si", R, t); fwd = R.transpose(0, 2, 1)[:, :, 2]
cloud = cams["cloud"].astype(float)
g, g0 = va.gravity(cams, cloud)
e1 = va.unit(fwd.mean(0) - (fwd.mean(0) @ g) * g); e2 = np.cross(g, e1)
h = cloud @ g; lo = h > np.percentile(h, 80); hist, ed = np.histogram(h[lo], 60); floor_h = (ed[hist.argmax()] + ed[hist.argmax() + 1]) / 2
cp = json.load(open(res / "camera_path.json", encoding="utf-8"))
# camera_path.json 의 맞은 짝으로 다시 풀기(같은 계산)
f, rp = va.rooms(); items = va.twin_items(); ext = np.ptp(np.c_[cloud @ e1, cloud @ e2], axis=0).max()
flip = -1 if cp["report"]["좌우 뒤집음"] else 1
to2d = lambda P: np.array([P @ e1, flip * (P @ e2)])
cl = va.clusters(dets, to2d, 0.05 * ext); b = va.fit(cl, items, np.array([to2d(c) for c in C]), rp)
_, s, Rm, T, pairs, _ = b
s, Rm, T = va.similarity(np.array([c["xy"] for c, _, _ in pairs]), np.array([tw["xy"] for _, tw, _ in pairs]))
for c in cl:
    p = s * Rm @ c["xy"] + T
    near = min(items, key=lambda it: np.linalg.norm(it["xy"] - p))
    print(c["cls"], c["n"], "도면 자리", p.round(2), "가장 가까운 트윈", near["label"], round(float(np.linalg.norm(near["xy"] - p)), 2), "m")
def to_world(xy, height):
    ab = Rm.T @ (np.array(xy) - T) / s; ab[1] *= flip
    return ab[0] * e1 + ab[1] * e2 + (floor_h - height / s) * g
HT = {"dining_table": 0.75, "dining_chair": 0.45, "armchair": 0.7, "sofa": 0.7, "fridge": 1.8, "sink_counter": 0.9, "tv": 1.0, "coffee_table": 0.4}
W, H = cams["size"]; K = cams["intrinsic"]
picks = [int(x) for x in sys.argv[5].split(",")]
for i in picks:
    ts = float(cams["t"][i])
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{ts:.3f}", "-i", video, "-frames:v", "1", str(outdir / "f.png")], check=True)
    img = cv2.imdecode(np.fromfile(str(outdir / "f.png"), np.uint8), 1); sx, sy = img.shape[1] / W, img.shape[0] / H
    for it in items:
        if it["type"] not in HT: continue
        pts = []
        for hh in (0.0, HT[it["type"]]):
            Pc = R[i] @ to_world(it["xy"], hh) + t[i]
            if Pc[2] <= 0.1: break
            u = K[i] @ Pc; pts.append((int(u[0] / u[2] * sx), int(u[1] / u[2] * sy)))
        if len(pts) == 2 and -200 < pts[1][0] < img.shape[1] + 200:
            cv2.line(img, pts[0], pts[1], (0, 255, 0), 4); cv2.circle(img, pts[1], 9, (0, 255, 0), -1)
            cv2.putText(img, it["type"], (pts[1][0] + 8, pts[1][1] - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 0, 0), 5)
            cv2.putText(img, it["type"], (pts[1][0] + 8, pts[1][1] - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 255, 0), 2)
    cv2.putText(img, f"{ts/1.5:.1f}s", (20, 50), cv2.FONT_HERSHEY_SIMPLEX, 1.5, (0, 0, 255), 4)
    cv2.imencode(".jpg", cv2.resize(img, (640, 360)))[1].tofile(str(outdir / f"check_{i:03d}.jpg"))
