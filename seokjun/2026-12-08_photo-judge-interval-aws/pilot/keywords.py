"""모델 결과(raw/*.jsonl) → 물건 이름 잇기 → 사진마다 키워드 → 5장 규칙으로 start·end 줄 (plan-keyword-rules.md 작업 4).

    python keywords.py --out ../../../../runtime/pilot-out/gpu-2차/out2/tracktrack

판정(마심 등)은 하지 않는다. 줄 형식은 판단 글(src/brain/keyword/text.ts)과 같은 {주어}{관계}{대상}.
"""
import argparse
import json
from pathlib import Path

import numpy as np

from common import FURNITURE, INOUT_THR, NEAR_FACE_RATIO, OBJECTS, OUT, mouth_center, poly_dist, read_raw
from hands import hand_center, hand_seen
from keywords_rules import END_N, MOUTH_HAND, START_N
from objects import Memory, merge_dets


def word(cls):
    return cls.replace(" ", "_")


def line(a, rel, b):
    return f"{{{a}}}{{{rel}}}{{{b}}}"


def photo_atoms(row, objs):
    """이번 사진의 키워드 묶음."""
    kpts, out = row["kpts"], set()
    mc = mouth_center(kpts)
    for o in objs:
        if o.gone:
            continue
        if o.held_by or o.touch_by:          # 손이 닿아 있으면 잡고 있음(만짐을 따로 두지 않음, 12-06 결정)
            out.add(line("person", "holding", o.name))
        if not o.held_by and o.surface:
            out.add(line(o.name, "placed_on", word(o.surface)))
        if mc:
            mx, my, fh = mc
            by_hand = o.held_by and hand_seen(kpts, o.held_by) and \
                float(np.hypot(*np.subtract(hand_center(kpts, o.held_by), (mx, my)))) <= MOUTH_HAND * fh
            by_poly = o.seen_now and poly_dist(o.poly, mx, my) >= -NEAR_FACE_RATIO * fh
            if by_hand or by_poly:
                out.add(line("person", "mouth_on", o.name))
    g = row.get("gaze")
    if g and g["inout"] >= INOUT_THR:
        named = [(o.poly, o.name) for o in objs if o.seen_now and not o.gone]
        named += [(d["poly"], word(d["cls"])) for d in merge_dets(row) if d["cls"] in FURNITURE]
        for poly, name in named:
            if poly_dist(poly, g["x"], g["y"]) >= 0:
                out.add(line("person", "looking_at", name))
    return out


class Debounce:
    """START_N장 이어지면 start(시각 = 이어진 첫 장), END_N장 안 나오면 end(시각 = 안 나온 첫 장)."""

    def __init__(self, start_n=START_N, end_n=END_N):
        self.start_n, self.end_n = start_n, end_n
        self.on, self.run, self.miss = {}, {}, {}

    def step(self, t, atoms):
        ev = []
        for a in sorted(atoms):
            self.miss.pop(a, None)
            if a in self.on:
                continue
            n, t0 = self.run.get(a, (0, t))
            if n + 1 >= self.start_n:
                self.on[a] = t0
                self.run.pop(a, None)
                ev.append((t0, "start", a))
            else:
                self.run[a] = (n + 1, t0)
        for a in [a for a in self.run if a not in atoms]:
            del self.run[a]
        for a in [a for a in self.on if a not in atoms]:
            n, t0 = self.miss.get(a, (0, t))
            if n + 1 >= self.end_n:
                del self.on[a]
                self.miss.pop(a, None)
                ev.append((t0, "end", a))
            else:
                self.miss[a] = (n + 1, t0)
        return ev

    def ongoing(self):
        return sorted((t0, a) for a, t0 in self.on.items())


def memory_for(rows, world):
    """world: 카메라 길 폴더(twin_pose.npz). 있으면 집 안 자리로 잇기(world3d.Memory3D), 없으면 화면 자리."""
    if not world:
        return Memory(OBJECTS, FURNITURE)
    from world3d import Memory3D, World
    return Memory3D(OBJECTS, FURNITURE, World(world, rows[0]["w"], rows[0]["h"]))


def run(raw_path, out_dir, world=None):
    rows = read_raw(raw_path)
    mem, deb, ev = memory_for(rows, world), Debounce(), []
    objs = []
    for row in rows:
        objs = mem.step(row)
        ev += deb.step(row["t"], photo_atoms(row, objs))
    ev.sort(key=lambda e: (e[0], e[1] != "end", e[2]))
    res = {"video": Path(raw_path).stem, "photos": len(rows),
           "objects": [{"name": o.name, "cls": o.cls, "votes": {k: round(v, 2) for k, v in o.votes.items()},
                        "first_seen": o.first_seen, "last_seen": o.last_seen, "gone_at": o.gone_at} for o in objs],
           "events": [{"t": t, "kind": k, "atom": a} for t, k, a in ev],
           "ongoing": [{"since": t, "atom": a} for t, a in deb.ongoing()]}
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    txt = [f"{t:5.1f}초 {k:5s} {a}" for t, k, a in ev] + [f"[ongoing] {a} since {t:.1f}초" for t, a in deb.ongoing()]
    (out_dir / f"{res['video']}.txt").write_text("\n".join(txt) + "\n", encoding="utf-8")
    (out_dir / f"{res['video']}.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(OUT), help="raw/ 가 있는 결과 폴더. keywords/ 에 쓴다")
    ap.add_argument("--world", default="", help="카메라 길 폴더(twin_pose.npz). 주면 집 안 자리로 잇고 keywords-3d/ 에 쓴다")
    a = ap.parse_args()
    out = Path(a.out)
    dst = out / ("keywords-3d" if a.world else "keywords")
    for raw in sorted((out / "raw").glob("*.jsonl")):
        res = run(raw, dst, a.world)
        print(f"== {res['video']} (사진 {res['photos']}장) 물건: {', '.join(o['name'] for o in res['objects'])}")
        print((dst / f"{res['video']}.txt").read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
