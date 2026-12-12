"""두 토막으로 나눠 돌린 VGGT 결과를 한 영상으로 잇는다: 앞 토막은 cut 초 전까지, 뒤 토막은 cut 초부터 (12-06).

    python vggt_join.py <앞 토막 폴더> <뒤 토막 폴더> <잇는 폴더> --cut 46.0 --offset 42.0 --frame-offset 1260

twin_pose.npz(vggt_align.py가 원래 영상 초로 씀)와 depth.npz(토막 초·토막 장 번호라 뒤 토막은 offset·frame-offset을 더함)를 잇는다.
camera_path.json에는 두 토막 맞춤 보고의 «맞은 짝»을 합쳐 적는다(넓힘 = 두 토막 짝을 합친 가운데 값 (12-06)).
"""
import argparse
import json
from pathlib import Path

import numpy as np

from depth3d import load_depth, save_depth


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("a"), ap.add_argument("b"), ap.add_argument("out")
    ap.add_argument("--cut", type=float, required=True, help="원래 영상 초. 앞 토막은 이 전까지, 뒤 토막은 이것부터")
    ap.add_argument("--offset", type=float, required=True, help="뒤 토막이 원래 영상 몇 초에서 시작하나")
    ap.add_argument("--frame-offset", type=int, required=True, help="뒤 토막 첫 장의 원래 영상 장 번호")
    x = ap.parse_args()
    a, b, out = Path(x.a), Path(x.b), Path(x.out)
    out.mkdir(parents=True, exist_ok=True)
    pa, pb = np.load(a / "twin_pose.npz"), np.load(b / "twin_pose.npz")
    ka, kb = pa["t"] < x.cut - 1e-6, pb["t"] >= x.cut - 1e-6
    assert np.array_equal(pa["size"], pb["size"])
    np.savez(out / "twin_pose.npz", t=np.r_[pa["t"][ka], pb["t"][kb]], center=np.r_[pa["center"][ka], pb["center"][kb]],
             axes=np.r_[pa["axes"][ka], pb["axes"][kb]], intrinsic=np.r_[pa["intrinsic"][ka], pb["intrinsic"][kb]], size=pa["size"])
    da, db = load_depth(a / "depth.npz"), load_depth(b / "depth.npz")
    tb = db["t"] + x.offset
    ja, jb = da["t"] < x.cut - 1e-6, tb >= x.cut - 1e-6
    save_depth(out / "depth.npz", np.r_[da["t"][ja], tb[jb]], np.r_[da["frame"][ja], db["frame"][jb] + x.frame_offset],
               np.r_[da["depth"][ja], db["depth"][jb]], np.r_[da["conf"][ja], db["conf"][jb]])
    pairs = [p for d in (a, b) for p in json.load(open(d / "camera_path.json", encoding="utf-8"))["report"]["맞은 짝"]]
    (out / "camera_path.json").write_text(json.dumps({"report": {"맞은 짝": pairs}}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"앞 토막 {int(ka.sum())}장 + 뒤 토막 {int(kb.sum())}장 → {out}")


if __name__ == "__main__":
    main()
