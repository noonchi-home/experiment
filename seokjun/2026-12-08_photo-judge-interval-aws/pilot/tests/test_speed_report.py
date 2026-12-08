import unittest

from speed_report import summary


class Summary(unittest.TestCase):
    def test_dropped_share_counts_photos_that_were_due(self):
        photos = [{"total_ms": 60.0, "yolo_ms": 30.0, "rtmw_ms": 9.0, "gaze_ms": 21.0, "dropped_after": 1, "lag": 0.0},
                  {"total_ms": 140.0, "yolo_ms": 30.0, "rtmw_ms": None, "gaze_ms": None, "dropped_after": 0, "lag": 0.04}]
        s = summary(photos, [], [], dur=10.0)
        self.assertEqual(s["버린 사진(%)"], 33.3)   # 3장 중 1장
        self.assertEqual(s["rtmw 중간(ms)"], 9.0)   # 사람 없는 사진은 빼고
        self.assertEqual(s["초당 사진"], 0.2)

    def test_failed_judgments_are_counted_not_timed(self):
        judges = [{"ms": 900.0, "wait": 0.0, "error": None, "prompt_tokens": 2000},
                  {"ms": 120000.0, "wait": 1.0, "error": "timeout", "prompt_tokens": None}]
        s = summary([], judges, [], dur=60.0)
        self.assertEqual((s["판단 수"], s["판단 실패"], s["판단 중간(초)"], s["분당 판단"]), (2, 1, 0.9, 2.0))
