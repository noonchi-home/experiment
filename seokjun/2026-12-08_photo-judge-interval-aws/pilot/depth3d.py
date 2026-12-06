"""VGGT 깊이 지도 파일(depth.npz): 사진마다 «카메라에서 몇 m인지»와 그 확신. vggt_cam.py가 저장한다(12-06).

깊이 지도는 VGGT 그림 크기(cams.npz의 size)이고, 카메라는 cams.npz의 같은 순서 장과 짝이다.
"""
import numpy as np


def save_depth(path, t, frame, depth, conf):
    """depth: (장, 높이, 폭[, 1]), conf: (장, 높이, 폭). 16비트로 줄여 압축 저장."""
    depth = np.asarray(depth)
    if depth.ndim == 4:
        depth = depth[..., 0]
    np.savez_compressed(path, t=np.asarray(t, float), frame=np.asarray(frame, int),
                        depth=depth.astype(np.float16), conf=np.asarray(conf).astype(np.float16))


def load_depth(path):
    z = np.load(path)
    return {k: z[k] for k in ("t", "frame", "depth", "conf")}
