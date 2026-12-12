import unittest

from interval_report import label


class Label(unittest.TestCase):
    def test_condition_names_read_in_korean(self):
        self.assertEqual(label("p0.2-fixed2"), "사진 0.2초 · 2초마다")
        self.assertEqual(label("p1.0-change"), "사진 1.0초 · 새 줄 생기면")
        self.assertEqual(label("base-photo0.1"), "사진 AI만 0.1초")
        self.assertEqual(label("base-judge-continuous"), "판정 AI만 · 끝나자마자 다음")
        self.assertEqual(label("redo-again-p0.2-fixed2"), "다시 돌림: 반복 확인: 사진 0.2초 · 2초마다")
