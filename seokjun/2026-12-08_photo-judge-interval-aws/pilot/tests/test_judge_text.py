"""판정 AI 시험지 만들기(judge_text.py) 시험. 앱 판단 글(main src/brain/keyword/text.ts KeywordGraph) 모양과 같게 나오는지 본다."""
import unittest

import numpy as np

from judge_text import (answer_spans, clock, current_of, current_state, hand_put, our_renames, our_spans, place_spans, render, runs, to_app,
                        tv_spans)


class TextShape(unittest.TestCase):
    def test_clock_is_hh_mm_ss_from_video_start_cut_down(self):
        self.assertEqual(clock(0.0), "00:00:00")
        self.assertEqual(clock(11.9), "00:00:11")
        self.assertEqual(clock(72.4), "00:01:12")

    def test_render_window_and_ongoing_like_the_app(self):
        spans = [("{person}{holding}{cup_2}", 2.2, 7.6), ("{cup_2}{placed_on}{dining_table}", 7.2, 49.0),
                 ("{person}{sitting_on}{dining_chair}", 11.5, 49.0), ("{person}{not_visible}", 0.0, 0.8)]
        text = render(spans, 12.0, end=49.0)
        self.assertEqual(text.split("\n"), [
            "00:00:02 start {person}{holding}{cup_2}",          # 10초 창 안(2.2 ≥ 2.0)
            "00:00:07 start {cup_2}{placed_on}{dining_table}",
            "00:00:07 end {person}{holding}{cup_2}",
            "00:00:11 start {person}{sitting_on}{dining_chair}",
            "[ongoing] {cup_2}{placed_on}{dining_table} since 00:00:07 (5s)",
            "[ongoing] {person}{sitting_on}{dining_chair} since 00:00:11 (1s)",
        ])

    def test_lines_older_than_ten_seconds_drop_and_open_end_has_no_end_line(self):
        spans = [("{person}{not_visible}", 0.0, 0.8), ("{cup_2}{placed_on}{dining_table}", 7.2, 49.0)]
        self.assertEqual(render(spans, 48.0, end=49.0), "[ongoing] {cup_2}{placed_on}{dining_table} since 00:00:07 (41s)")

    def test_ongoing_seconds_round_half_up_like_math_round(self):
        self.assertIn("(3s)", render([("{person}{standing_at}", 1.5, 9.0)], 4.0, end=9.0))


class FromKeywords(unittest.TestCase):
    def test_our_events_become_spans_and_renamed_is_dropped(self):
        kw = {"events": [{"t": 2.2, "kind": "start", "atom": "{person}{holding}{cup_2}"},
                         {"t": 3.0, "kind": "start", "atom": "{cup_2}{renamed_to}{cup_3}"},
                         {"t": 7.6, "kind": "end", "atom": "{person}{holding}{cup_2}"},
                         {"t": 7.2, "kind": "start", "atom": "{cup_2}{placed_on}{dining_table}"}],
              "ongoing": [{"since": 7.2, "atom": "{cup_2}{placed_on}{dining_table}"}]}
        self.assertEqual(sorted(our_spans(kw, end=49.0)),
                         [("{cup_2}{placed_on}{dining_table}", 7.2, 49.0), ("{person}{holding}{cup_2}", 2.2, 7.6)])

    def test_answer_names_become_class_ids_and_couch_is_sofa(self):
        ans = {"objects": {"컵": "cup", "물병": "bottle", "머그컵": "cup"},
               "spans": [{"s": "person", "r": "holding", "o": "물병", "t": [12.3, 15.0]},
                         {"s": "머그컵", "r": "placed_on", "o": "dining_table", "t": [1.0, 5.0]},
                         {"s": "person", "r": "looking_at", "o": ["컵", "물병"], "t": [2.0, 3.0]},
                         {"s": "person", "r": "sitting_on", "o": "couch", "t": [10.0, 40.0]},
                         {"s": "물병", "r": "moving_up", "o": None, "t": [13.4, 13.7]},
                         {"s": "person", "r": "standing_at", "o": None, "t": [1.2, 11.5]}]}
        self.assertEqual(answer_spans(ans), [
            ("{person}{holding}{bottle_1}", 12.3, 15.0), ("{cup_2}{placed_on}{dining_table}", 1.0, 5.0),
            ("{person}{looking_at}{cup_1}", 2.0, 3.0), ("{person}{sitting_on}{sofa}", 10.0, 40.0),
            ("{bottle_1}{moving_up}", 13.4, 13.7), ("{person}{standing_at}", 1.2, 11.5)])

    def test_same_line_split_only_by_unknown_stays_one_line(self):
        # 12-08: 카메라가 돌아 «모름»인 동안 줄은 이어진다(끝·새 시작 신호 없음)
        ans = {"objects": {},
               "spans": [{"s": "person", "r": "sitting_on", "o": "couch", "t": [37.0, 49.8]},
                         {"s": "person", "r": "sitting_on", "o": "couch", "t": [87.2, 98.6]},
                         {"s": "person", "r": "standing_at", "o": None, "t": [26.8, 36.4]},
                         {"s": "person", "r": "standing_at", "o": None, "t": [99.4, 105.2]}],
               "unknown": [{"r": "sitting_on", "t": [49.8, 87.2], "camera_away": True}, {"r": "sitting_on", "t": [58.2, 75.6]}]}
        self.assertEqual(sorted(answer_spans(ans)), [
            ("{person}{sitting_on}{sofa}", 37.0, 98.6),
            ("{person}{standing_at}", 26.8, 36.4), ("{person}{standing_at}", 99.4, 105.2)])

    def test_unknown_for_other_reasons_does_not_join(self):
        # 컵이 얼굴을 가려 모름(kw-water2 22.2~44초)은 카메라가 돈 것이 아니다 — 잇지 않는다
        ans = {"objects": {"컵": "cup"},
               "spans": [{"s": "person", "r": "looking_at", "o": "컵", "t": [21.6, 22.2]},
                         {"s": "person", "r": "looking_at", "o": "컵", "t": [44.0, 45.8]}],
               "unknown": [{"r": "looking_at", "t": [22.2, 44.0]}]}
        self.assertEqual(len(answer_spans(ans)), 2)


class Places(unittest.TestCase):
    def test_runs_join_same_values_and_skip_none(self):
        self.assertEqual(runs([(0.0, None), (0.1, "kitchen"), (0.2, "kitchen"), (0.3, "living"), (0.4, None)], end=0.5),
                         [("kitchen", 0.1, 0.3), ("living", 0.3, 0.4)])

    def test_person_room_only_while_visible_and_object_room_from_furniture_or_hand(self):
        samples = [(round(i * 0.1, 1), "kitchen") for i in range(50)]
        spans = [("{person}{not_visible}", 0.0, 1.0), ("{cup_2}{placed_on}{dining_table}", 0.0, 2.0),
                 ("{person}{holding}{cup_2}", 2.0, 3.0)]
        rooms = {"dining_table": "kitchen"}
        out = place_spans(spans, samples, rooms, end=5.0)
        self.assertIn(("{person}{kitchen}", 1.0, 5.0), out)
        self.assertIn(("{cup_2}{kitchen}", 0.0, 3.0), out)   # 식탁 위(부엌) 다음 손에(사람이 부엌) 이어서 한 줄

    def test_tv_line_follows_signal_times(self):
        self.assertEqual(tv_spans([15.2, 34.2], end=46.6), [
            ("{tv_living}{turned_off}{living_room}", 0.0, 15.2), ("{tv_living}{turned_on}{living_room}", 15.2, 34.2),
            ("{tv_living}{turned_off}{living_room}", 34.2, 46.6)])
        self.assertEqual(tv_spans([], end=49.0), [("{tv_living}{turned_off}{living_room}", 0.0, 49.0)])



class AppWords(unittest.TestCase):
    """12-07 결정: 식탁 의자는 chair, 컵·병을 싱크대 조리대에 놓으면 「싱크대에 넣음」(앱 트리거 낱말)."""

    def test_dining_chair_is_chair(self):
        self.assertEqual(to_app("{person}{sitting_on}{dining_chair}"), "{person}{sitting_on}{chair}")

    def test_other_lines_stay(self):
        for a in ("{bowl_1}{placed_on}{sink_counter}", "{cup_2}{placed_on}{dining_table}", "{person}{sitting_on}{sofa}",
                  "{person}{holding}{cup_2}", "{person}{mouth_on}{cup_2}", "{person}{not_visible}"):
            self.assertEqual(to_app(a), a)

    def test_our_words_are_kept(self):
        """12-07: 우리 낱말은 살리고 시험용 앱 사본이 읽게 고친다(pilot/judge-app.patch)."""
        for a in ("{person}{carrying}{cup_1}", "{person}{looking_at}{tv}", "{person}{standing_at}", "{cup_2}{moving_up}",
                  "{cup_2}{moving_down}"):
            self.assertEqual(to_app(a), a)


class HandPut(unittest.TestCase):
    """싱크대에 넣음은 사람이 손에서 놓은 컵만(조리대에 원래 있던 컵이 다시 보이는 것은 아님, kw-water2 38.7초 cup_1)."""

    def test_cup_put_down_from_hand_on_sink_counter_counts(self):
        spans = [("{person}{holding}{cup_2}", 21.0, 46.8), ("{cup_2}{placed_on}{sink_counter}", 46.4, 49.1)]
        self.assertEqual(sorted(hand_put(spans)), [("{cup_2}{inside}{sink}", 46.4, 49.1), ("{person}{holding}{cup_2}", 21.0, 46.8)])

    def test_cup_that_was_already_on_the_counter_stays_placed_on(self):
        spans = [("{cup_1}{placed_on}{sink_counter}", 0.4, 38.1), ("{cup_1}{placed_on}{sink_counter}", 38.7, 41.7),
                 ("{bottle_4}{placed_on}{sink_counter}", 44.5, 49.1)]
        self.assertEqual(sorted(hand_put(spans)), sorted(spans))


class Current(unittest.TestCase):
    PRIMARY = [[0, 22, "unknown"], [23, 29, "drinking ongoing"], [30, 46, "drinking done"], [47, 48, "unknown"]]

    def test_current_is_last_known_answer_state_up_to_the_previous_judgment(self):
        self.assertEqual(current_state(self.PRIMARY, 24.0), "idle")               # 22초까지는 모름뿐
        self.assertEqual(current_state(self.PRIMARY, 26.0), "drinking ongoing")   # 24초 판단 때 이미 마시는 중
        self.assertEqual(current_state(self.PRIMARY, 48.0), "drinking done")      # 끝의 모름은 건너뜀

    def test_two_activities_give_each_last_known_state(self):
        """kw-s3(12-07): 활동이 둘이면 [Current state]는 활동마다 아는 마지막 상태의 목록, 하나도 모르면 idle."""
        day = {"activities": {"drinking": {"primary": [[0, 19, "unknown"], [20, 49, "drinking ongoing"], [50, 86, "unknown"]]},
                              "watching_tv": {"primary": [[0, 37, "unknown"], [38, 49, "watching_tv ongoing"]]}}}
        self.assertEqual(current_of(day, 10.0), "idle")
        self.assertEqual(current_of(day, 24.0), ["drinking ongoing"])
        self.assertEqual(current_of(day, 42.0), ["drinking ongoing", "watching_tv ongoing"])
        self.assertEqual(current_of({"primary": self.PRIMARY}, 26.0), "drinking ongoing")


if __name__ == "__main__":
    unittest.main()


class Renames(unittest.TestCase):
    """이름 바꿈을 판정 AI에 알린다(12-07 결정 (12-08)): 창 안이면 «HH:MM:SS rename {옛}{renamed_to}{새}» 줄."""

    def test_rename_events_are_read(self):
        kw = {"events": [{"t": 94.1, "kind": "rename", "atom": "{laptop_1}{renamed_to}{book_1}"},
                         {"t": 2.2, "kind": "start", "atom": "{person}{holding}{cup_2}"}]}
        self.assertEqual(our_renames(kw), [(94.1, "{laptop_1}{renamed_to}{book_1}")])

    def test_rename_line_in_window_comes_before_lines_of_the_same_second(self):
        spans = [("{person}{holding}{laptop_1}", 90.0, 94.1), ("{person}{holding}{book_1}", 94.1, 99.0)]
        text = render(spans, 96.0, end=99.0, renames=[(94.1, "{laptop_1}{renamed_to}{book_1}")])
        self.assertEqual(text.splitlines()[:3], ["00:01:30 start {person}{holding}{laptop_1}",
                                                "00:01:34 rename {laptop_1}{renamed_to}{book_1}",
                                                "00:01:34 start {person}{holding}{book_1}"])   # 같은 시각은 생김 먼저(앱과 같음)

    def test_rename_older_than_window_drops(self):
        text = render([], 120.0, end=130.0, renames=[(94.1, "{laptop_1}{renamed_to}{book_1}")])
        self.assertNotIn("rename", text)


class Every(unittest.TestCase):
    def test_sheet_can_be_made_every_tenth_second(self):
        # 12-08 속도 시험: 판정 AI를 아무 때나 부르려면 0.1초마다 판단 글이 있어야 한다
        from judge_text import sheet
        ts = [q["t"] for q in sheet("kw-tv", "answer", every=0.1)][:3]
        self.assertEqual(ts, [0.1, 0.2, 0.3])


class Live(unittest.TestCase):
    """간격 실험(12-08 준비 작업 12번): 판단을 부른 시각에 알던 키워드 줄만 보인다."""
    KW = {"photos": 490, "end": 49.0, "events": [
        {"t": 2.2, "kind": "start", "atom": "{person}{holding}{cup_2}", "known": 3.0},
        {"t": 7.6, "kind": "end", "atom": "{person}{holding}{cup_2}", "known": 8.0}]}

    def test_known_by_keeps_lines_whose_photo_was_done(self):
        from judge_text import known_by
        done = {3.0: 3.4, 8.0: 8.3}   # 사진 시각 → 그 사진 처리가 끝난 시각
        ts = lambda T, d=done: [e["t"] for e in known_by(self.KW, T, d)["events"]]
        self.assertEqual(ts(3.3), [])
        self.assertEqual(ts(3.4), [2.2])
        self.assertEqual(ts(9.0), [2.2, 7.6])
        self.assertEqual(ts(9.0, {3.0: 3.4}), [2.2])   # 처리 기록이 없는 사진의 줄은 모른다
        self.assertEqual(ts(3.0, None), [2.2])          # 처리 시각이 없으면 사진 시각에 안다

    def test_live_sheet_shows_a_line_only_after_it_was_known(self):
        from judge_text import live_sheet
        hold = "{person}{holding}{cup_2}"
        qs = live_sheet("kw-water2", "ours", [2.9, 3.0, 7.9, 8.0], self.KW)
        self.assertEqual([q["t"] for q in qs], [2.9, 3.0, 7.9, 8.0])
        self.assertNotIn(hold, qs[0]["text"])
        self.assertIn(f"00:00:02 start {hold}", qs[1]["text"])
        self.assertIn(f"[ongoing] {hold} since 00:00:02", qs[2]["text"])   # 7.6초에 끝났지만 8.0초에 앎
        self.assertIn(f"00:00:07 end {hold}", qs[3]["text"])

    def test_live_answer_sheet_is_the_usual_sheet_at_those_times(self):
        from judge_text import live_sheet, sheet
        usual = {q["t"]: q["text"] for q in sheet("kw-tv", "answer")}
        live = live_sheet("kw-tv", "answer", [4.0, 10.0], self.KW | {"end": 46.5})
        self.assertEqual([q["text"] for q in live], [usual[4.0], usual[10.0]])
