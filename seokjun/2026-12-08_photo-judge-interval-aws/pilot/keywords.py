"""모델 결과(raw/*.jsonl) → 물건 이름 잇기 → 사진마다 키워드 → 5장 규칙으로 start·end 줄 (plan-keyword-rules.md 작업 4).

    python keywords.py --out ../../../../runtime/pilot-out/gpu-2차/out2/tracktrack

판정(마심 등)은 하지 않는다. 줄 형식은 판단 글(src/brain/keyword/text.ts)과 같은 {주어}{관계}{대상}.
"""
import argparse
import json
from pathlib import Path

import numpy as np

from common import FURNITURE, INOUT_THR, KPT_THR, OBJECTS, OUT, lips, mouth_center, poly_dist, read_raw
from keywords_rules import END_N, START_N
from body import trunk
from motion import Carry, height_lines
from objects import Memory, merge_dets


def word(cls):
    return cls.replace(" ", "_")


def line(a, rel, b=None):
    return f"{{{a}}}{{{rel}}}" + (f"{{{b}}}" if b else "")


def eyes_seen(kpts):
    """두 눈(RTMW 1·2번)이 모두 KPT_THR 이상."""
    return kpts is not None and all(kpts[i][2] >= KPT_THR for i in (1, 2))


def photo_atoms(row, objs):
    """이번 사진의 키워드 묶음."""
    kpts, out = row["kpts"], set()
    dets = merge_dets(row)
    if not any(d["cls"] == "person" for d in dets):
        out.add(line("person", "not_visible"))       # 사람 감지 없음(5장 이어지면 줄)
    mc = mouth_center(kpts)
    for o in objs:
        if o.gone:
            continue
        if o.held_by:                        # 손이 닿아 있으면 잡고 있음(식탁 위든 공중이든, 12-06 결정)
            out.add(line("person", "holding", o.name))
        if o.placed:
            out.add(line(o.name, "placed_on", word(o.placed)))
        # 물건 윤곽은 이번 사진 윤곽(view)만 본다: YOLO가 못 찾아도 기억으로 그린 자리(12-07)
        if mc and o.held_by and o.view and any(poly_dist(o.view, x, y) >= 0 for x, y in lips(kpts)):
            out.add(line("person", "mouth_on", o.name))   # 잡은 물건 윤곽 안에 입술 점(닿음, 12-07 3회차; 전 12-06 입 가운데)
    g = row.get("gaze")
    if g and g["inout"] >= INOUT_THR:
        # 두 눈이 안 보이면(뒤돌아 있음) 머리 방향으로 대충 본 것: 가구만(12-06)
        named = [(o.view, o.name) for o in objs if o.view and not o.gone] if eyes_seen(kpts) else []
        named += [(d["poly"], word(d["cls"])) for d in dets if d["cls"] in FURNITURE]
        for poly, name in named:
            if poly_dist(poly, g["x"], g["y"]) >= 0:
                out.add(line("person", "looking_at", name))
    return out


def gaze_unknown(row, objs, on):
    """켜진 바라봄 줄 중 이번 사진에서 «모름»인 것(12-04 «시선 사진 밖 = 모름» (12-08)).
    시선 결과가 없거나 화면 안 확신이 INOUT_THR 미만이면 전부, 두 눈이 안 보이면(가구만 판단) 물건 바라봄."""
    looks = {a for a in on if a.startswith("{person}{looking_at}{")}
    g = row.get("gaze")
    if not g or g["inout"] < INOUT_THR:
        return looks
    if not eyes_seen(row["kpts"]):
        names = {o.name for o in objs}
        return {a for a in looks if a[len("{person}{looking_at}{"):-1] in names}
    return set()


PLACE_HIDE_M = 0.5   # 자리 앞 이만큼(m) 더 가까운 깊이가 있으면 가려짐(벽·문틀). 12-08 정한 값, 실험 안 함
PLACE_EDGE = 0.0     # 사진 가장자리(폭·높이의 이 몫 안)를 안 보이는 곳으로 칠 몫. 0.1로 해 보니 kw-s3 105초 걸어 나감까지 모름이 돼 0(12-08)


def place_seen(cam, depth_px, q, margin=PLACE_HIDE_M, edge=PLACE_EDGE):
    """집 안 자리 q가 이번 사진에 보이나: 사진 안이고 그 픽셀 깊이가 자리보다 margin 넘게 가깝지 않음(가림 없음).
    depth_px(u, v): 그 픽셀의 깊이(m) 또는 None(모르면 가림 없음으로 본다)."""
    p = cam.project(q)
    if p is None or not (edge * cam.w <= p[0] < (1 - edge) * cam.w and edge * cam.h <= p[1] < (1 - edge) * cam.h):
        return False
    d = depth_px(*p)
    return d is None or d >= cam.depth(q) - margin


def person_keep(on, atoms, seen):
    """사람이 안 보이는 사진: 마지막 자리가 보이면(seen) 그대로(«안 보임»을 세고 사람 줄은 끝을 셈),
    안 보이면 카메라가 다른 곳을 비춘 것 = 모름 — 켜진 사람 줄은 끝 세기에서 빼고, 새 «안 보임»은 안 쓴다(12-08).
    이미 켜진 «안 보임»은 그대로 이어 센다(사람이 잘못 잡힌 한 장들이 끝 세기에 쌓이지 않게)."""
    nv = line("person", "not_visible")
    if seen:
        return set(), atoms
    return {a for a in on if a.startswith("{person}") and a != nv}, atoms if nv in on else atoms - {nv}


class Debounce:
    """START_N장 이어지면 start(시각 = 이어진 첫 장), END_N장 안 나오면 end(시각 = 안 나온 첫 장).
    since: 물건 기억이 이미 5장을 기다려 정한 상태(잡음)는 그 시작 시각을 준다.
    keep: 이번 사진에서 «모름»인 켜진 줄 — 안 나온 장으로 세지 않는다(끝 세기를 멈춤)."""

    def __init__(self, start_n=START_N, end_n=END_N):
        self.start_n, self.end_n = start_n, end_n
        self.on, self.run, self.miss = {}, {}, {}

    def step(self, t, atoms, since=None, keep=frozenset()):
        ev = []
        for a in sorted(atoms):
            self.miss.pop(a, None)
            if a in self.on:
                continue
            n, t0 = self.run.get(a, (0, t))
            if n + 1 >= self.start_n:
                t0 = (since or {}).get(a, t0)
                self.on[a] = t0
                self.run.pop(a, None)
                ev.append((t0, "start", a))
            else:
                self.run[a] = (n + 1, t0)
        for a in [a for a in self.run if a not in atoms]:
            del self.run[a]
        for a in [a for a in self.on if a not in atoms and a not in keep]:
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
    """world: 카메라 길 폴더(twin_pose.npz, 있으면 depth.npz). 집 안 자리로 물건을 잇는다(objects.Memory)."""
    from depth3d import Depth
    from world3d import World
    w, h = rows[0]["w"], rows[0]["h"]
    depth = Depth(world, w, h) if (Path(world) / "depth.npz").exists() else None
    return Memory(OBJECTS, World(world, w, h), depth)


def body_for(mem):
    """자세(body.Body). 앉은 가구는 카메라에서 엉덩이 쪽으로 그은 직선으로 찾는다."""
    from body import Body

    def ray(t, pts):
        cam = mem.world.at(t)
        return None if cam is None else cam.ray(*np.mean(np.asarray(pts, float), 0))
    return Body(mem.world.seats, mem.world.margin, ray)


def run(raw_path, out_dir, world, camera_view=False):
    rows = read_raw(raw_path)
    mem, deb, ev = memory_for(rows, world), Debounce(), []
    body = body_for(mem)
    carry = Carry(mem.world.margin) if mem.depth is not None else None
    objs, heights, place = [], {}, None   # place: 사람이 마지막으로 보인 집 안 자리(몸통 점 깊이)
    for row in rows:
        n = len(mem.renames)
        objs = mem.step(row)
        ev += [(t, "rename", line(a, "renamed_to", b)) for t, a, b in mem.renames[n:]]   # 판정 AI에 이름 바꿈을 알림(12-07 2회차)
        atoms = photo_atoms(row, objs) | body.step(row["t"], row["kpts"])
        if carry:
            pts = trunk(row["kpts"]) if row["kpts"] is not None else []
            atoms |= carry.step(objs, mem.depth.patch(row["t"], pts) if pts else None)
        since = {line("person", "holding", o.name): o.held_since for o in objs if o.held_by and o.held_since is not None}
        pkeep = set()
        if any(d["cls"] == "person" for d in merge_dets(row)):
            pts = trunk(row["kpts"]) if row["kpts"] is not None and mem.depth is not None else []
            q = mem.depth.patch(row["t"], pts) if pts else None
            place = q if q is not None else place
        elif camera_view and place is not None and mem.depth is not None and (cam := mem.world.at(row["t"])) is not None:
            seen = place_seen(cam, lambda u, v: mem.depth.at_pixel(row["t"], u, v), place)
            pkeep, atoms = person_keep(deb.on, atoms, seen)
        ev += deb.step(row["t"], atoms, since, gaze_unknown(row, objs, deb.on) | pkeep)
        for o in objs:
            if o.height is not None:
                heights.setdefault(o.name, []).append((row["t"], o.height))
    for t0, t1, a in height_lines(heights):          # 올라감·내려감: 0.5초 창이 5장 규칙을 대신함
        ev += [(t0, "start", a), (t1, "end", a)]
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
    ap.add_argument("--world", required=True, help="카메라 길 폴더(twin_pose.npz). 집 안 자리로 잇고 keywords-3d/ 에 쓴다")
    ap.add_argument("--camera-view", action="store_true", help="사람이 안 보일 때 마지막 자리가 사진에 없으면 모름(12-08, 기본 끔: 결정 전)")
    a = ap.parse_args()
    out = Path(a.out)
    dst = out / "keywords-3d"
    for raw in sorted((out / "raw").glob("*.jsonl")):
        res = run(raw, dst, a.world, a.camera_view)
        print(f"== {res['video']} (사진 {res['photos']}장) 물건: {', '.join(o['name'] for o in res['objects'])}")
        print((dst / f"{res['video']}.txt").read_text(encoding="utf-8"))


if __name__ == "__main__":
    main()
