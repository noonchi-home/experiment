import json
import tempfile
import unittest
from pathlib import Path

from interval_tables import split_times


def photo(start, total, rtmw=None):
    return {"video": "v", "start": start, "end": start + total / 1000, "total_ms": total, "yolo_ms": total / 2, "low_ms": 10.0,
            "rtmw_ms": rtmw, "gaze_ms": rtmw}


class SplitTimesTest(unittest.TestCase):
    def test_photos_overlapping_a_judge_call_count_as_busy(self):
        with tempfile.TemporaryDirectory() as t:
            d = Path(t)
            ps = [photo(0.0, 80), photo(0.5, 140, 13), photo(1.0, 150, 14), photo(2.0, 82)]
            (d / "photos.jsonl").write_text("".join(json.dumps(p) + "\n" for p in ps), encoding="utf-8")
            (d / "judges.jsonl").write_text(json.dumps({"video": "v", "start": 0.55, "end": 1.6}) + "\n", encoding="utf-8")
            res = split_times(d)
        self.assertEqual(res["쉴 때"][:2], (2, 81.0))
        self.assertEqual(res["돌 때"][:2], (2, 145.0))
        self.assertEqual(res["쉴 때"][4], None)          # 사람이 안 보인 사진만이면 RTMW 값 없음
        self.assertEqual(res["돌 때"][4], 13.5)

    def test_condition_without_judge_is_labelled_none(self):
        with tempfile.TemporaryDirectory() as t:
            d = Path(t)
            (d / "photos.jsonl").write_text(json.dumps(photo(0.0, 80)) + "\n", encoding="utf-8")
            self.assertEqual(list(split_times(d)), ["없음"])


if __name__ == "__main__":
    unittest.main()
