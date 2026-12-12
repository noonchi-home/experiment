import unittest

from change_sim import change_calls


class ChangeCallsTest(unittest.TestCase):
    def test_calls_when_a_new_line_is_known(self):
        known = [(1.0, ""), (2.0, "00:00:02 a"), (3.0, "00:00:02 a")]
        self.assertEqual(change_calls(known, 10.0, lambda T: 0.5), [(2.0, 2.5)])

    def test_line_known_while_busy_is_asked_right_after(self):
        known = [(1.0, "00:00:01 a"), (1.5, "00:00:01 a\n00:00:01 b")]
        self.assertEqual(change_calls(known, 10.0, lambda T: 1.0), [(1.0, 2.0), (2.0, 3.0)])

    def test_head_lines_are_not_new_lines(self):
        known = [(1.0, "[Now]\n00:00:01 a"), (2.0, "[Now later]\n00:00:01 a")]
        self.assertEqual(change_calls(known, 10.0, lambda T: 0.5), [(1.0, 1.5)])

    def test_stops_at_video_end(self):
        known = [(1.0, "00:00:01 a"), (9.0, "00:00:01 a\n00:00:09 b")]
        self.assertEqual(change_calls(known, 5.0, lambda T: 0.5), [(1.0, 1.5)])


if __name__ == "__main__":
    unittest.main()
