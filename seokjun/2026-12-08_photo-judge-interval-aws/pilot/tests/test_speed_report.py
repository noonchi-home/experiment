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
        self.assertEqual(s["사진 AI 바쁜 시간(%)"], 2.0)   # 0.2초 / 10초

    def test_failed_judgments_are_counted_not_timed(self):
        judges = [{"ms": 900.0, "wait": 0.0, "error": None, "prompt_tokens": 2000},
                  {"ms": 120000.0, "wait": 1.0, "error": "timeout", "prompt_tokens": None}]
        s = summary([], judges, [], dur=60.0)
        self.assertEqual((s["판단 수"], s["판단 실패"], s["판단 중간(초)"], s["분당 판단"]), (2, 1, 0.9, 2.0))
        self.assertEqual(s["판정 AI 바쁜 시간(%)"], 201.5)
        self.assertIn("판정 AI 멈춤", s)   # 120.9초 / 60초 — 실패한 부름도 시간을 씀


class Accuracy(unittest.TestCase):
    def test_keyword_and_judge_columns_from_acc_files(self):
        import json
        import tempfile
        from pathlib import Path
        from speed_report import accuracy
        with tempfile.TemporaryDirectory() as d:
            acc = Path(d)
            (acc / "keywords.json").write_text(json.dumps([{"total": {"caught": 7, "answer": 16, "false_n": 0}},
                                                           {"total": {"caught": 26, "answer": 31, "false_n": 2}}]), encoding="utf-8")
            run = lambda hit, fake, late: {"앱이 낸 신호": {"맞음": f"{hit}/64", "가짜": fake}, "형식 실패": 0, "늦음": {"가운데": late}}
            (acc / "judge.json").write_text(json.dumps({"ours-1": run(58, 11, 1.2), "ours-2": run(57, 12, 1.4), "ours-3": run(58, 11, 1.3),
                                                        "answer-1": run(64, 0, 0.9)}), encoding="utf-8")
            s = accuracy(acc)
        self.assertEqual(s["키워드 잡음"], "33/47")
        self.assertEqual(s["키워드 헛줄"], 2)
        self.assertEqual(s["우리 신호 맞음"], "58·57·58/64")
        self.assertEqual(s["우리 가짜"], "11·12·11")
        self.assertEqual(s["우리 늦음 가운데(초)"], 1.3)   # 세 번 가운데 값의 가운데
        self.assertEqual(s["정답 신호 맞음"], "64/64")
        self.assertEqual(s["정답 형식 실패"], 0)

    def test_no_acc_folder_gives_no_columns(self):
        from pathlib import Path
        from speed_report import accuracy
        self.assertEqual(accuracy(Path("없는 폴더")), {})
