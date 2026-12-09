import unittest

from interval_tradeoff import supp_info, supp_label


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


if __name__ == "__main__":
    unittest.main()
