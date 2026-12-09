import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from motion import Carry, height_lines  # noqa: E402
from objects import Obj  # noqa: E402


def ramp(h0, h1, t0, t1, until=4.0):
    """0초부터 until초까지 0.1초마다 높이: t0까지 h0, t1까지 곧게 바뀌어 h1, 그 뒤 h1."""
    out = []
    for i in range(int(round(until * 10)) + 1):
        t = round(i * 0.1, 3)
        a = min(max((t - t0) / (t1 - t0), 0.0), 1.0)
        out.append((t, h0 + (h1 - h0) * a))
    return out


class HeightLinesTest(unittest.TestCase):
    """잡은 물건 높이: «지금 − 0.5초 전»이 0.066m를 넘으면 움직임, 줄은 실제로 높이가 바뀐 사진까지(final-design 3.3)."""

    def test_lift_is_one_up_line_cut_to_change(self):
        self.assertEqual(height_lines({"cup_1": ramp(0.8, 1.2, 1.0, 1.5)}), [(1.0, 1.5, "{cup_1}{moving_up}")])

    def test_detect_gives_first_and_last_photo_that_saw_the_move(self):
        # 1.1초에 처음 «0.5초 전보다 0.066m 넘게 높음», 1.9초가 마지막(2.0초는 1.5초와 같은 높이) — 간격 실험에서 그때 알던 줄(12-08)
        self.assertEqual(height_lines({"cup_1": ramp(0.8, 1.2, 1.0, 1.5)}, detect=True), [(1.0, 1.5, "{cup_1}{moving_up}", 1.1, 1.9)])

    def test_lower_is_down_line(self):
        self.assertEqual(height_lines({"cup_1": ramp(1.2, 0.8, 2.0, 2.6)}), [(2.0, 2.6, "{cup_1}{moving_down}")])

    def test_small_shake_is_nothing(self):
        s = [(round(i * 0.1, 3), 1.0 + 0.03 * (-1) ** i) for i in range(40)]
        self.assertEqual(height_lines({"cup_1": s}), [])

    def test_slow_drift_under_threshold_is_nothing(self):
        self.assertEqual(height_lines({"cup_1": ramp(1.0, 1.1, 0.0, 4.0)}), [])     # 0.5초에 0.0125m

    def test_missing_photos_make_no_comparison(self):
        s = [x for x in ramp(0.8, 1.2, 1.0, 1.5) if not 0.4 < x[0] < 2.1]          # 바뀐 앞뒤 0.5초 안 높이 모름
        self.assertEqual(height_lines({"cup_1": s}), [])

    def test_wider_photo_interval_compares_with_the_photo_half_a_second_back(self):
        """사진 간격이 0.2·0.3·1.0초면 딱 0.5초 전 사진이 없다: 0.5초 전부터 한 장 더 앞까지 중 가장 가까운 사진과 비교(12-08)."""
        for step in (0.2, 0.3, 1.0):
            s = [x for x in ramp(0.8, 1.2, 1.0, 2.0, until=6.0) if abs(x[0] / step - round(x[0] / step)) < 1e-6]
            out = height_lines({"cup_1": s}, step=step)
            self.assertEqual([r for _, _, r in out], ["{cup_1}{moving_up}"], step)



def held(at, **kw):
    kw.setdefault("held_by", "R")
    return Obj("cup_1", "cup", {"cup": 1.0}, [0, 0, 10, 10], [], 0.0, 0.0, hand_at=None if at is None else np.array(at), **kw)


class CarryTest(unittest.TestCase):
    """옮김: 잡은 순간 손 자리에서 평면으로 옮김 문턱(넓힘 + 0.205m)보다 멀어지면(final-design 3.4)."""

    def setUp(self):
        self.c = Carry(0.2)                                               # 문턱 0.405m

    def test_far_from_grab_spot_is_carrying(self):
        self.assertEqual(self.c.step([held((1.0, 1.0, 0.8))], None), set())
        self.assertEqual(self.c.step([held((1.0, 1.5, 1.2))], None), {"{person}{carrying}{cup_1}"})

    def test_lifting_in_place_is_not(self):
        self.c.step([held((1.0, 1.0, 0.8))], None)
        self.assertEqual(self.c.step([held((1.1, 1.2, 1.3))], None), set())   # 평면 0.22m, 높이는 안 봄

    def test_hand_hidden_uses_body_spot(self):
        """손이 안 보이면(뒤돌아 있음) 몸(어깨·엉덩이) 자리로 추정."""
        self.c.step([held((1.0, 1.0, 0.8))], None)
        self.assertEqual(self.c.step([held(None)], np.array([2.0, 1.0, 1.0])), {"{person}{carrying}{cup_1}"})

    def test_let_go_forgets_grab_spot(self):
        self.c.step([held((1.0, 1.0, 0.8))], None)
        self.c.step([held(None, held_by=None)], None)
        self.assertEqual(self.c.step([held((1.0, 1.5, 0.8))], None), set())   # 새로 잡은 자리에서 다시 잼

    def test_object_placed_on_furniture_is_not_carried(self):
        """가구 위에 놓인 물건은 옮기는 중이 아니다(손이 닿아 있어도). 몸이 멀어져도 옮김 아님."""
        self.c.step([held(None, placed="dining_table")], np.array([1.0, 1.0, 1.0]))
        self.assertEqual(self.c.step([held(None, placed="dining_table")], np.array([3.0, 1.0, 1.0])), set())


if __name__ == "__main__":
    unittest.main()
