import unittest

from pick_best import effective, noise, pick


def r(name, hit, fake, busy, late, fail=0):
    return {"조건": name, "판단 실패": fail, "맞힘": hit, "가짜": fake, "바쁜 시간 합(%)": busy, "늦음": late}


class Pick(unittest.TestCase):
    def test_rule_order_failure_hits_fakes_busy_latency(self):
        rows = [r("p0.1-continuous", 60, 9, 200.0, 1.0, fail=1),   # 판단 실패 → 빠짐(맞힘이 가장 좋아도)
                r("p0.2-fixed2", 58, 10, 90.0, 2.0),
                r("p0.2-change", 57, 11, 80.0, 1.8),             # 맞힘 58과 차이 1 ≤ 흔들림 1 → 같은 수준
                r("p0.5-change", 55, 3, 30.0, 2.5),              # 맞힘 차이 3 > 흔들림 → 빠짐(가짜가 적어도)
                r("p0.2-fixed2.5", 58, 13, 70.0, 2.2)]           # 가짜 13 > 10 + 흔들림 2 → 빠짐
        steps, chosen = pick(rows, 1, 2)
        self.assertEqual([s[1] for s in steps], [["p0.2-fixed2", "p0.2-change", "p0.5-change", "p0.2-fixed2.5"],
                                                 ["p0.2-fixed2", "p0.2-change", "p0.2-fixed2.5"],
                                                 ["p0.2-fixed2", "p0.2-change"],
                                                 ["p0.2-change"], ["p0.2-change"]])
        self.assertEqual(chosen["조건"], "p0.2-change")

    def test_latency_breaks_exact_busy_tie_and_missing_latency_goes_last(self):
        rows = [r("a", 50, 5, 40.0, None), r("b", 50, 5, 40.0, 2.0), r("c", 50, 5, 40.0, 1.5)]
        self.assertEqual(pick(rows, 0, 0)[1]["조건"], "c")


class Effective(unittest.TestCase):
    def test_rerun_replaces_stalled_condition_and_is_not_listed_twice(self):
        rows = [r("p0.2-change", 4, 5, 112.0, 3.5), r("redo-p0.2-change", 6, 5, 100.0, 2.0), r("p0.2-fixed2", 4, 5, 100.0, 3.0)]
        out = effective(rows)
        self.assertEqual([(x["조건"], x["맞힘"], x.get("다시 돌림")) for x in out], [("p0.2-change", 6, True), ("p0.2-fixed2", 4, None)])


class Noise(unittest.TestCase):
    def test_largest_difference_between_repeat_pairs(self):
        rows = [r("p0.1-continuous", 58, 10, 0, 0), r("again-p0.1-continuous", 56, 11, 0, 0),
                r("p0.2-fixed2", 57, 9, 0, 0), r("again-p0.2-fixed2", 58, 12, 0, 0)]
        self.assertEqual(noise(rows), (2, 3))

    def test_missing_repeat_is_an_error(self):
        with self.assertRaises(ValueError):
            noise([r("p0.1-continuous", 58, 10, 0, 0)])


if __name__ == "__main__":
    unittest.main()
