"""영상만으로 카메라 길 구하기 1단계(서버, GPU): VGGT로 사진마다 카메라 자세·깊이, YOLO로 가구 자리.

    python vggt_cam.py --video kw-water2-slow15.mp4 --every 0.75 --out out-vggt

결과(영상 자기 좌표, 축척 모름):
- cams.npz: t(영상 초), extrinsic(S,3,4 세계→카메라), intrinsic(S,3,3, 518 그림 기준), cloud(점 구름 일부, xyz·rgb)
- dets.json: 사진마다 가구·물건 감지 + 그 윤곽 안 점들의 3D 가운데(세계 좌표)
트윈에 맞추기는 이 PC의 vggt_align.py가 한다.
"""
import argparse
import json
import time
from pathlib import Path

import cv2
import numpy as np
import torch
from ultralytics import YOLO
from vggt.models.vggt import VGGT
from vggt.utils.geometry import unproject_depth_map_to_point_map
from vggt.utils.load_fn import load_and_preprocess_images
from vggt.utils.pose_enc import pose_encoding_to_extri_intri

from common import sample_frames_n
from depth3d import save_depth

KEEP = {"dining table", "chair", "couch", "refrigerator", "sink", "tv", "oven", "microwave", "bed", "toilet",
        "bottle", "cup", "potted plant"}
YOLO_CONF = 0.3
CLOUD_N = 300_000


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--every", type=float, default=0.75, help="사진 간격(영상 초)")
    ap.add_argument("--out", required=True)
    ap.add_argument("--yolo", default="yolo26l-seg.pt")
    a = ap.parse_args()
    out = Path(a.out)
    (out / "frames").mkdir(parents=True, exist_ok=True)

    ts, nums, paths = [], [], []
    for t, num, img in sample_frames_n(a.video, a.every):   # 모델과 같은 함수로 같은 장을 고른다(12-06)
        p = out / "frames" / f"{len(ts):04d}.jpg"
        cv2.imwrite(str(p), img)
        ts.append(t)
        nums.append(num)
        paths.append(str(p))
    H0, W0 = img.shape[:2]
    print(f"사진 {len(ts)}장 ({W0}x{H0})")

    dev = "cuda"
    t0 = time.time()
    model = VGGT.from_pretrained("facebook/VGGT-1B").to(dev).eval()
    print(f"VGGT 불러오기 {time.time() - t0:.0f}초")
    images = load_and_preprocess_images(paths).to(dev)
    S, _, H, W = images.shape
    torch.cuda.reset_peak_memory_stats()
    t0 = time.time()
    with torch.no_grad(), torch.autocast("cuda", dtype=torch.bfloat16):
        tokens, ps_idx = model.aggregator(images[None])
        pose_enc = model.camera_head(tokens)[-1]
        extr, intr = pose_encoding_to_extri_intri(pose_enc, images.shape[-2:])
        depth, dconf = model.depth_head(tokens, images[None], ps_idx)
    extr, intr = extr[0].float().cpu().numpy(), intr[0].float().cpu().numpy()
    depth, dconf = depth[0].float().cpu().numpy(), dconf[0].float().cpu().numpy()
    print(f"VGGT {time.time() - t0:.1f}초, GPU 최고 {torch.cuda.max_memory_allocated() / 2**20:.0f}MB, 그림 {W}x{H}")
    save_depth(out / "depth.npz", ts, nums, depth, dconf)   # 사진마다 깊이·확신(0.1초마다, 12-06)
    pts = unproject_depth_map_to_point_map(depth, extr, intr)  # (S,H,W,3) 세계 좌표
    conf = dconf.reshape(S, H, W)
    thr = float(np.median(conf))

    # 점 구름 일부(그리기용)
    rgb = (images.permute(0, 2, 3, 1).cpu().numpy() * 255).astype(np.uint8)
    good = conf > thr
    idx = np.flatnonzero(good.ravel())
    idx = np.random.default_rng(0).choice(idx, min(CLOUD_N, idx.size), replace=False)
    cloud = pts.reshape(-1, 3)[idx].astype(np.float32)
    cloud_rgb = rgb.reshape(-1, 3)[idx]
    np.savez_compressed(out / "cams.npz", t=np.array(ts), frame=np.array(nums), extrinsic=extr, intrinsic=intr, size=np.array([W, H]),
                        cloud=cloud, cloud_rgb=cloud_rgb, conf_median=thr)

    # YOLO 가구 → 윤곽 안 점의 3D 가운데
    yolo = YOLO(a.yolo)
    sx, sy = W / W0, H / H0
    rows = []
    for i, p in enumerate(paths):
        r = yolo.predict(p, conf=YOLO_CONF, verbose=False)[0]
        out_d = []
        if r.masks is None:
            rows.append({"i": i, "t": ts[i], "dets": out_d})
            continue
        for b, c, k, xy in zip(r.boxes.xyxy.cpu().numpy(), r.boxes.conf.cpu().numpy(), r.boxes.cls.cpu().numpy(), r.masks.xy):
            cls, c = r.names[int(k)], float(c)
            if cls not in KEEP or len(xy) < 3:
                continue
            m = np.zeros((H, W), np.uint8)
            cv2.fillPoly(m, [np.round(xy * [sx, sy]).astype(np.int32)], 1)
            sel = (m > 0) & (conf[i] > thr)
            if sel.sum() < 20:
                continue
            P = pts[i][sel]
            out_d.append({"cls": cls, "conf": round(c, 3), "box": [round(float(v), 1) for v in b],
                          "center": np.median(P, axis=0).round(4).tolist(), "n": int(sel.sum())})
        rows.append({"i": i, "t": ts[i], "dets": out_d})
    (out / "dets.json").write_text(json.dumps({"video": a.video, "every": a.every, "rows": rows}, ensure_ascii=False))
    print(f"감지 {sum(len(r['dets']) for r in rows)}개 저장")


if __name__ == "__main__":
    main()
