import unittest

from interval_tradeoff import practical, supp_info, supp_label


def r(name, hit, fake, busy, late=3.0):
    return {"조건": name, "판단 실패": 0, "맞힘": hit, "가짜": fake, "바쁜 시간 합(%)": busy, "늦음": late}


class SuppNameTest(unittest.TestCase):
    def test_photo_count_becomes_seconds(self):
        self.assertEqual(supp_info("p0.5-fixed2-hold2"), (0.5, "fixed2", 1.0, False))
        self.assertEqual(supp_info("p0.2-fixed2-hold1"), (0.2, "fixed2", 0.2, False))

    def test_seconds_and_simulation(self):
        self.assertEqual(supp_info("p0.1-fixed2-f1.0"), (0.1, "fixed2", 1.0, False))
        self.assertEqual(supp_info("p0.5-fixed2.5-hold2"), (0.5, "fixed2.5", 1.0, False))
        self.assertEqual(supp_info("p0.5-change-sim-f1.0"), (0.5, "change", 1.0, True))

    def test_label(self):
        self.assertEqual(supp_label(0.5, "change", 1.0, True), "0.5초 · 새 줄 생기면(모의) · 거르기 1.0초")


class PracticalTest(unittest.TestCase):
    def test_fake_goal_comes_before_hits(self):
        rows = [r("many-fakes", 58, 32, 50), r("few-fakes", 51, 5, 64), r("fewer-hits", 49, 4, 40)]
        steps, chosen = practical(rows, 1, 1)
        self.assertEqual(steps[0][1], ["few-fakes", "fewer-hits"])
        self.assertEqual(chosen["조건"], "few-fakes")

    def test_without_goal_starts_from_fewest_fakes(self):
        rows = [r("a", 58, 32, 50), r("b", 54, 11, 139), r("c", 55, 15, 127)]
        steps, chosen = practical(rows, 1, 1)
        self.assertEqual(chosen["조건"], "b")


if __name__ == "__main__":
    unittest.main()
