import unittest

from compare_vllm import picks, replay

P = {"system": "s", "head": "h", "obs": [(0.1, "00:00:00 start {a}"), (0.2, "00:00:00 start {a}\n00:00:00 start {b}"), (0.3, "")]}


class Replay(unittest.TestCase):
    def test_marks_new_lines_like_the_server(self):
        js = [{"obs_t": 0.1, "error": None}, {"obs_t": 0.2, "error": "x"}, {"obs_t": 0.2, "error": None}, {"obs_t": 0.3, "error": None}]
        users = [u for _, u in replay(P, js)]
        self.assertEqual(users[0], "h\n(new) 00:00:00 start {a}")
        self.assertEqual(users[1], "h\n00:00:00 start {a}\n(new) 00:00:00 start {b}")
        self.assertEqual(users[2], "h\n00:00:00 start {a}\n00:00:00 start {b}")   # 실패한 판단도 본 줄로 침(live_speed와 같음)
        self.assertEqual(users[3], "h\n(none)")


class Picks(unittest.TestCase):
    def test_reads_triggers_and_lines(self):
        raw = '{"triggers": [{"trigger": "b", "line": "y"}, {"trigger": "a", "line": "x"}], "look": null}'
        self.assertEqual(picks(raw), (["a", "b"], [("a", "x"), ("b", "y")]))
        self.assertEqual(picks('{"triggers": [], "look": null}'), ([], []))
        self.assertIsNone(picks("not json"))


if __name__ == "__main__":
    unittest.main()
