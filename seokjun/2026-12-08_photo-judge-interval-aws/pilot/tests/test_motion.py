import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from motion import height_lines  # noqa: E402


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


if __name__ == "__main__":
    unittest.main()
