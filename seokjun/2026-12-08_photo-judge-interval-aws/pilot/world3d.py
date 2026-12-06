"""집 안 자리(트윈 3D)로 같은 물건 잇기 — 정오 World State 방식을 우리 YOLO 물건에.

카메라 길(twin_pose.npz, vggt_align.py가 만듦)이 있는 사진에서:
- 사진 점 → 집 안 자리: 물건 상자 바닥 가운데로 쏜 광선이 트윈 가구 윗면(사각형·높이)에 먼저 닿으면 그 면,
  아니면 바닥. 바닥이 카메라에서 FAR_FLOOR_M 넘게 멀면 자리 모름(정오 src/world/place.ts와 같은 생각).
- 같은 물건: RECENT_S초 안에 본 물건은 화면 자리 규칙 그대로(들어 올린 물건은 집 안 자리가 틀리므로).
  그보다 오래 안 본 물건은 같은 종류가 마지막 집 안 자리에서 MATCH_M 안(사라진 것 포함).
- 집 안 자리는 가구 윗면 위일 때만 기억한다(바닥 광선은 공중에 든 물건과 구분이 안 된다).
- 손에 든 물건이 공중(면 위 아님)에 보이는 동안은 손이 안 보이거나 손가락이 안 닿아 보여도 든 채(물건은 손으로만 움직인다).
  그래서 바닥에 내려놓은 물건은 내려놓음으로 못 잡는다(바닥 광선은 공중과 구분 안 됨).
- 놓음: 면 위에서 손가락 끝이 하나도 안 닿을 때, 또는 면 위에서 STILL_N장 가만히 있을 때(손이 감싸고 있으면 만짐).
  손이 안 보인 시간으로 놓지 않는다.
- 놓인 면은 트윈 가구로만 정한다(YOLO 가구 상자를 쓰지 않음).
- 자리 고정: 손이 닿은 적 없는(또는 손이 떨어진 뒤 새 자리를 정한) 물건은 집 안 자리·놓인 면을 다시 계산하지 않는다.
  카메라가 흔들려 계산 자리가 움직여도 물건은 안 움직인다(물건은 손으로만 움직인다).
- 사라짐: 마지막 집 안 자리가 지금 사진 안에 보이는데 GONE_S초 안 보일 때만. 카메라가 딴 데를 보면 기억만 한다.
- 놓인 면: 그 자리의 트윈 가구 종류(dining_table 등).
- 못 찾은 물건의 이번 사진 윤곽: 손에 안 든 물건은 집 안 자리를 지금 카메라로 다시 그림(사진 밖이면 없음, 카메라가
  다가간 만큼 크게). 든 물건은 손을 따라가고 손 앞 거리(깊이 지도)가 바뀐 만큼 크기를 바꿈.
카메라 자리를 모르는 사진, 자리 모름인 감지는 화면 자리 규칙(objects.Memory) 그대로.
"""
import json
from collections import namedtuple
from pathlib import Path

import cv2
import numpy as np

from hands import HAND_BASE, hand_seen, tips_on
from keywords_rules import (FAR_FLOOR_M, GONE_S, HAND_LOST_N, KEEP_S, MATCH_M, RECENT_S, STILL_M, STILL_N,
                            SURFACE_MARGIN_M, TIPS_MIN)
from objects import Memory

HOME = Path(__file__).resolve().parents[4] / "twin/data/homes/mokryeon_180b"
SURFACE_TYPES = {"dining_table", "coffee_table", "tv_stand", "dish_cabinet", "kitchen_cabinet", "induction_counter",
                 "storage_cabinet", "sink_counter", "counter"}
Spot = namedtuple("Spot", "xy height surface")


def load_surfaces(home=HOME):
    """물건이 놓일 수 있는 트윈 가구 윗면: 가운데·크기[폭, 깊이]·facing(깊이 방향, 0 = +x)·높이."""
    out = []
    for i in json.load(open(home / "placement.json", encoding="utf-8"))["items"]:
        if i["type"] in SURFACE_TYPES:
            c = json.load(open(home / "catalog" / f"{i['type']}.json", encoding="utf-8"))
            out.append({"type": i["type"], "label": i["label"], "center": np.array(i["position"], float),
                        "size": c["footprint"], "facing": i.get("facing_deg", 0.0), "height": c["height"]})
    for i in json.load(open(home / "drawn_fixtures.json", encoding="utf-8"))["items"]:
        if i["kind"] in SURFACE_TYPES:
            out.append({"type": i["kind"], "label": i["id"], "center": np.array(i["position"], float),
                        "size": i["footprint"], "facing": i.get("facing_deg", 0.0), "height": i["height"]})
    return out


def widening(folder):
    """넓힘(m) = 그 영상 도면 맞춤(camera_path.json)에서 가구 짝 어긋남의 가운데 값(12-06)."""
    r = json.load(open(Path(folder) / "camera_path.json", encoding="utf-8"))["report"]
    return float(np.median([p["어긋남 m"] for p in r["맞은 짝"]]))


def in_rect(s, p, margin=0.0):
    """정오 place.ts inBasin과 같은 셈. margin(m)만큼 넓혀 본다."""
    a = np.radians(s["facing"])
    dx, dy = p[0] - s["center"][0], p[1] - s["center"][1]
    depth, width = dx * np.cos(a) + dy * np.sin(a), -dx * np.sin(a) + dy * np.cos(a)
    return abs(depth) <= s["size"][1] / 2 + margin and abs(width) <= s["size"][0] / 2 + margin


SEAT_TYPES = {"dining_chair", "sofa", "armchair", "bed_queen", "bed_single", "bed_single_2"}


def load_seats(home=HOME):
    """사람이 앉거나 눕는 트윈 가구: 가운데·크기[폭, 깊이]·facing."""
    out = []
    for i in json.load(open(home / "placement.json", encoding="utf-8"))["items"]:
        if i["type"] in SEAT_TYPES:
            c = json.load(open(home / "catalog" / f"{i['type']}.json", encoding="utf-8"))
            out.append({"type": i["type"], "label": i["label"], "center": np.array(i["position"], float),
                        "size": c["footprint"], "facing": i.get("facing_deg", 0.0)})
    return out


class Cam:
    """한 사진의 카메라. center: 집 안 (x, y, 높이). axes: 카메라 오른쪽·아래·앞 축을 집 좌표로(열). K: 사진 픽셀 기준."""

    def __init__(self, center, axes, K, surfaces, w, h):
        self.c, self.A = np.asarray(center, float), np.asarray(axes, float)
        self.Ai, self.K = np.linalg.inv(self.A), np.asarray(K, float)
        self.Ki = np.linalg.inv(self.K)
        self.surfaces, self.w, self.h = surfaces, w, h

    def place(self, u, v, margin=SURFACE_MARGIN_M):
        d = self.A @ (self.Ki @ np.array([u, v, 1.0]))
        o = self.c
        if d[2] >= 0:
            return None
        hits = []
        for s in self.surfaces:
            if s["height"] >= o[2]:
                continue
            lam = (s["height"] - o[2]) / d[2]
            p = o[:2] + lam * d[:2]
            if in_rect(s, p, margin):
                hits.append((lam, p, s))
        if hits:
            _, p, s = min(hits, key=lambda x: x[0])
            return Spot(p, s["height"], s["type"])
        p = o[:2] + (-o[2] / d[2]) * d[:2]
        return Spot(p, 0.0, None) if np.hypot(*(p - o[:2])) <= FAR_FLOOR_M else None

    def project(self, q):
        c = self.Ai @ (np.asarray(q, float) - self.c)
        if c[2] <= 1e-6:
            return None
        u = self.K @ c
        return u[0] / u[2], u[1] / u[2]

    def depth(self, q):
        """집 안 점이 카메라 앞으로 몇 m(앞 방향 거리)."""
        return float((self.Ai @ (np.asarray(q, float) - self.c))[2])

    def sees(self, q):
        p = self.project(q)
        return p is not None and 0 <= p[0] <= self.w and 0 <= p[1] <= self.h


class World:
    """twin_pose.npz의 카메라 길. 사진 시각 사이는 앞뒤 두 장 사이를 잇는다(자리 직선, 방향 회전 보간)."""

    def __init__(self, folder, w, h, home=HOME):
        z = np.load(Path(folder) / "twin_pose.npz")
        self.t, self.C, self.A = z["t"], z["center"], z["axes"]
        self.K = z["intrinsic"].copy()
        self.K[:, 0, :] *= w / z["size"][0]
        self.K[:, 1, :] *= h / z["size"][1]
        self.surfaces, self.w, self.h = load_surfaces(home), w, h
        self.seats, self.margin = load_seats(home), widening(folder)

    def at(self, t):
        if t < self.t[0] - 1e-6 or t > self.t[-1] + 1e-6:
            return None
        i = min(max(int(np.searchsorted(self.t, t, side="right")) - 1, 0), len(self.t) - 2)
        a = float(np.clip((t - self.t[i]) / (self.t[i + 1] - self.t[i]), 0, 1))
        s0, s1 = np.linalg.norm(self.A[i], axis=0), np.linalg.norm(self.A[i + 1], axis=0)
        U0, U1 = self.A[i] / s0, self.A[i + 1] / s1
        rvec = cv2.Rodrigues(U0.T @ U1)[0]
        A = U0 @ cv2.Rodrigues(rvec * a)[0] * ((1 - a) * s0 + a * s1)
        return Cam((1 - a) * self.C[i] + a * self.C[i + 1], A, (1 - a) * self.K[i] + a * self.K[i + 1],
                   self.surfaces, self.w, self.h)


class Memory3D(Memory):
    def __init__(self, object_classes, furniture_classes, world, depth=None):
        super().__init__(object_classes, furniture_classes)
        self.world, self.cam, self.depth = world, None, depth
        self.pos: dict[str, Spot] = {}            # 물건 이름 → 마지막 집 안 자리(손에 없을 때 본 것)
        self.still: dict[str, list] = {}          # 든 물건이 가구 윗면 위에서 본 최근 집 안 자리들
        self.loose: set[str] = set()              # 손이 닿아서 자리를 다시 정해야 하는 물건

    def spot(self, box, margin=None):
        if self.cam is None:
            return None
        return self.cam.place((box[0] + box[2]) / 2, box[3], self.world.margin if margin is None else margin)

    def step(self, row):
        self.cam = self.world.at(row["t"])
        self.hand_lost_n = float("inf") if self.cam is not None else HAND_LOST_N   # 놓음은 손가락으로만(시간으로 놓지 않음)
        objs = super().step(row)
        for o in objs:
            side = o.held_by or o.touch_by
            o.hand_at = self._hand_point(row["t"], row["kpts"], side) if side and hand_seen(row["kpts"], side) else None
            if o.held_by or o.touch_by:
                self.loose.add(o.name)
            if o.seen_now and not o.held_by and not o.gone:
                if o.name in self.pos and o.name not in self.loose:
                    continue                      # 손이 안 닿은 물건은 자리 고정(카메라가 흔들려도 안 옮김, 12-06 결정)
                s = self.spot(o.box)
                if s is not None and s.surface:
                    self.pos[o.name] = s
                    if not o.touch_by:
                        self.loose.discard(o.name)
        return objs

    def _near_same(self, t, d, person):
        o2 = super()._near_same(t, d, person)
        s = self.spot(d["box"])
        if s is None or not s.surface or (o2 is not None and t - o2.last_seen <= RECENT_S + 1e-6):
            return o2
        same = [(float(np.hypot(*(s.xy - self.pos[o.name].xy))), o) for o in self.objs
                if o.name in self.pos and o.cls == d["cls"] and not o.seen_now and not o.held_by
                and (not o.gone or t - o.gone_at <= KEEP_S)]
        same = [x for x in same if x[0] <= MATCH_M]
        return min(same, key=lambda x: x[0])[1] if same else None

    def _contact(self, o, kpts, furniture, h):
        was = o.held_by
        super()._contact(o, kpts, furniture, h)
        if self.cam is None:
            return
        s = self.spot(o.box, 0.0 if was else None)   # 든 물건의 내려놓음은 넓히지 않은 윗면으로(들고 지나가는 옆 가구에 놓이지 않게)
        if s is not None and s.surface:
            self._rest(o, s, kpts)
            return
        self.still.pop(o.name, None)
        # 공중에 보임(면 위 아님): 물건은 손으로만 움직이니 내려놓을 수 없다
        if was and not o.held_by:
            o.held_by, o.touch_by, o.contact_from = was, None, None   # 손가락이 안 닿아 보여도(등 돌림) 든 채
        if o.held_by and not hand_seen(kpts, o.held_by):
            o.hand_miss = 0                                             # 손이 안 보여도 든 채

    def _rest(self, o, s, kpts):
        """든 물건이 가구 윗면 위에서 STILL_N장 동안 STILL_M 안에 가만히 있으면 놓음(손가락이 닿아 있으면 만짐)."""
        if not o.held_by:
            self.still.pop(o.name, None)
            return
        seen = self.still.setdefault(o.name, [])
        seen.append(s.xy)
        del seen[:-STILL_N]
        if len(seen) == STILL_N and max(np.hypot(*(p - np.mean(seen, 0))) for p in seen) <= STILL_M:
            side = o.held_by
            touching = hand_seen(kpts, side) and tips_on(kpts, side, o.poly, o.size) >= TIPS_MIN
            o.held_by, o.hand_miss = None, 0
            o.touch_by, o.contact_from = (side, o.center) if touching else (None, None)
            o.surface = s.surface
            self.still.pop(o.name, None)

    def _surface(self, o, furniture, h):
        if self.cam is None:
            return super()._surface(o, furniture, h)
        if not o.held_by and o.name in self.pos and o.name not in self.loose:
            return self.pos[o.name].surface       # 자리 고정 물건은 놓인 면도 고정
        s = self.spot(o.box)
        return s.surface if s is not None else None

    def _unseen(self, o, t, kpts, w, h):
        p = self.pos.get(o.name)
        if o.held_by or self.cam is None or p is None:
            return super()._unseen(o, t, kpts, w, h)
        o.touch_by, o.contact_from = None, None
        if not o.gone and self.cam.sees((*p.xy, p.height)) and t - o.last_seen >= GONE_S - 1e-6:
            o.gone, o.gone_at = True, t

    def _hand_point(self, t, kpts, side):
        """손 21점의 집 안 자리(깊이 지도). 모르면 None."""
        if self.depth is None or self.cam is None:
            return None
        b = HAND_BASE[side]
        return self.depth.patch(t, np.asarray(kpts, float)[b:b + 21, :2])

    def _hand_z(self, t, kpts, side):
        p = self._hand_point(t, kpts, side)
        return None if p is None else self.cam.depth(p)

    def _unseen_view(self, o, t, kpts, side):
        if o.held_by:
            return super()._unseen_view(o, t, kpts, side)
        p, then = self.pos.get(o.name), self.world.at(o.last_seen)
        if p is None or self.cam is None or then is None:
            return None
        q = (*p.xy, p.height)
        if not self.cam.sees(q) or then.project(q) is None:
            return None
        s = then.depth(q) / self.cam.depth(q)
        return ((np.asarray(o.poly, float) - then.project(q)) * s + self.cam.project(q)).tolist()
