"""사진 한 장 처리(run_models.photo_row) 시험: 가짜 모델로 raw 한 줄 모양을 확인한다(12-08: 속도 시험도 같은 함수를 씀)."""
import unittest
from contextlib import nullcontext

import numpy as np

from run_models import photo_row


class Arr:
    """토치 텐서 흉내: 숫자 목록, .tolist(), .int(), .float(), .cpu(), .numpy(), 비교."""
    def __init__(self, v):
        self.v = np.asarray(v)

    def __getitem__(self, i):
        x = self.v[i]
        return Arr(x) if isinstance(x, np.ndarray) else x.item()

    def __len__(self):
        return len(self.v)

    def __iter__(self):
        return (Arr(x) if isinstance(x, np.ndarray) else x.item() for x in self.v)

    def __ge__(self, o):
        return self.v >= o

    def tolist(self):
        return self.v.tolist()

    def int(self):
        return Arr(self.v.astype(int))

    def float(self):
        return self

    def cpu(self):
        return self

    def numpy(self):
        return self.v


class Boxes:
    def __init__(self, cls, conf, xyxy, ids=None):
        self.cls, self.conf, self.xyxy = Arr(cls), Arr(conf), Arr(xyxy)
        self.id, self.is_track = (Arr(ids), True) if ids is not None else (None, False)

    def __len__(self):
        return len(self.cls)


class Result:
    def __init__(self, boxes, polys=None):
        self.boxes = boxes
        self.masks = None if polys is None else type("M", (), {"xy": polys})()


class Yolo:
    names = {0: "person", 1: "cup", 2: "tv"}

    def __init__(self):
        self.calls = []

    def track(self, frame, **kw):
        self.calls.append(("track", kw["persist"], kw["tracker"], kw["conf"]))
        sq = [[0, 0], [10, 0], [10, 10], [0, 10]]
        return [Result(Boxes([0, 0, 2], [0.6, 0.9, 0.5], [[0, 0, 50, 80], [5, 5, 60, 90], [70, 10, 90, 20]], ids=[1, 2, 3]), [sq, sq, sq])]

    def predict(self, frame, **kw):
        self.calls.append(("predict", kw["conf"]))
        return [Result(Boxes([1], [0.3], [[20, 20, 30, 30]]))]


def rtmw(frame, bboxes):
    rtmw.box = bboxes[0]
    kp = np.zeros((1, 133, 2)); kp[0, :, 0] = 40; kp[0, :, 1] = 20
    sc = np.full((1, 133), 9.0)
    return kp, sc


def gaze(inp):
    gaze.bboxes = inp["bboxes"]
    heat = np.zeros((1, 1, 4, 8)); heat[0, 0, 1, 6] = 1.0
    return {"heatmap": Arr(heat), "inout": Arr([[0.8]])}


class GazeTf:
    def __call__(self, img):
        return type("T", (), {"unsqueeze": lambda s, i: type("U", (), {"to": lambda s2, d: "img"})()})()


class PhotoRow(unittest.TestCase):
    def test_row_has_tracked_boxes_the_most_sure_person_keypoints_gaze_and_weak_boxes(self):
        y = Yolo()
        frame = np.zeros((100, 200, 3), np.uint8)
        row, ms, extra = photo_row(frame, 1.2, 36, y, [0, 1, 2], rtmw, gaze, GazeTf(), "cpu", "tracktrack.yaml", low=True,
                                   sync=lambda: None, no_grad=nullcontext)
        self.assertEqual([c[0] for c in y.calls], ["track", "predict"])          # 추적 뒤 약한 결과(같은 차례: run_models 12-07)
        self.assertEqual(y.calls[0][1:], (True, "tracktrack.yaml", 0.25))
        self.assertEqual((row["t"], row["frame"], row["w"], row["h"]), (1.2, 36, 200, 100))
        self.assertEqual([(d["id"], d["cls"], d["conf"]) for d in row["yolo"]], [(1, "person", 0.6), (2, "person", 0.9), (3, "tv", 0.5)])
        self.assertEqual(rtmw.box, [5.0, 5.0, 60.0, 90.0])                     # 가장 확신 높은 사람
        self.assertEqual(len(row["kpts"]), 133)
        self.assertEqual(row["kpts"][0], [40.0, 20.0, 9.0])
        self.assertEqual(gaze.bboxes, [[row["head_box"]]])
        self.assertEqual((row["gaze"]["x"], row["gaze"]["y"], row["gaze"]["inout"]), (162.5, 37.5, 0.8))   # 열 지도 (6, 1)칸 가운데
        self.assertEqual(row["yolo_low"], [{"cls": "cup", "conf": 0.3, "box": [20.0, 20.0, 30.0, 30.0], "poly": []}])
        self.assertEqual(set(ms), {"yolo", "rtmw", "gaze", "low"})
        self.assertIs(extra["r"].boxes, extra["r"].boxes)

    def test_no_weak_pass_when_low_is_off_and_no_person_means_no_keypoints(self):
        class NoPerson(Yolo):
            def track(self, frame, **kw):
                self.calls.append(("track",))
                return [Result(Boxes([1], [0.9], [[5, 5, 60, 90]], ids=[7]), [[[0, 0], [10, 0], [10, 10]]])]
        y = NoPerson()
        row, ms, _ = photo_row(np.zeros((100, 200, 3), np.uint8), 0.0, 0, y, [0, 1, 2], rtmw, gaze, GazeTf(), "cpu", "tracktrack.yaml",
                               low=False, sync=lambda: None, no_grad=nullcontext)
        self.assertEqual([c[0] for c in y.calls], ["track"])
        self.assertIsNone(row["yolo_low"])
        self.assertIsNone(row["kpts"])
        self.assertIsNone(row["gaze"])
        self.assertEqual(row["head_src"], "none")
        self.assertIsNone(ms["rtmw"])
        self.assertIsNone(ms["low"])


if __name__ == "__main__":
    unittest.main()
