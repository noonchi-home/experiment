import unittest

from stalls import stalls


def j(ms, tokens, error=None):
    return {"ms": ms, "completion_tokens": tokens, "error": error}


class Stalls(unittest.TestCase):
    def test_slow_for_its_answer_length_counts(self):
        self.assertEqual(len(stalls([j(14786, 11)])), 1)        # 시범의 멈춤: 11토큰 답에 14.8초

    def test_long_answer_is_not_a_stall(self):
        self.assertEqual(stalls([j(3824, 318), j(700, 38)]), [])   # 시범에서 가장 긴 답 318토큰 3.8초

    def test_failed_call_is_not_counted(self):
        self.assertEqual(stalls([j(120000, None, "timeout")]), [])
