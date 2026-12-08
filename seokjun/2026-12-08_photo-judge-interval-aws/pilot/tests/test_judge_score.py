"""판정 AI 채점(judge_score.py) 시험."""
import unittest

from judge_score import (accepted, activities, balanced, format_failures, gold_of, judge, look_score, match_signals, predicted, self_picked, signal_diff_ci,
                         signals_of, state_at, state_scored)

DAY = {"activity": "drinking", "primary": [[0, 22, "unknown"], [23, 44, "drinking ongoing"], [45, 46, "drinking done"], [47, 48, "unknown"]],
       "also": [[15, 17, "drinking ongoing"]]}


class Score(unittest.TestCase):
    def test_state_at_uses_whole_seconds_both_ends(self):
        self.assertEqual(state_at(DAY, 22.0), "unknown")
        self.assertEqual(state_at(DAY, 23.0), "drinking ongoing")
        self.assertEqual(state_at(DAY, 44.0), "drinking ongoing")
        self.assertEqual(state_at(DAY, 46.0), "drinking done")

    def test_answer_picks_this_activity_or_unknown(self):
        self.assertEqual(predicted({"states": ["watching_tv ongoing", "drinking ongoing"]}, "drinking"), "drinking ongoing")
        self.assertEqual(predicted({"state": "drinking done"}, "drinking"), "drinking done")
        self.assertEqual(predicted({"state": "watching_tv ongoing"}, "drinking"), "unknown")
        self.assertEqual(predicted({}, "drinking"), "unknown")

    def test_two_second_lag_and_both_ok_spans(self):
        self.assertEqual(accepted(DAY, 24.0), {"drinking ongoing", "unknown"})   # 22초(바뀌기 전)도 맞음
        self.assertEqual(accepted(DAY, 30.0), {"drinking ongoing"})
        self.assertEqual(accepted(DAY, 16.0), {"unknown", "drinking ongoing"})   # 따르는 중

    def test_balanced_is_mean_of_per_answer_state_rates(self):
        rows = [("unknown", True), ("unknown", True), ("unknown", True), ("unknown", False), ("drinking ongoing", False)]
        self.assertAlmostEqual(balanced(rows), (0.75 + 0.0) / 2)


class TwoActivities(unittest.TestCase):
    """12-07: 한 영상에 활동이 둘이면(kw-s3 마시기·TV 보기) 활동마다 따로 맞음을 센다."""
    STATES = {"v": {"activities": {"drinking": {"primary": [[0, 10, "drinking ongoing"]], "also": []},
                                   "watching_tv": {"primary": [[0, 10, "unknown"]], "also": []}}},
              "w": DAY}

    def test_single_activity_day_is_one_activity(self):
        self.assertEqual(list(activities(DAY)), ["drinking"])
        self.assertEqual(sorted(activities(self.STATES["v"])), ["drinking", "watching_tv"])

    def test_each_activity_is_a_row_named_video_and_activity(self):
        rows = [{"video": "v", "t": 4.0, "states": ["drinking ongoing", "watching_tv ongoing"]},
                {"video": "w", "t": 30.0, "states": ["drinking ongoing"]}]
        self.assertEqual(judge(rows, self.STATES), [
            ("v drinking", 4.0, "drinking ongoing", "drinking ongoing", True),
            ("v watching_tv", 4.0, "unknown", "watching_tv ongoing", False),
            ("w", 30.0, "drinking ongoing", "drinking ongoing", True)])


class Skip(unittest.TestCase):
    """12-07: kw-s3 58.2~75.6초(로봇 역할 촬영자 손)의 신호·«look»은 세지 않는다."""
    SKIP = [(58.2, 75.6)]

    def test_signals_in_skip_window_are_not_counted(self):
        rows = [{"video": "v", "t": 72.0, "at": 71.0, "trigger": "person disappeared"},
                {"video": "v", "t": 88.0, "at": 87.0, "trigger": "person appeared"}]
        self.assertEqual(signals_of(rows, "v", skip=self.SKIP), [(87.0, "person appeared")])

    def test_named_skip_drops_only_those_signals(self):
        # 12-08 결정(카메라가 다른 곳을 비추면 모름): 그 동안 사람 사라짐·나타남·자리 신호만 세지 않는다
        rows = [{"video": "v", "t": 52.0, "at": 50.0, "trigger": "person disappeared"},
                {"video": "v", "t": 88.0, "at": 87.0, "trigger": "watching_tv started"}]
        skip = [(49.0, 88.0, ["person disappeared", "person appeared"])]
        self.assertEqual(signals_of(rows, "v", skip=skip), [(87.0, "watching_tv started")])

    def test_disappeared_at_video_start_is_not_counted(self):
        # 12-08: 영상 첫 장면에 사람이 없는 것은 사라짐이 아니다(본 적이 없다)
        rows = [{"video": "v", "t": 2.0, "at": 0.0, "trigger": "person disappeared"},
                {"video": "v", "t": 2.0, "at": 1.0, "trigger": "person appeared"}]
        self.assertEqual(signals_of(rows, "v"), [(1.0, "person appeared")])
        self.assertEqual(gold_of([[0, "person disappeared"], [1, "person appeared"]], []), [(1, "person appeared")])

    def test_look_asks_in_skip_window_are_not_false_asks(self):
        rows = [{"video": "v", "t": 72.0, "raw": '{"look": "is that a hand?"}'},
                {"video": "v", "t": 20.0, "raw": '{"look": "x"}'}]
        s = look_score(rows, [], skip={"v": self.SKIP})
        self.assertEqual((s["asks"], s["false_asks"]), (1, 1))


class Signals(unittest.TestCase):
    """10.2절: 같은 이름이 정답 시각 ±2초 안이면 맞음, 정답 하나에 하나만, 짝 없는 것은 가짜."""
    GOLD = [(11, "sat down(chair)"), (23, "drinking started"), (31, "left seat(chair)")]

    def test_name_and_two_seconds(self):
        hits, fake = match_signals([(12, "sat down(chair)"), (26, "drinking started"), (31, "left seat(chair)")], self.GOLD)
        self.assertEqual(hits, [True, False, True])
        self.assertEqual(fake, [(26, "drinking started")])   # 3초 늦음 = 놓침 + 가짜

    def test_one_prediction_per_answer(self):
        hits, fake = match_signals([(11, "sat down(chair)"), (12, "sat down(chair)")], self.GOLD)
        self.assertEqual(hits, [True, False, False])
        self.assertEqual(fake, [(12, "sat down(chair)")])

    def test_self_picked_only_when_llm_named_it_and_trigger_not_rejected(self):
        raw = '{"state": [], "trigger": "sat down(chair)", "evidence": {}}'
        self.assertTrue(self_picked({"trigger": "sat down(chair)", "raw": raw, "rejected": []}))
        self.assertTrue(self_picked({"trigger": "sat down(chair)", "raw": raw, "rejected": ["목록에 없는 상태: x"]}))
        # LLM이 none이라 했는데 코드 안전망이 낸 신호
        self.assertFalse(self_picked({"trigger": "sat down(chair)", "raw": '{"trigger": "none"}', "rejected": []}))
        # LLM 신호가 거절되고 코드가 같은 이름의 다른 변화를 냄
        self.assertFalse(self_picked({"trigger": "sat down(chair)", "raw": raw, "rejected": ["새 줄에 없는 변화로 고른 «sat down(chair)»"]}))
        self.assertFalse(self_picked({"trigger": "none", "raw": '{"trigger": "none"}', "rejected": []}))

    def test_signal_list_rows_give_every_signal_and_who_picked_it(self):
        """한 판단에 신호가 여럿(12-08 «signals»): 신호마다 시각·이름, 판정 AI가 고른 것만은 by == llm."""
        rows = [{"video": "v", "t": 100.0, "at": 98.0, "trigger": "watching_tv stopped", "rejected": [], "raw": "",
                 "signals": [{"at": 98.0, "trigger": "left seat(sofa)", "by": "llm"}, {"at": 98.0, "trigger": "watching_tv stopped", "by": "code"}]},
                {"video": "v", "t": 102.0, "at": 102.0, "trigger": "none", "rejected": [], "raw": "", "signals": []}]
        self.assertEqual(signals_of(rows, "v"), [(98.0, "left seat(sofa)"), (98.0, "watching_tv stopped")])
        self.assertEqual(signals_of(rows, "v", only_self=True), [(98.0, "left seat(sofa)")])

    def test_format_failures_are_unreadable_answers_and_evidence_of_the_wrong_shape(self):
        """답 형식 실패(목표 0번): 답을 못 읽음·LLM 실패, 근거 칸 비움·꼴 틀림. 정의와 다른 근거·새 줄에 없는 변화는 내용 잘못이라 안 셈."""
        rows = [{"rejected": ["답이 JSON이 아니다"]}, {"rejected": ["LLM 실패: timeout"]},
                {"rejected": ["«person disappeared»의 근거가 속성 꼴이 아니다: null", "«put down cup»의 근거가 관계 꼴이 아니다: null"]},
                {"rejected": ["«sat down(chair)»의 근거가 정의({person}{sitting_on}{chair} starts)와 다르다: {}", "새 줄에 없는 변화로 고른 «put down cup»"]},
                {"rejected": []}]
        self.assertEqual(format_failures(rows), 4)

    def test_diff_ci_is_zero_for_same_runs(self):
        gold = {"v": [(t, "x") for t in range(0, 60, 5)]}
        a = {"v": [True, False] * 6}
        d, ci = signal_diff_ci([a], [a], gold, n=200)
        self.assertEqual(d, 0.0)
        self.assertEqual(ci, [0.0, 0.0])


class Look(unittest.TestCase):
    """10.3절: 볼 곳마다 그 시각부터 4초 안 판단에서 «look»을 한 번이라도 적었나, 그 밖은 헛물음."""

    def test_spots_hit_and_false_asks(self):
        rows = [{"video": "v", "t": 12, "raw": '{"look": "did he stand up?"}'},
                {"video": "v", "t": 20, "raw": '{"look": null}'},
                {"video": "v", "t": 30, "raw": '{"look": "cup?"}'},
                {"video": "v", "t": 50, "raw": "not json"}]
        spots = [{"video": "v", "from": 13, "to": 15}, {"video": "v", "from": 26, "to": 26}, {"video": "v", "from": 40, "to": 41}]
        r = look_score(rows, spots)
        self.assertEqual(r["spots_hit"], 1)          # 26초 곳(26~30초 판단)만. 12초 물음은 13초 곳 앞
        self.assertEqual(r["spots"], 3)
        self.assertEqual(r["false_asks"], 1)         # 12초
        self.assertEqual(r["asks"], 2)


if __name__ == "__main__":
    unittest.main()


class SignalOnly(unittest.TestCase):
    """12-08: 신호만 답한 실행(answer signal)은 상태를 채점하지 않는다."""
    def test_signal_only_run_has_no_state_score(self):
        self.assertFalse(state_scored([{"answer": "signal", "trigger": "none"}, {"answer": "signal", "trigger": "sat down(chair)"}]))

    def test_state_runs_are_scored(self):
        self.assertTrue(state_scored([{"answer": "look", "trigger": "none"}]))
