"""간격 실험 맞히는 정도(accuracy.py) 시험: 사진 처리 끝난 시각 짝짓기, 판정 부른 시각, 로봇이 알게 된 늦음."""
import json
import tempfile
import unittest
from pathlib import Path

from accuracy import delays, done_map, judge_times, score


class DoneMap(unittest.TestCase):
    def test_photo_time_to_the_time_its_processing_ended(self):
        photos = [{"video": "v", "due": 0.0, "end": 0.21}, {"video": "v", "due": 0.3, "end": 0.52}]
        raws = [{"t": 0.0}, {"t": 0.3}]
        self.assertEqual(done_map(photos, raws), {0.0: 0.21, 0.3: 0.52})

    def test_different_counts_stop(self):
        with self.assertRaises(ValueError):
            done_map([{"end": 0.2}], [{"t": 0.0}, {"t": 0.3}])


class JudgeTimes(unittest.TestCase):
    def test_start_times_without_failed_calls(self):
        judges = [{"start": 0.0, "error": None}, {"start": 0.4, "error": "TimeoutError()"}, {"start": 0.9, "error": None}]
        self.assertEqual(judge_times(judges), [0.0, 0.9])


class Delays(unittest.TestCase):
    """정답 신호마다 그 신호를 처음 낸 판단이 끝난 시각 − 정답 시각(로봇이 알게 된 늦음)."""

    def test_first_judgment_that_gave_the_signal(self):
        rows = [{"video": "v", "t": 10.0, "signals": []},
                {"video": "v", "t": 12.0, "signals": [{"at": 11, "trigger": "sat down(chair)", "by": "llm"}]},
                {"video": "v", "t": 14.0, "signals": [{"at": 11, "trigger": "sat down(chair)", "by": "llm"}]}]
        end_of = {("v", 10.0): 10.5, ("v", 12.0): 12.4, ("v", 14.0): 14.4}
        self.assertEqual(delays(rows, {"v": [[11, "sat down(chair)"], [30, "left seat(chair)"]]}, {}, end_of), {"v": [[11, "sat down(chair)", 1.4]]})

    def test_signal_more_than_two_seconds_off_does_not_count(self):
        rows = [{"video": "v", "t": 16.0, "signals": [{"at": 14, "trigger": "sat down(chair)", "by": "code"}]}]
        self.assertEqual(delays(rows, {"v": [[11, "sat down(chair)"]]}, {}, {("v", 16.0): 16.3}), {"v": []})

    def test_skipped_answer_signals_are_left_out(self):
        rows = [{"video": "v", "t": 2.0, "signals": [{"at": 0, "trigger": "person disappeared", "by": "code"}]}]
        self.assertEqual(delays(rows, {"v": [[0, "person disappeared"]]}, {}, {("v", 2.0): 2.3}), {"v": []})


class ScoreRepeats(unittest.TestCase):
    """12-08: 다시 묻기를 조건마다 3번 — acc/answers-<시험지>-<번>.jsonl을 하나씩 따로 채점한다."""

    def test_each_numbered_answer_file_is_scored(self):
        with tempfile.TemporaryDirectory() as d:
            cond = Path(d)
            (cond / "acc").mkdir()
            (cond / "judges.jsonl").write_text(json.dumps({"video": "kw-tv", "start": 2.0, "end": 2.5, "error": None}) + "\n", encoding="utf-8")
            row = json.dumps({"video": "kw-tv", "t": 2.0, "signals": [], "rejected": [], "raw": "{}"})
            for n in ("ours-1", "ours-2", "answer-1"):
                (cond / "acc" / f"answers-{n}.jsonl").write_text(row + "\n", encoding="utf-8")
            res = score(cond)
            saved = json.loads((cond / "acc" / "judge.json").read_text(encoding="utf-8"))
        self.assertEqual(sorted(res), ["answer-1", "ours-1", "ours-2"])
        self.assertEqual(sorted(saved), ["answer-1", "ours-1", "ours-2"])
        self.assertEqual(res["ours-2"]["판단 수"], 1)


if __name__ == "__main__":
    unittest.main()
