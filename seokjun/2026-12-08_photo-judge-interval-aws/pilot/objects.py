"""물건 기억: 사진마다 YOLO 감지를 물건 이름(bottle_1)에 잇는다. 추적기 번호는 쓰지 않는다(plan-keyword-rules.md 작업 3).

2D 화면 자리로만 잇는다(트윈 없는 시험 영상용). 순서:
  1) 손에 든 물건: 그 손에 닿거나 손 옆인 감지 → 그 물건(손에 안 든 다른 물건 자리의 감지는 빼고). 그 손엔 없고
     다른 빈손에 있으면 손을 바꿈. 안 보이면 손이 보이는 동안 듦 유지.
  2) 남은 감지: 최근 본 물건 상자와 많이 겹침 → 그 물건(종류가 달라도), 같은 종류가 마지막 자리 근처 → 그 물건, 아니면 후보.
  3) 후보가 START_N장 이어지면 이름을 붙인다.
  4) 보인 물건: 손가락 끝 닿음 + 가구 위인지로 손에 듦·만짐·내려놓음을 정한다.
  5) 안 보인 물건: 들렸으면 손을 따라가고, 아니면 GONE_S초 지나면 사라짐.
  6) 이번 사진의 윤곽(view): 찾았으면 YOLO 윤곽, 못 찾았어도 든 손이 보이면 마지막 윤곽을 손이 움직인 만큼 옮김.
     키워드는 이 윤곽만 본다(YOLO가 깜빡여도 물건은 그대로 있다 (12-07)).
"""
from dataclasses import dataclass, field

import numpy as np

from hands import box_dist, hand_center, hand_seen, tips_on
from keywords_rules import (CAND_IOU, FLIP_IOU, FLIP_S, GONE_S, HAND_LOST_N, HAND_NEAR, KEEP_S, MATCH_SIZE,
                            MATCH_SIZE_ALONE, MOVE_HOLD, START_N, SURFACE_PAD, TIPS_MIN, YOLO_MIN)

SIDES = ("L", "R")


def rect(box):
    x1, y1, x2, y2 = box
    return [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]


def iou(a, b):
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


def size_of(box):
    return float(max(box[2] - box[0], box[3] - box[1]))


def center_of(box):
    return (box[0] + box[2]) / 2, (box[1] + box[3]) / 2


def merge_dets(row):
    """추적 결과(윤곽 있음) + 약한 결과 중 같은 종류 추적 상자와 겹치지 않는 것. 윤곽이 없으면 상자를 윤곽으로."""
    out = [{"cls": d["cls"], "conf": d["conf"], "box": d["box"], "poly": d.get("poly") or rect(d["box"])}
           for d in row["yolo"] if d["conf"] >= YOLO_MIN]
    for d in row.get("yolo_low") or []:
        if d["conf"] < YOLO_MIN or any(o["cls"] == d["cls"] and iou(o["box"], d["box"]) >= 0.5 for o in out):
            continue
        out.append({"cls": d["cls"], "conf": d["conf"], "box": d["box"], "poly": d.get("poly") or rect(d["box"])})
    return out


@dataclass
class Obj:
    name: str
    cls: str
    votes: dict
    box: list
    poly: list
    first_seen: float
    last_seen: float
    seen_now: bool = True
    held_by: str | None = None
    hand_miss: int = 0
    touch_by: str | None = None
    contact_from: tuple | None = None
    surface: str | None = None
    gone: bool = False
    gone_at: float | None = None
    trail: list = field(default_factory=list)
    view: list | None = None              # 이번 사진에서 이 물건의 윤곽. 모르면 None
    hand_at: object = None                # 잡은 손의 집 안 (x, y, 높이). 집 안 자리 기억(world3d)만, 모르면 None
    placed: str | None = None             # 놓여 있음 줄의 가구. 아니면 None

    @property
    def size(self):
        return size_of(self.box)

    @property
    def center(self):
        return center_of(self.box)


class Memory:
    def __init__(self, object_classes, furniture_classes):
        self.object_classes = set(object_classes)
        self.furniture_classes = set(furniture_classes)
        self.objs: list[Obj] = []
        self.cands: list[dict] = []
        self.count: dict[str, int] = {}
        self.hand_lost_n = HAND_LOST_N   # 든 손이 이만큼 이어 안 보이면 놓음
        self.grip: dict[str, tuple] = {}  # 물건 이름 → 물건과 든 손을 같이 본 마지막 때의 (손, 손 가운데, 손 앞 거리)

    # ---------- 한 사진 ----------
    def step(self, row):
        t, kpts = row["t"], row["kpts"]
        dets = sorted(merge_dets(row), key=lambda d: -d["conf"])
        things = [d for d in dets if d["cls"] in self.object_classes]
        furniture = [d for d in dets if d["cls"] in self.furniture_classes]
        person = any(d["cls"] == "person" for d in dets)
        for o in self.objs:
            o.seen_now = False
        left = self._held(t, kpts, things, person)
        left = self._match(t, left, person)
        self._candidates(t, left)
        for o in self.objs:
            if o.seen_now:
                self._contact(o, kpts, furniture, row["h"])
            else:
                self._unseen(o, t, kpts, row["w"], row["h"])
        self._views(t, kpts)
        return sorted(self.objs, key=lambda o: o.name)

    # 1) 손에 든 물건
    def _held(self, t, kpts, things, person):
        left = list(things)
        for o in self.objs:
            if not o.held_by:
                continue
            side = o.held_by
            if not hand_seen(kpts, side):
                o.hand_miss += 1
                if o.hand_miss >= self.hand_lost_n:
                    o.held_by, o.hand_miss = None, 0
                continue
            o.hand_miss = 0
            near = self._at_hand(kpts, side, left)
            other = "R" if side == "L" else "L"
            if not near and hand_seen(kpts, other) and not any(x.held_by == other for x in self.objs):
                near = self._at_hand(kpts, other, left)   # 다른 빈손에 있음: 손을 바꿨거나 두 손이 겹칠 때 손을 잘못 골랐다
                if near:
                    o.held_by = side = other
            # 손에 안 든 다른 물건 자리의 감지는 그 물건 것(손 옆 놓인 컵을 손에 든 병이 가져가지 않게, 원칙 3)
            near = [d for d in near if self._near_same(t, d, person) is None]
            if near:
                hc = hand_center(kpts, side)
                d = min(near, key=lambda d: (d["cls"] != o.cls, box_dist(d["box"], hc), -d["conf"]))
                self._assign(o, d, t)
                left.remove(d)
        return left

    @staticmethod
    def _at_hand(kpts, side, dets):
        hc = hand_center(kpts, side)
        return [d for d in dets if tips_on(kpts, side, d["poly"], size_of(d["box"])) >= TIPS_MIN
                or box_dist(d["box"], hc) <= HAND_NEAR * size_of(d["box"])]

    # 2) 남은 감지를 이름 있는 물건에
    def _match(self, t, things, person):
        left = []
        for d in things:
            recent = [(iou(o.box, d["box"]), o) for o in self.objs
                      if not o.gone and t - o.last_seen <= FLIP_S + 1e-6]
            recent = [x for x in recent if x[0] >= FLIP_IOU]
            if recent:
                o = max(recent, key=lambda x: x[0])[1]
                if o.seen_now:
                    o.votes[d["cls"]] = o.votes.get(d["cls"], 0.0) + d["conf"]   # 같은 자리 다른 종류 상자: 표만 더함
                else:
                    self._assign(o, d, t)
                continue
            o = self._near_same(t, d, person)
            if o:
                self._assign(o, d, t)
            else:
                left.append(d)
        return left

    def _near_same(self, t, d, person):
        """같은 종류가 마지막 화면 자리 근처인 물건(사라진 것 포함). 없으면 None."""
        k = MATCH_SIZE if person else MATCH_SIZE_ALONE
        c = center_of(d["box"])
        same = [(float(np.hypot(c[0] - o.center[0], c[1] - o.center[1])), o) for o in self.objs
                if o.cls == d["cls"] and not o.seen_now and not o.held_by
                and (not o.gone or t - o.gone_at <= KEEP_S)]
        same = [x for x in same if x[0] <= k * x[1].size]
        return min(same, key=lambda x: x[0])[1] if same else None

    # 3) 후보
    def _candidates(self, t, things):
        hit = set()
        for d in things:
            best = None
            for i, c in enumerate(self.cands):
                ov = iou(c["box"], d["box"])
                if ov >= (CAND_IOU if d["cls"] in c["votes"] else FLIP_IOU) and (best is None or ov > best[0]):
                    best = (ov, i)
            if best is None:
                self.cands.append({"votes": {d["cls"]: d["conf"]}, "box": d["box"], "poly": d["poly"], "n": 1, "t0": t})
                hit.add(len(self.cands) - 1)
                continue
            c = self.cands[best[1]]
            c["votes"][d["cls"]] = c["votes"].get(d["cls"], 0.0) + d["conf"]
            if best[1] not in hit:
                c["n"] += 1
                c["box"], c["poly"] = d["box"], d["poly"]
                hit.add(best[1])
        keep = []
        for i, c in enumerate(self.cands):
            if i not in hit:
                continue
            if c["n"] >= START_N:
                cls = max(c["votes"], key=c["votes"].get)
                self.count[cls] = self.count.get(cls, 0) + 1
                o = Obj(f"{cls}_{self.count[cls]}", cls, dict(c["votes"]), c["box"], c["poly"], c["t0"], t)
                o.trail.append((t, *o.center))
                self.objs.append(o)
            else:
                keep.append(c)
        self.cands = keep

    def _assign(self, o, d, t):
        o.box, o.poly, o.last_seen, o.seen_now = d["box"], d["poly"], t, True
        o.votes[d["cls"]] = o.votes.get(d["cls"], 0.0) + d["conf"]
        o.gone, o.gone_at = False, None
        o.trail.append((t, *o.center))

    # 4) 보인 물건: 손에 듦·만짐·내려놓음
    def _contact(self, o, kpts, furniture, h):
        o.surface = self._surface(o, furniture, h)
        tips = {s: tips_on(kpts, s, o.poly, o.size) for s in SIDES if hand_seen(kpts, s)}
        side = max(tips, key=tips.get) if tips else None
        if side and tips[side] >= TIPS_MIN:
            if o.held_by:
                return
            if o.surface is None:
                o.held_by, o.touch_by, o.contact_from = side, None, None
                return
            if o.contact_from is None:
                o.contact_from = o.center
            moved = float(np.hypot(o.center[0] - o.contact_from[0], o.center[1] - o.contact_from[1]))
            if moved > MOVE_HOLD * o.size:
                o.held_by, o.touch_by, o.contact_from = side, None, None
            else:
                o.touch_by = side
            return
        o.touch_by, o.contact_from = None, None
        if o.held_by and o.held_by in tips and tips[o.held_by] == 0:
            o.held_by, o.hand_miss = None, 0          # 손가락 끝이 하나도 안 닿음: 내려놓음

    def _surface(self, o, furniture, h):
        """물건 바닥 가운데가 든 YOLO 가구 상자(가장 확신 높은 것)의 종류. 없으면 None."""
        cx, bottom = o.center[0], o.box[3]
        pad = SURFACE_PAD * h
        under = [f for f in furniture if f["box"][0] - pad <= cx <= f["box"][2] + pad
                 and f["box"][1] - pad <= bottom <= f["box"][3] + pad]
        return max(under, key=lambda f: f["conf"])["cls"] if under else None

    # 5) 안 보인 물건
    def _unseen(self, o, t, kpts, w, h):
        if o.held_by:
            if hand_seen(kpts, o.held_by):
                o.trail.append((t, *hand_center(kpts, o.held_by)))
            return
        o.touch_by, o.contact_from = None, None
        cx, cy = o.center
        if not o.gone and 0 <= cx <= w and 0 <= cy <= h and t - o.last_seen >= GONE_S - 1e-6:
            o.gone, o.gone_at = True, t

    # 6) 이번 사진의 윤곽
    def _views(self, t, kpts):
        for o in self.objs:
            side = o.held_by if o.held_by and hand_seen(kpts, o.held_by) else None
            if o.seen_now and side:
                self.grip[o.name] = (side, np.array(hand_center(kpts, side)), self._hand_z(t, kpts, side))
            elif o.seen_now or not o.held_by:
                self.grip.pop(o.name, None)
            o.view = None if o.gone else o.poly if o.seen_now else self._unseen_view(o, t, kpts, side)
            o.placed = None if o.held_by else o.surface

    def _unseen_view(self, o, t, kpts, side):
        """못 찾은 물건: 든 손이 보이면 마지막 윤곽을 손이 움직인 만큼 옮김(손이 카메라에서 멀어진 만큼 작게). 아니면 모름."""
        g = self.grip.get(o.name)
        if not side or g is None or g[0] != side:
            return None
        hc, z = np.array(hand_center(kpts, side)), self._hand_z(t, kpts, side)
        s = g[2] / z if g[2] and z else 1.0
        return ((np.asarray(o.poly, float) - g[1]) * s + hc).tolist()

    def _hand_z(self, t, kpts, side):
        """손이 카메라 앞으로 몇 m. 화면 자리 기억은 모름."""
        return None
