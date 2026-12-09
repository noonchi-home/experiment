import unittest

from gpu_replay import gpu_sheet


class GpuSheet(unittest.TestCase):
    def test_text_becomes_what_the_gpu_saw(self):
        sheet = [{"video": "v", "t": 2.0002, "fsm": "f", "current": "idle", "text": "다시 만든 글"},
                 {"video": "v", "t": 4.0001, "fsm": "f", "current": "idle", "text": "다시 만든 글"}]
        judges = [{"video": "v", "start": 2.0002, "obs_t": None}, {"video": "v", "start": 4.0001, "obs_t": 3.8}]
        prompts = {"v": {"obs": [[1.8, "1.8초 글"], [3.8, "3.8초 글"]]}}
        got = gpu_sheet(sheet, judges, prompts)
        self.assertEqual([q["text"] for q in got], ["", "3.8초 글"])
        self.assertEqual(got[1]["current"], "idle")


if __name__ == "__main__":
    unittest.main()
