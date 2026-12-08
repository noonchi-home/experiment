"""시험용 가짜 사진 줄·카메라·깊이 만들기."""
import numpy as np

from world3d import Cam

W, H = 1000, 800


def hand_points(cx, cy, tips=None, score=6.0):
    """손 21점: 가운데 (cx, cy) 둘레. tips가 있으면 손가락 끝 5개(손 안 4·8·12·16·20번)를 그 자리로."""
    p = np.zeros((21, 3))
    p[:, 0], p[:, 1], p[:, 2] = cx, cy, score
    if tips is not None:
        for i, (x, y) in zip((4, 8, 12, 16, 20), tips):
            p[i, :2] = (x, y)
    return p


def square(x1, y1, x2, y2):
    return [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]


def det(cls, box, conf=0.9):
    return {"id": None, "cls": cls, "conf": conf, "box": list(box), "poly": square(*box)}


def make_row(t, dets=(), left=None, right=None, person=True, low=(), gaze=None, face=True):
    """left/right: hand_points 결과 또는 None(안 보임). face: 입·얼굴 점을 (500, 200) 둘레에 둠."""
    k = np.zeros((133, 3))
    if face:
        k[23:91, 0] = 500 + np.linspace(-40, 40, 68)
        k[23:91, 1] = np.linspace(150, 250, 68)   # 얼굴 높이 100
        k[23:91, 2] = 6.0
        k[71:91, :2] = (500, 230)                  # 입 가운데
    for base, hp in ((91, left), (112, right)):
        if hp is not None:
            k[base:base + 21] = hp
    ds = list(dets) + ([det("person", (300, 100, 700, 800))] if person else [])
    return {"t": round(t, 3), "w": W, "h": H, "yolo": ds, "yolo_low": list(low), "kpts": k.tolist(),
            "head_box": None, "head_src": "face", "gaze": gaze}


# 집 안 좌표: x·y 평면(m), 셋째 값은 높이. 식탁 가운데 (2, 0), 깊이 0.8은 x 방향(facing 0), 폭 1.4는 y 방향, 높이 0.75.
TABLE = {"type": "dining_table", "label": "식탁", "center": np.array([2.0, 0.0]), "size": (1.4, 0.8), "facing": 0.0, "height": 0.75}
K = [[500, 0, 500], [0, 500, 400], [0, 0, 1]]                     # 사진 1000×800


def cam(at, forward_x=True):
    """at(x, y, 높이)에서 수평으로 +x(아니면 -x)를 보는 카메라. 축 = 카메라 오른쪽·아래·앞을 집 좌표로."""
    f = np.array([1.0, 0, 0]) if forward_x else np.array([-1.0, 0, 0])
    down = np.array([0, 0, -1.0])
    right = np.cross(down, f)
    return Cam(np.array(at, float), np.stack([right, down, f], 1), K, [TABLE], 1000, 800)


A = cam((0, 0, 1.0))           # 식탁을 정면으로
B = cam((0, 1.0, 1.0))         # 왼쪽으로 1m 옮김: 같은 컵이 화면 오른쪽에
AWAY = cam((0, 0, 1.0), False)  # 등 돌림: 식탁이 안 보임
NEAR = cam((1.0, 0, 1.0))      # 식탁 쪽으로 1m 다가감: 컵까지 앞 거리 2m → 1m
CUP_A = (480, 400, 520, 462.5)  # 바닥 가운데 (500, 462.5) = 식탁 위 (2, 0)
CUP_B = (730, 400, 770, 462.5)  # 바닥 가운데 (750, 462.5) = 같은 자리


class FakeWorld:
    """시각마다 카메라(cams). 정하지 않은 시각은 default."""
    margin, surfaces = 0.2, [TABLE]

    def __init__(self, default=None):
        self.cams, self.default = {}, default

    def at(self, t):
        return self.cams.get(round(t, 3), self.default)


class FakeDepth:
    """손 점들의 집 안 자리: 카메라 A 앞 z m(시각마다 정함)."""

    def __init__(self):
        self.z, self.at = {}, {}

    def patch(self, t, pts):
        """at에 시각마다 집 안 자리를 주면 그것, 아니면 카메라 A 앞 z m."""
        t = round(t, 3)
        return np.array(self.at[t], float) if t in self.at else np.array([self.z[t], 0.0, 1.0])
