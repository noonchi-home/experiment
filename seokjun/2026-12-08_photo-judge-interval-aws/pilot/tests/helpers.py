"""시험용 가짜 사진 줄 만들기."""
import numpy as np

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
