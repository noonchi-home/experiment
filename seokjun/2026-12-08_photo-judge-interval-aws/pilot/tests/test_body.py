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
    """정오 src/world/pose.ts 그대로: 몸통 60° 넘으면 누움, 허벅지 45° 넘으면 앉음, 아니면 서 있음(허벅지 짧음 기준만 0.55)."""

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

    def test_thigh_just_over_half_is_unknown(self):
        # 12-08: 허벅지 몸통의 0.53배·35° — 의자에 앉아 앞으로 숙인 kw-reenter 13.3~15.8초가 서 있음으로 읽힘. 0.55배 미만은 모름
        self.assertIsNone(posture(body((500, 100), (500, 300), (561, 387))))

    def test_low_score_knee_is_hidden(self):
        k = np.array(SIT)
        k[13:15, 2] = 1.0
        self.assertIsNone(posture(k.tolist()))


EYE = np.array([0.0, 0.0, 1.5])                    # 카메라 자리


class BodyTest(unittest.TestCase):
    """앉은 가구: 카메라에서 엉덩이 쪽으로 그은 직선이 앉은 엉덩이 높이(SEAT_HIP_Z)에서 지나는 앉는 가구(12-07 2회차).
    hip_at: 직선이 지나는 한 점(엉덩이 높이 0.5m)."""

    def setUp(self):
        self.hip_at = {}
        def ray(t, pts):
            p = self.hip_at.get(round(t, 3))
            return None if p is None else (EYE, np.asarray(p, float) - EYE)
        self.b = Body([CHAIR, SOFA], 0.2, ray)

    def test_standing_line(self):
        self.assertEqual(self.b.step(0.0, STAND), {"{person}{standing_at}"})

    def test_sitting_on_chair_under_hip(self):
        self.hip_at[0.0] = np.array([2.1, 0.1, 0.5])
        self.assertEqual(self.b.step(0.0, SIT), {"{person}{sitting_on}{dining_chair}"})

    def test_sitting_without_seat_has_no_line(self):
        self.hip_at[0.0] = np.array([3.2, 0.0, 0.5])
        self.assertEqual(self.b.step(0.0, SIT), set())

    def test_table_in_front_does_not_matter(self):
        """kw-reenter: 앞 식탁에 깊이가 걸려 엉덩이 자리가 식탁 위로 잡혔다. 직선은 식탁 위를 지나 의자에 닿는다."""
        self.hip_at[0.0] = np.array([1.5, 0.08, 0.75])          # 식탁 윗면 높이에서 지나는 점(의자 앞)
        self.assertEqual(self.b.step(0.0, SIT), {"{person}{sitting_on}{dining_chair}"})

    def test_lying_on_sofa(self):
        self.hip_at[0.0] = np.array([5.3, 0.2, 0.5])
        self.assertEqual(self.b.step(0.0, LIE), {"{person}{lying_on}{sofa}"})

    def test_knee_hidden_keeps_last_posture_and_seat(self):
        self.hip_at[0.0] = np.array([2.1, 0.1, 0.5])
        self.b.step(0.0, SIT)
        self.assertEqual(self.b.step(0.1, NO_KNEE), {"{person}{sitting_on}{dining_chair}"})   # 엉덩이 자리 모름이어도 그 의자

    def test_knee_hidden_from_start_has_no_line(self):
        self.assertEqual(self.b.step(0.0, NO_KNEE), set())

    def test_no_person_has_no_line_and_forgets(self):
        self.b.step(0.0, STAND)
        self.assertEqual(self.b.step(0.1, None), set())
        self.assertEqual(self.b.step(0.2, NO_KNEE), set())

    def test_standing_up_forgets_seat(self):
        self.hip_at[0.0] = np.array([2.1, 0.1, 0.5])
        self.b.step(0.0, SIT)
        self.b.step(0.1, STAND)
        self.assertEqual(self.b.step(0.2, SIT), set())                   # 다시 앉았는데 엉덩이 자리 모름


if __name__ == "__main__":
    unittest.main()
