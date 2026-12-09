import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from hands import box_dist, hand_seen, tips_on  # noqa: E402
from tests.helpers import hand_points, make_row, square  # noqa: E402


class HandsTest(unittest.TestCase):
    def test_tips_on_counts_tips_inside_square(self):
        tips = [(110, 110), (150, 150), (190, 190), (400, 400), (500, 500)]
        k = make_row(0, left=hand_points(150, 150, tips))["kpts"]
        self.assertEqual(tips_on(k, "L", square(100, 100, 200, 200), 100), 3)

    def test_tips_near_edge_counts(self):
        tips = [(204, 150)] * 3 + [(400, 400)] * 2
        k = make_row(0, left=hand_points(150, 150, tips))["kpts"]
        self.assertEqual(tips_on(k, "L", square(100, 100, 200, 200), 100), 3)

    def test_hand_seen_threshold(self):
        self.assertFalse(hand_seen(make_row(0, left=hand_points(1, 1, score=2.9))["kpts"], "L"))
        self.assertTrue(hand_seen(make_row(0, left=hand_points(1, 1, score=3.0))["kpts"], "L"))
        self.assertFalse(hand_seen(make_row(0)["kpts"], "R"))

    def test_box_dist(self):
        self.assertEqual(box_dist([0, 0, 10, 10], (5, 5)), 0)
        self.assertAlmostEqual(box_dist([0, 0, 10, 10], (13, 14)), 5.0)


if __name__ == "__main__":
    unittest.main()
