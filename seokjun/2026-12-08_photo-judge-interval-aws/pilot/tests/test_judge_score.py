"""판정 AI 채점(judge_score.py) 시험."""
import unittest

from judge_score import accepted, balanced, predicted, state_at

DAY = {"activity": "drinking", "primary": [[0, 22, "unknown"], [23, 44, "drinking ongoing"], [45, 46, "drinking done"], [47, 48, "unknown"]],
       "also": [[15, 17, "drinking ongoing"]]}


class Score(unittest.TestCase):
    def test_state_at_uses_whole_seconds_both_ends(self):
        self.assertEqual(state_at(DAY, 22.0), "unknown")
        self.assertEqual(state_at(DAY, 23.0), "drinking ongoing")
        self.assertEqual(state_at(DAY, 44.0), "drinking ongoing")
        self.assertEqual(state_at(DAY, 46.0), "drinking done")

    def test_answer_picks_this_activity_or_unknown(self):
        self.assertEqual(predicted({"states": ["watching_tv ongoing", "drinking ongoing"]}, "drinking"), "drinking ongoing")
        self.assertEqual(predicted({"state": "drinking done"}, "drinking"), "drinking done")
        self.assertEqual(predicted({"state": "watching_tv ongoing"}, "drinking"), "unknown")
        self.assertEqual(predicted({}, "drinking"), "unknown")

    def test_two_second_lag_and_both_ok_spans(self):
        self.assertEqual(accepted(DAY, 24.0), {"drinking ongoing", "unknown"})   # 22초(바뀌기 전)도 맞음
        self.assertEqual(accepted(DAY, 30.0), {"drinking ongoing"})
        self.assertEqual(accepted(DAY, 16.0), {"unknown", "drinking ongoing"})   # 따르는 중

    def test_balanced_is_mean_of_per_answer_state_rates(self):
        rows = [("unknown", True), ("unknown", True), ("unknown", True), ("unknown", False), ("drinking ongoing", False)]
        self.assertAlmostEqual(balanced(rows), (0.75 + 0.0) / 2)


if __name__ == "__main__":
    unittest.main()
