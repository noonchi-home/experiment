"""영상만으로 카메라 길 구하기 2단계(이 PC): VGGT 카메라 길(영상 자기 좌표)을 트윈 도면(미터)에 맞춘다.

    python vggt_align.py --res <cams.npz·dets.json 폴더> --slow 1.5
    (원래 빠르기 영상은 --slow 1, 영상 가운데부터 자른 토막은 --offset <원래 영상에서 토막 시작 초>)

1) 바닥 방향: 카메라 «아래» 방향 평균 → 점 구름의 수평 면(바닥·식탁 윗면)으로 다듬음.
2) 가구 자리: YOLO 가구 윤곽 안 점들의 3D 가운데를 바닥에 내려 같은 종류끼리 모음(3번 넘게 본 것만).
3) 트윈 가구와 짝짓기: 두 묶음 × 트윈 후보 짝마다 크기·회전·이동을 풀고, 다른 묶음이 같은 종류 트윈 가구 0.6m 안에
   많이 떨어지고 카메라가 방 안에 있는 것을 고름(좌우 뒤집힘 둘 다 시험). 맞은 짝으로 다시 풂.
결과: camera_path.png(도면 위 카메라 길), camera_path.json(사진마다 트윈 자리·높이·방향), 맞춤 보고.
"""
import argparse
import itertools
import json
from pathlib import Path

import matplotlib
import numpy as np

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.path import Path as MPath  # noqa: E402

ROOT = Path(__file__).resolve().parents[4]
HOME = ROOT / "twin/data/homes/mokryeon_180b"
CANDS = {"dining table": ["dining_table", "coffee_table"], "chair": ["dining_chair", "armchair"],
         "couch": ["sofa", "armchair"], "refrigerator": ["fridge", "kimchi_fridge", "freezer"],
         "sink": ["sink_counter"], "tv": ["tv"]}
MIN_SEEN = 3          # 묶음이 되려면 몇 장에서 보여야 하나
INLIER_M = 0.6        # 트윈 가구와 이 안이면 맞음
PLANE_DEG = 20        # 수평 면 찾기: 카메라 아래 방향과 이 각도 안


def unit(v):
    return v / np.linalg.norm(v)


def twin_items():
    items = []
    for i in json.load(open(HOME / "placement.json", encoding="utf-8"))["items"]:
        items.append({"type": i["type"], "label": i["label"], "xy": np.array(i["position"], float)})
    for i in json.load(open(HOME / "drawn_fixtures.json", encoding="utf-8"))["items"]:
        if i["kind"] == "sink_counter":
            items.append({"type": "sink_counter", "label": "주방·식당 싱크대", "xy": np.array(i["position"], float)})
    return items


def gravity(cams, cloud):
    R = cams["extrinsic"][:, :, :3]
    g0 = unit(R.transpose(0, 2, 1)[:, :, 1].mean(0))       # 카메라 y축(아래) 평균
    rng = np.random.default_rng(0)
    P = cloud[rng.choice(len(cloud), min(60000, len(cloud)), replace=False)]
    scale = np.percentile(np.linalg.norm(P - np.median(P, 0), axis=1), 50)
    tol = 0.01 * scale
    best = (0, g0)
    for _ in range(3000):
        a, b, c = P[rng.choice(len(P), 3, replace=False)]
        n = np.cross(b - a, c - a)
        if np.linalg.norm(n) < 1e-9:
            continue
        n = unit(n)
        if n @ g0 < 0:
            n = -n
        if np.degrees(np.arccos(np.clip(n @ g0, -1, 1))) > PLANE_DEG:
            continue
        k = int((np.abs((P - a) @ n) < tol).sum())
        if k > best[0]:
            best = (k, n)
    return best[1], g0


def clusters(dets, to2d, radius):
    by = {}
    for r in dets["rows"]:
        for d in r["dets"]:
            if d["cls"] in CANDS:
                by.setdefault(d["cls"], []).append(to2d(np.array(d["center"])))
    out = []
    for cls, pts in by.items():
        pts = np.array(pts)
        left = np.ones(len(pts), bool)
        while left.any():
            seed = np.median(pts[left], 0)
            for _ in range(5):
                near = left & (np.linalg.norm(pts - seed, axis=1) < radius)
                if not near.any():
                    break
                seed = np.median(pts[near], 0)
            near = left & (np.linalg.norm(pts - seed, axis=1) < radius)
            if not near.any():
                near = left & (np.arange(len(pts)) == np.flatnonzero(left)[0])
            if near.sum() >= MIN_SEEN:
                out.append({"cls": cls, "xy": seed, "n": int(near.sum())})
            left &= ~near
    return out


def similarity(src, dst):
    """2D 크기·회전·이동(Umeyama). dst ≈ s R src + T"""
    ms, md = src.mean(0), dst.mean(0)
    A, B = src - ms, dst - md
    U, S, Vt = np.linalg.svd(B.T @ A)
    D = np.eye(2)
    D[1, 1] = np.sign(np.linalg.det(U @ Vt))
    R = U @ D @ Vt
    s = (S * np.diag(D)).sum() / (A ** 2).sum()
    return s, R, md - s * R @ ms


def rooms():
    f = json.load(open(HOME / "floorplan.json", encoding="utf-8"))
    return f, [MPath(r["polygon"]) for r in f["rooms"]]


def fit(cl, items, cams2d, room_paths):
    best = None
    for (i, a), (j, b) in itertools.combinations(enumerate(cl), 2):
        if np.linalg.norm(a["xy"] - b["xy"]) < 1e-6:
            continue
        for ta in [t for t in items if t["type"] in CANDS[a["cls"]]]:
            for tb in [t for t in items if t["type"] in CANDS[b["cls"]] and t is not ta]:
                s, R, T = similarity(np.array([a["xy"], b["xy"]]), np.array([ta["xy"], tb["xy"]]))
                if not (0.05 < s < 100):
                    continue
                pairs, score, used = [], 0.0, set()
                for c in sorted(cl, key=lambda c: -c["n"]):
                    p = s * R @ c["xy"] + T
                    opts = [(np.linalg.norm(t["xy"] - p), k) for k, t in enumerate(items)
                            if t["type"] in CANDS[c["cls"]] and k not in used]
                    if opts:
                        dist, k = min(opts)
                        if dist < INLIER_M:
                            used.add(k)
                            pairs.append((c, items[k], dist))
                            score += c["n"]
                cam = (s * (R @ cams2d.T)).T + T
                inside = np.mean([any(rp.contains_point(q) for rp in room_paths) for q in cam])
                total = score * inside
                if best is None or total > best[0]:
                    best = (total, s, R, T, pairs, inside)
    return best


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--res", required=True)
    ap.add_argument("--slow", type=float, default=1.5, help="영상을 몇 배 느리게 만든 것인가(원래 영상 초로 바꿀 때)")
    ap.add_argument("--offset", type=float, default=0.0, help="토막이 원래 영상 몇 초에서 시작하나(원래 영상 초로 바꿀 때 더함)")
    a = ap.parse_args()
    res = Path(a.res)
    cams = dict(np.load(res / "cams.npz"))
    dets = json.load(open(res / "dets.json", encoding="utf-8"))
    R, t = cams["extrinsic"][:, :, :3], cams["extrinsic"][:, :, 3]
    C = -np.einsum("sji,sj->si", R, t)                          # 카메라 자리(세계)
    fwd = R.transpose(0, 2, 1)[:, :, 2]                          # 카메라 앞 방향(세계)
    cloud = cams["cloud"].astype(float)
    g, g0 = gravity(cams, cloud)
    e1 = unit(fwd.mean(0) - (fwd.mean(0) @ g) * g)
    e2 = np.cross(g, e1)
    h = cloud @ g
    lo = h > np.percentile(h, 80)                                 # 아래쪽 20% 점에서 바닥 높이(가장 많은 높이)
    hist, edges = np.histogram(h[lo], 60)
    floor_h = (edges[hist.argmax()] + edges[hist.argmax() + 1]) / 2
    cam_h = floor_h - C @ g                                       # 영상 단위 카메라 높이
    f, room_paths = rooms()
    items = twin_items()
    extent = np.ptp(np.c_[cloud @ e1, cloud @ e2], axis=0).max()

    best = None
    for flip in (1, -1):
        to2d = lambda P, fl=flip: np.array([P @ e1, fl * (P @ e2)])
        cl = clusters(dets, to2d, 0.05 * extent)
        cams2d = np.array([to2d(c) for c in C])
        b = fit(cl, items, cams2d, room_paths)
        if b and (best is None or b[0] > best[0][0]):
            best = (b, flip, cl, cams2d)
    (total, s, Rm, T, pairs, inside), flip, cl, cams2d = best
    if len(pairs) >= 3:                                           # 맞은 짝 모두로 다시 풂
        s, Rm, T = similarity(np.array([c["xy"] for c, _, _ in pairs]), np.array([t["xy"] for _, t, _ in pairs]))
    # 바닥 높이 다시: 아래쪽 점 묶음은 바닥이 아니라 식탁 윗면을 잡을 수 있다(1차: 카메라 0.70m < 식탁 0.75m).
    # 트윈과 짝지은 식탁 묶음의 점(윗면) 높이 + 트윈 식탁 높이를 바닥으로 쓴다.
    floor_points = floor_h
    tab = [c for c, tw, _ in pairs if tw["type"] == "dining_table"]
    if tab:
        to2d_ = lambda P: np.array([P @ e1, flip * (P @ e2)])
        top = [np.array(d["center"]) @ g for r in dets["rows"] for d in r["dets"] if d["cls"] == "dining table"
               and np.linalg.norm(to2d_(np.array(d["center"])) - tab[0]["xy"]) < 0.05 * extent]
        table_h = json.load(open(HOME / "catalog/dining_table.json", encoding="utf-8"))["height"]
        floor_h = float(np.median(top)) + table_h / s
        cam_h = floor_h - C @ g
    to2d = lambda P: np.array([P @ e1, flip * (P @ e2)])
    W = lambda p: s * Rm @ p + T
    cam = np.array([W(p) for p in cams2d])
    head = np.array([W(to2d(C[i] + fwd[i])) - cam[i] for i in range(len(C))])
    yaw = np.degrees(np.arctan2(head[:, 1], head[:, 0]))
    resid = [(c["cls"], tw["label"], c["n"], float(np.linalg.norm(W(c["xy"]) - tw["xy"]))) for c, tw, _ in pairs]
    height = s * cam_h
    tt = cams["t"] / a.slow + a.offset

    rep = {"사진 수": int(len(C)), "원래 영상 초": [round(float(tt[0]), 2), round(float(tt[-1]), 2)],
           "좌우 뒤집음": flip == -1, "축척(영상 단위→m)": round(float(s), 3),
           "카메라 높이 m(중간값, 5~95%)": [round(float(np.median(height)), 2), round(float(np.percentile(height, 5)), 2),
                                    round(float(np.percentile(height, 95)), 2)],
           "카메라가 방 안인 사진 비율": round(float(np.mean([any(rp.contains_point(q) for rp in room_paths) for q in cam])), 3),
           "바닥 높이(식탁 기준 - 아래쪽 점 기준) m": round(float((floor_h - floor_points) * s), 2),
           "바닥 방향 다듬기 각도": round(float(np.degrees(np.arccos(np.clip(g @ g0, -1, 1)))), 1),
           "가구 묶음": [{"종류": c["cls"], "본 장수": c["n"]} for c in cl],
           "맞은 짝": [{"YOLO": a_, "트윈": b_, "본 장수": n_, "어긋남 m": round(d_, 2)} for a_, b_, n_, d_ in resid]}
    (res / "camera_path.json").write_text(json.dumps(
        {"report": rep, "frames": [{"t": round(float(tt[i]), 2), "xy": cam[i].round(3).tolist(),
                                    "height": round(float(height[i]), 2), "yaw_deg": round(float(yaw[i]), 1)}
                                   for i in range(len(C))]}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(rep, ensure_ascii=False, indent=1))

    # 사진마다 카메라(world3d.py가 읽음): 집 안 자리 (x, y, 높이)와 카메라 오른쪽·아래·앞 축을 집 좌표로(열, 길이 = 축척)
    def vec(v):
        return np.r_[s * Rm @ np.array([v @ e1, flip * (v @ e2)]), -s * (v @ g)]
    axes = np.stack([np.stack([vec(R[i].T[:, k]) for k in range(3)], 1) for i in range(len(C))])
    np.savez(res / "twin_pose.npz", t=tt, center=np.c_[cam, height], axes=axes, intrinsic=cams["intrinsic"], size=cams["size"])

    # 그림
    plt.rcParams["font.family"] = "Malgun Gothic"
    fig, ax = plt.subplots(figsize=(13, 11))
    hc = (floor_h - cloud @ g) * s
    band = (hc > 0.3) & (hc < 2.0)                                # 바닥·천장 뺀 점 = 벽·가구
    pc = np.array([W(to2d(p)) for p in cloud[band][::6]])
    ax.scatter(pc[:, 0], pc[:, 1], s=0.3, c="#bbbbbb", label="영상 점 구름(높이 0.3~2m, 도면에 맞춘 것)")
    for w in f["walls"]:
        ax.plot([w["a"][0], w["b"][0]], [w["a"][1], w["b"][1]], "k-", lw=2.5)
    for r in f["rooms"]:
        c = np.mean(r["polygon"], 0)
        ax.text(c[0], c[1], r["label"], color="#888", ha="center", fontsize=9, clip_on=True)
    for it in items:
        if any(it["type"] in v for v in CANDS.values()):
            ax.plot(*it["xy"], "s", color="#2a7", ms=7)
            ax.text(it["xy"][0] + 0.1, it["xy"][1] + 0.1, it["label"].split(" ", 1)[-1], color="#2a7", fontsize=8, clip_on=True)
    for c in cl:
        p = W(c["xy"])
        ax.plot(*p, "x", color="#d33", ms=9, mew=2)
    for c, tw, _ in pairs:
        p = W(c["xy"])
        ax.plot([p[0], tw["xy"][0]], [p[1], tw["xy"][1]], "r:", lw=1)
    sc = ax.scatter(cam[:, 0], cam[:, 1], c=tt, cmap="viridis", s=18, zorder=5)
    ax.plot(cam[:, 0], cam[:, 1], "-", color="#446", lw=1, zorder=4)
    for i in range(0, len(cam), 4):
        d = unit(head[i]) * 0.5
        ax.annotate("", cam[i] + d, cam[i], arrowprops=dict(arrowstyle="->", color="#a40", lw=1.2), zorder=6)
        ax.text(cam[i][0], cam[i][1] - 0.18, f"{tt[i]:.0f}초", fontsize=7, color="#a40", zorder=6)
    fig.colorbar(sc, ax=ax, label="원래 영상 초")
    ax.set_aspect("equal")
    shown = np.vstack([cam] + [tw["xy"] for _, tw, _ in pairs])
    lo_, hi_ = shown.min(0) - 1.5, shown.max(0) + 1.5
    ax.set_xlim(lo_[0], hi_[0])
    ax.set_ylim(hi_[1], lo_[1])
    ax.set_title(f"{res.name} 카메라 길 (VGGT → 트윈 도면). 점=카메라, 화살표=보는 쪽, 빨간 X=YOLO 가구, 초록 네모=트윈 가구\n"
                 f"카메라 높이 중간값 {np.median(height):.2f}m · 맞은 가구 {len(pairs)}개")
    ax.legend(loc="lower right", markerscale=10)
    fig.tight_layout()
    fig.savefig(res / "camera_path.png", dpi=110)
    print(res / "camera_path.png")


if __name__ == "__main__":
    main()
