"""긴 영상용 그날 FSM(answers/fsm.json fsm3-gaze) 시험: fsm3에 화살표 셋만 더함(12-08).
시선 신호는 «일어남·앉음»처럼 타이머만 움직이고 상태는 그대로 — TV 보기 끝은 tv off 또는 Timeout으로만."""
import json
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
OLD = json.load(open(HERE.parents[1] / "judge-model-size-2026-12-03" / "answer-fsm.json", encoding="utf-8"))["fsm3"]
NEW = json.load(open(HERE.parents[1] / "data" / "answers" / "fsm.json", encoding="utf-8"))["fsm3-gaze"]
ADDED = {
    "watching_tv ongoing": [{"on": ["watching_tv stopped"], "action": "Start_Timer", "to": "watching_tv ongoing"},
                            {"on": ["watching_tv started"], "action": "Stop_Timer", "to": "watching_tv ongoing"}],
    "drinking ongoing": [{"on": ["person disappeared"], "action": "Start_Timer", "to": "drinking ongoing"}],
}


class FsmGaze(unittest.TestCase):
    def test_new_is_old_plus_three_timer_arrows(self):
        old = {s["id"]: s for s in OLD["states"]}
        self.assertEqual([s["id"] for s in NEW["states"]], list(old))
        for s in NEW["states"]:
            extra = ADDED.get(s["id"], [])
            self.assertEqual(s["next"], old[s["id"]]["next"] + extra, s["id"])
            self.assertEqual({k: v for k, v in s.items() if k != "next"}, {k: v for k, v in old[s["id"]].items() if k != "next"})

    def test_tv_ends_only_by_tv_off_or_timeout(self):
        tv = next(s for s in NEW["states"] if s["id"] == "watching_tv ongoing")
        self.assertEqual(sorted(o for n in tv["next"] if n["to"] == "watching_tv done" for o in n["on"]), ["Timeout", "tv off"])


if __name__ == "__main__":
    unittest.main()
