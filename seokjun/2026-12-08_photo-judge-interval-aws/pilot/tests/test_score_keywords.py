import unittest

from score_keywords import score


def result(spans, objects):
    """우리 줄 (atom, 시작, 끝|None) → keywords.py 결과 모양. 끝이 None이면 영상 끝까지 이어짐(ongoing)."""
    ev, on = [], []
    for atom, t0, t1 in spans:
        ev.append({"t": t0, "kind": "start", "atom": atom})
        if t1 is None:
            on.append({"since": t0, "atom": atom})
        else:
            ev.append({"t": t1, "kind": "end", "atom": atom})
    return {"video": "v", "objects": [{"name": n, "cls": c} for n, c in objects.items()], "events": ev, "ongoing": on}


ANS = {"video": "v", "objects": {"컵": "cup"},
       "spans": [{"s": "person", "r": "holding", "o": "컵", "t": [2.0, 6.0]},
                 {"s": "컵", "r": "placed_on", "o": "dining_table", "t": [6.0, 10.0]}],
       "unknown": [{"r": "looking_at", "t": [0.0, 10.0], "why": "눈 안 보임"}]}
SAME = [("{person}{holding}{cup_1}", 2.0, 6.0), ("{cup_1}{placed_on}{dining_table}", 6.0, None)]


class ScoreTest(unittest.TestCase):
    def test_video_end_from_result(self):
        """영상 끝 = 결과에 적힌 end(마지막 사진 + 사진 간격). 옛 결과는 사진 수 × 0.1초(12-08 전, 사진 간격 0.1초만 맞음)."""
        from score_keywords import video_end
        self.assertEqual(video_end({"end": 12.3, "photos": 41}), 12.3)
        self.assertAlmostEqual(video_end({"photos": 100}), 10.0)

    def test_renamed_object_lines_count_under_new_name(self):
        """이름 바꿈 줄({bottle_1}{renamed_to}{cup_1})을 판정 AI처럼 읽는다: 바꾸기 전 줄도 새 이름의 줄(12-07 2회차)."""
        res = result([("{person}{holding}{bottle_1}", 2.0, 6.0), ("{cup_1}{placed_on}{dining_table}", 6.0, None)], {"cup_1": "cup"})
        res["events"].append({"t": 5.0, "kind": "rename", "atom": "{bottle_1}{renamed_to}{cup_1}"})
        r = score(ANS, res, end=10.0)
        self.assertEqual((r["total"]["caught"], r["total"]["false_n"]), (2, 0))

    def test_same_lines_catch_all_with_no_error(self):
        r = score(ANS, result(SAME, {"cup_1": "cup"}), end=10.0)
        self.assertEqual((r["total"]["answer"], r["total"]["caught"]), (2, 2))
        self.assertEqual(r["total"]["false_n"], 0)
        self.assertEqual(r["keywords"]["holding"]["start_err"], [0.0])
        self.assertEqual(r["keywords"]["placed_on"]["end_err"], [0.0])   # 끝까지 이어진 줄은 영상 끝에서 끝남

    def test_start_late_by_0_3_gives_error_0_3(self):
        r = score(ANS, result([("{person}{holding}{cup_1}", 2.3, 6.0)] + SAME[1:], {"cup_1": "cup"}), end=10.0)
        self.assertEqual(r["keywords"]["holding"]["start_err"], [0.3])

    def test_error_within_0_2_counts_as_zero(self):
        r = score(ANS, result([("{person}{holding}{cup_1}", 2.2, 6.0)] + SAME[1:], {"cup_1": "cup"}), end=10.0)
        self.assertEqual(r["keywords"]["holding"]["start_err"], [0.0])

    def test_line_not_in_answer_is_one_false_line(self):
        r = score(ANS, result(SAME + [("{person}{mouth_on}{cup_1}", 7.0, 8.0)], {"cup_1": "cup"}), end=10.0)
        self.assertEqual(r["keywords"]["mouth_on"]["false_n"], 1)
        self.assertAlmostEqual(r["keywords"]["mouth_on"]["false_sec"], 1.0)

    def test_two_names_on_one_cup_is_one_split(self):
        lines = [("{person}{holding}{cup_1}", 2.0, 4.0), ("{person}{holding}{cup_2}", 4.0, 6.0), SAME[1]]
        r = score(ANS, result(lines, {"cup_1": "cup", "cup_2": "cup"}), end=10.0)
        self.assertEqual(r["names"]["컵"]["split"], 1)
        self.assertEqual(r["background_names"], [])   # 쪼개진 이름은 «정답에 없는 이름»에 또 세지 않음

    def test_name_check_only_needs_each_answer_object_paired(self):
        """같은 종류 다른 물건(싱크대 옆 다른 컵)이 정답 시간에 줄을 내도 정답 물건에 짝 이름이 있으면 통과(12-07).
        진짜 쪼개짐은 새 이름 줄이 채점에서 빠져 맞힘이 떨어지는 것으로 드러난다."""
        r = score(ANS, result(SAME + [("{cup_2}{placed_on}{sink}", 7.0, None)], {"cup_1": "cup", "cup_2": "cup"}), end=10.0)
        self.assertTrue(r["total"]["one_name"])

    def test_name_check_fails_when_answer_object_has_no_name(self):
        r = score(ANS, result([("{person}{holding}{remote_1}", 2.0, 6.0)], {"remote_1": "remote"}), end=10.0)
        self.assertFalse(r["total"]["one_name"])

    def test_line_inside_unknown_is_not_false(self):
        r = score(ANS, result(SAME + [("{person}{looking_at}{tv}", 3.0, 5.0)], {"cup_1": "cup"}), end=10.0)
        self.assertEqual(r["keywords"]["looking_at"]["false_n"], 0)
        self.assertAlmostEqual(r["keywords"]["looking_at"]["unknown_sec"], 10.0)

    def test_less_than_half_overlap_is_missed(self):
        r = score(ANS, result([("{person}{holding}{cup_1}", 4.2, 6.0)] + SAME[1:], {"cup_1": "cup"}), end=10.0)
        self.assertEqual(r["keywords"]["holding"]["caught"], 0)

    def test_gaze_with_two_answer_targets_accepts_either(self):
        ans = dict(ANS, unknown=[], spans=[{"s": "person", "r": "looking_at", "o": ["컵", "sink_counter"], "t": [1.0, 3.0]}])
        r = score(ans, result([("{person}{looking_at}{sink}", 1.0, 3.0)], {}), end=10.0)
        self.assertEqual(r["keywords"]["looking_at"]["caught"], 1)   # sink_counter와 sink는 같은 가구

    def test_twin_furniture_name_from_model_matches_yolo_name_in_answer(self):
        ans = dict(ANS, unknown=[], spans=[{"s": "컵", "r": "placed_on", "o": "sink", "t": [1.0, 3.0]}])
        r = score(ans, result([("{cup_1}{placed_on}{sink_counter}", 1.0, 3.0)], {"cup_1": "cup"}), end=10.0)
        self.assertEqual((r["keywords"]["placed_on"]["caught"], r["total"]["false_n"]), (1, 0))

    def test_twin_sofa_matches_couch_in_answer(self):
        ans = dict(ANS, unknown=[], spans=[{"s": "person", "r": "sitting_on", "o": "couch", "t": [1.0, 5.0]}])
        r = score(ans, result([("{person}{sitting_on}{sofa}", 1.0, 5.0)], {}), end=10.0)
        self.assertEqual((r["keywords"]["sitting_on"]["caught"], r["total"]["false_n"]), (1, 0))

    def test_twin_numbered_furniture_is_not_an_object_name(self):
        ans = dict(ANS, unknown=[], spans=[{"s": "person", "r": "sitting_on", "o": "bed", "t": [1.0, 5.0]}])
        r = score(ans, result([("{person}{sitting_on}{bed_single_2}", 1.0, 5.0)], {}), end=10.0)
        self.assertEqual(r["keywords"]["sitting_on"]["caught"], 1)
        self.assertEqual(r["background_names"], [])

    def test_unknown_with_object_only_excuses_that_object(self):
        ans = {"video": "v", "objects": {"컵": "cup", "물병": "bottle"},
               "spans": [{"s": "person", "r": "holding", "o": "컵", "t": [2.0, 6.0]},
                         {"s": "person", "r": "holding", "o": "물병", "t": [6.0, 8.0]}],
               "unknown": [{"r": "placed_on", "o": "컵", "t": [0.0, 10.0], "why": "컵이 처음 놓인 곳이 이름 목록에 없음"}]}
        lines = [("{person}{holding}{cup_1}", 2.0, 6.0), ("{person}{holding}{bottle_1}", 6.0, 8.0),
                 ("{cup_1}{placed_on}{sink}", 1.0, 2.0), ("{bottle_1}{placed_on}{sink}", 1.0, 2.0)]
        r = score(ans, result(lines, {"cup_1": "cup", "bottle_1": "bottle"}), end=10.0)
        self.assertEqual(r["keywords"]["placed_on"]["false_n"], 1)          # 물병 줄만 헛줄
        self.assertEqual(r["keywords"]["placed_on"]["false"][0]["s"], "물병")

    def test_background_object_line_is_not_counted(self):
        r = score(ANS, result(SAME + [("{person}{holding}{remote_1}", 1.0, 2.0)], {"cup_1": "cup", "remote_1": "remote"}), end=10.0)
        self.assertEqual(r["total"]["false_n"], 0)
        self.assertEqual(r["background_names"], ["remote_1"])

    def test_answer_span_without_start_is_not_scored(self):
        ans = dict(ANS, spans=ANS["spans"] + [{"s": "컵", "r": "placed_on", "o": "dining_table", "t": [None, 2.0]}])
        r = score(ans, result(SAME, {"cup_1": "cup"}), end=10.0)
        self.assertEqual((r["total"]["answer"], r["unscored"]), (2, 1))

    def test_moving_line_without_target(self):
        ans = dict(ANS, spans=[{"s": "컵", "r": "moving_up", "o": None, "t": [2.0, 3.0]}])
        r = score(ans, result([("{cup_1}{moving_up}", 2.0, 3.0), ("{person}{holding}{cup_1}", 2.0, 3.0)], {"cup_1": "cup"}), end=10.0)
        self.assertEqual(r["keywords"]["moving_up"]["caught"], 1)


if __name__ == "__main__":
    unittest.main()
