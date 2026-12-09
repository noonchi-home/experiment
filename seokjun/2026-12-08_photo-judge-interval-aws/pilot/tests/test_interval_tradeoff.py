import unittest

from interval_tradeoff import SUPP, name_of, practical


def r(name, hit, fake, busy, late=3.0):
    return {"조건": name, "판단 실패": 0, "맞힘": hit, "가짜": fake, "바쁜 시간 합(%)": busy, "늦음": late}


class NameTest(unittest.TestCase):
    def test_supplementary_folder_gets_its_listed_name(self):
        self.assertEqual(name_of("p0.5-fixed2-new2"), SUPP["interval-supp-new/p0.5-fixed2-new2"][0])

    def test_main_condition_falls_back_to_main_label(self):
        self.assertNotIn("거르기", name_of("p0.5-fixed2.5"))

    def test_every_listed_interval_is_known(self):
        self.assertTrue(all(every in (0.1, 0.2, 0.5, 1.0) for _, _, every in SUPP.values()))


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
