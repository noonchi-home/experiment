# 확인용: 식탁 위 컵·병이 가만히 있는 동안 사진마다 구한 도면 자리가 얼마나 흔들리나(같은 물건 잇기에 필요한 것)
import json, sys
from pathlib import Path
import numpy as np
sys.path.insert(0, sys.argv[1]); import vggt_align as va
res = Path(sys.argv[2])
cams = dict(np.load(res / "cams.npz")); dets = json.load(open(res / "dets.json", encoding="utf-8"))
R, t = cams["extrinsic"][:, :, :3], cams["extrinsic"][:, :, 3]
C = -np.einsum("sji,sj->si", R, t); fwd = R.transpose(0, 2, 1)[:, :, 2]; cloud = cams["cloud"].astype(float)
g, _ = va.gravity(cams, cloud); e1 = va.unit(fwd.mean(0) - (fwd.mean(0) @ g) * g); e2 = np.cross(g, e1)
cp = json.load(open(res / "camera_path.json", encoding="utf-8")); flip = -1 if cp["report"]["좌우 뒤집음"] else 1
to2d = lambda P: np.array([P @ e1, flip * (P @ e2)])
f, rp = va.rooms(); items = va.twin_items(); ext = np.ptp(np.c_[cloud @ e1, cloud @ e2], axis=0).max()
cl = va.clusters(dets, to2d, 0.05 * ext); _, s, Rm, T, pairs, _ = va.fit(cl, items, np.array([to2d(c) for c in C]), rp)
s, Rm, T = va.similarity(np.array([c["xy"] for c, _, _ in pairs]), np.array([tw["xy"] for _, tw, _ in pairs]))
table = [it for it in items if it["type"] == "dining_table"][0]["xy"]
for cls in ("cup", "bottle"):
    rows = [(r["t"] / 1.5, s * Rm @ to2d(np.array(d["center"])) + T) for r in dets["rows"] for d in r["dets"] if d["cls"] == cls]
    print(f"== {cls} {len(rows)}개")
    for tt, p in rows: print(f"{tt:5.1f}초 {p.round(2)} 식탁 가운데에서 {np.round(p - table, 2)}")
