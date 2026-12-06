import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from body import Body, posture  # noqa: E402

CHAIR = {"type": "dining_chair", "label": "의자", "center": np.array([2.0, 0.0]), "size": (0.4, 0.4), "facing": 0.0}
SOFA = {"type": "sofa", "label": "소파", "center": np.array([5.0, 0.0]), "size": (2.0, 0.9), "facing": 0.0}


def body(sh, hip, knee=None, score=5.0):
    """133점 중 어깨(5·6)·엉덩이(11·12)·무릎(13·14)만 둔다. None이면 안 보임."""
    k = np.zeros((133, 3))
    for (a, b), p in (((5, 6), sh), ((11, 12), hip), ((13, 14), knee)):
        if p is not None:
            k[a] = k[b] = (*p, score)
    return k.tolist()


STAND = body((500, 100), (500, 300), (500, 450))
SIT = body((500, 100), (500, 300), (650, 320))      # 허벅지 거의 수평, 길이 151(몸통 200의 0.76)
LIE = body((300, 300), (500, 320), (650, 330))      # 몸통 수평
NO_KNEE = body((500, 100), (500, 300))
SHORT = body((500, 100), (500, 300), (560, 330))    # 허벅지 67: 몸통의 0.5 미만(카메라 쪽을 향함)


class PostureTest(unittest.TestCase):
    """정오 src/world/pose.ts 그대로: 몸통 60° 넘으면 누움, 허벅지 45° 넘으면 앉음, 아니면 서 있음."""

    def test_standing(self):
        self.assertEqual(posture(STAND), "standing")

    def test_sitting(self):
        self.assertEqual(posture(SIT), "sitting")

    def test_lying(self):
        self.assertEqual(posture(LIE), "lying")

    def test_knee_hidden_is_unknown(self):
        self.assertIsNone(posture(NO_KNEE))

    def test_short_thigh_is_unknown(self):
        self.assertIsNone(posture(SHORT))

    def test_low_score_knee_is_hidden(self):
        k = np.array(SIT)
        k[13:15, 2] = 1.0
        self.assertIsNone(posture(k.tolist()))


class BodyTest(unittest.TestCase):
    def setUp(self):
        self.hip_at = {}
        self.b = Body([CHAIR, SOFA], 0.2, lambda t, pts: self.hip_at.get(round(t, 3)))

    def test_standing_line(self):
        self.assertEqual(self.b.step(0.0, STAND), {"{person}{standing_at}"})

    def test_sitting_on_chair_under_hip(self):
        self.hip_at[0.0] = np.array([2.1, 0.1, 0.75])
        self.assertEqual(self.b.step(0.0, SIT), {"{person}{sitting_on}{dining_chair}"})

    def test_sitting_without_seat_has_no_line(self):
        self.hip_at[0.0] = np.array([3.5, 0.0, 0.5])
        self.assertEqual(self.b.step(0.0, SIT), set())

    def test_lying_on_sofa(self):
        self.hip_at[0.0] = np.array([5.3, 0.2, 0.5])
        self.assertEqual(self.b.step(0.0, LIE), {"{person}{lying_on}{sofa}"})

    def test_knee_hidden_keeps_last_posture_and_seat(self):
        self.hip_at[0.0] = np.array([2.1, 0.1, 0.75])
        self.b.step(0.0, SIT)
        self.assertEqual(self.b.step(0.1, NO_KNEE), {"{person}{sitting_on}{dining_chair}"})   # 엉덩이 자리 모름이어도 그 의자

    def test_knee_hidden_from_start_has_no_line(self):
        self.assertEqual(self.b.step(0.0, NO_KNEE), set())

    def test_no_person_has_no_line_and_forgets(self):
        self.b.step(0.0, STAND)
        self.assertEqual(self.b.step(0.1, None), set())
        self.assertEqual(self.b.step(0.2, NO_KNEE), set())

    def test_standing_up_forgets_seat(self):
        self.hip_at[0.0] = np.array([2.1, 0.1, 0.75])
        self.b.step(0.0, SIT)
        self.b.step(0.1, STAND)
        self.assertEqual(self.b.step(0.2, SIT), set())                   # 다시 앉았는데 엉덩이 자리 모름


if __name__ == "__main__":
    unittest.main()
