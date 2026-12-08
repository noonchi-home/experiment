import sys
import unittest

import numpy as np
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from keywords import Debounce, gaze_unknown, photo_atoms  # noqa: E402
from objects import Obj  # noqa: E402

A = "{person}{holding}{bottle_1}"


def feed(pattern):
    """pattern: 1이면 그 사진에 A가 있음, 0이면 없음. 0.1초 간격."""
    d, ev = Debounce(5, 5), []
    for i, on in enumerate(pattern):
        ev += d.step(round(i / 10, 3), {A} if on else set())
    return ev


class DebounceTest(unittest.TestCase):
    def test_blip_of_three_makes_no_line(self):
        self.assertEqual(feed([1, 1, 1, 0, 0, 0, 0, 0]), [])

    def test_start_at_first_photo(self):
        self.assertEqual(feed([1] * 10), [(0.0, "start", A)])

    def test_gap_of_four_does_not_end(self):
        self.assertEqual(feed([1] * 5 + [0] * 4 + [1] * 3), [(0.0, "start", A)])

    def test_end_at_first_missing(self):
        self.assertEqual(feed([1] * 5 + [0] * 5), [(0.0, "start", A), (0.5, "end", A)])

    def test_start_time_from_state_that_already_waited(self):
        """잡음은 물건 기억이 이미 5장을 기다려 정하므로 잡고 있음 줄의 시작은 손가락이 처음 닿은 장(원칙 7)."""
        d, ev = Debounce(5, 5), []
        for i in range(5):
            ev += d.step(round(1.0 + i / 10, 3), {A}, since={A: 0.6})
        self.assertEqual(ev, [(0.6, "start", A)])


class AtomsTest(unittest.TestCase):
    def test_hand_on_cup_on_table_is_holding(self):
        """손이 닿아 있으면 잡고 있음(만짐을 따로 두지 않음, 12-06 결정). 물건 기억이 놓였다고 하면(placed) 놓여 있음도 같이."""
        o = Obj("cup_1", "cup", {"cup": 1.0}, [0, 0, 10, 10], [[0, 0], [10, 0], [10, 10]], 0.0, 0.0,
                held_by="R", placed="dining table")
        atoms = photo_atoms({"kpts": None, "gaze": None, "yolo": [PERSON], "yolo_low": []}, [o])
        self.assertEqual(atoms, {"{person}{holding}{cup_1}", "{cup_1}{placed_on}{dining_table}"})

    def test_gaze_on_hidden_cup_drawn_from_memory_is_looking_at(self):
        """바라봄도 이번 사진 윤곽(view)을 본다: YOLO가 못 찾은 컵도 기억으로 그린 자리에 시선이 닿으면 바라봄."""
        o = Obj("cup_1", "cup", {"cup": 1.0}, [0, 0, 10, 10], [[900, 900], [910, 900], [910, 910]], 0.0, 0.0,
                seen_now=False, view=[[0, 0], [10, 0], [10, 10], [0, 10]])
        row = {"kpts": eyes(), "yolo": [], "yolo_low": [], "gaze": {"x": 5.0, "y": 5.0, "inout": 0.9}}
        self.assertIn("{person}{looking_at}{cup_1}", photo_atoms(row, [o]))

    def gaze_row(self, eye_score):
        cup_o = Obj("cup_1", "cup", {"cup": 1.0}, [0, 0, 10, 10], [[0, 0], [10, 0], [10, 10], [0, 10]], 0.0, 0.0)
        cup_o.view = cup_o.poly
        tv = {"cls": "tv", "conf": 0.9, "box": [0, 0, 20, 20]}
        row = {"kpts": eyes(eye_score), "yolo": [PERSON, tv], "yolo_low": [], "gaze": {"x": 5.0, "y": 5.0, "inout": 0.9}}
        return photo_atoms(row, [cup_o])

    def test_gaze_with_eyes_seen_hits_objects_and_furniture(self):
        a = self.gaze_row(5.0)
        self.assertTrue({"{person}{looking_at}{cup_1}", "{person}{looking_at}{tv}"} <= a)

    def test_gaze_with_back_turned_hits_furniture_only(self):
        """두 눈이 안 보이면(뒤돌아 있음) 가구만(12-06, kw-tv TV를 뒷모습으로 봄)."""
        a = self.gaze_row(1.0)
        self.assertIn("{person}{looking_at}{tv}", a)
        self.assertNotIn("{person}{looking_at}{cup_1}", a)


PERSON = {"cls": "person", "conf": 0.9, "box": [0, 0, 10, 10]}


class NotVisibleTest(unittest.TestCase):
    """사람 감지가 없는 사진은 사람 안 보임(5장 이어지면 줄, 원칙 7)."""

    def test_no_person_is_not_visible(self):
        row = {"kpts": None, "gaze": None, "yolo": [], "yolo_low": []}
        self.assertEqual(photo_atoms(row, []), {"{person}{not_visible}"})

    def test_person_seen_is_not(self):
        row = {"kpts": None, "gaze": None, "yolo": [{"cls": "person", "conf": 0.9, "box": [0, 0, 10, 10]}], "yolo_low": []}
        self.assertNotIn("{person}{not_visible}", photo_atoms(row, []))


def eyes(score=5.0):
    """133점 중 두 눈(1·2번)만 둔다."""
    k = [[0.0, 0.0, 0.0] for _ in range(133)]
    k[1], k[2] = [490.0, 100.0, score], [510.0, 100.0, score]
    return k


def face_kpts(hand_at, hand_score=5.0):
    """얼굴 높이 100픽셀(얼굴 점 y 250~350), 입 가운데 (500, 300), 오른손 21점 모두 hand_at."""
    k = [[0.0, 0.0, 0.0] for _ in range(133)]
    for n, i in enumerate(range(23, 71)):
        k[i] = [500.0, 250.0 + 100.0 * n / 47, 5.0]
    for i in range(71, 91):
        k[i] = [500.0, 300.0, 5.0]
    for i in range(112, 133):
        k[i] = [hand_at[0], hand_at[1], hand_score]
    return k


def cup(poly, **kw):
    """view(이번 사진 윤곽)를 안 주면 YOLO가 지금 찾은 것으로 보고 poly와 같게."""
    kw.setdefault("view", poly)
    return Obj("cup_1", "cup", {"cup": 1.0}, [0, 0, 10, 10], poly, 0.0, 0.0, **kw)


class MouthTest(unittest.TestCase):
    """입에 댐 = 잡고 있는(손이 닿은) 물건의 윤곽 안에 입술 점이 하나라도 있음(닿음). 숫자 없음(12-06, 12-07 입술로)."""
    IN = [[480, 280], [560, 280], [560, 320], [480, 320]]     # 입 가운데 (500, 300)을 덮는 윤곽
    NEAR = [[505, 280], [560, 280], [560, 320], [505, 320]]   # 입 가운데에서 5픽셀(얼굴 높이의 0.05) 밖
    FAR = [[900, 900], [910, 900], [910, 910]]                # 입에서 먼 윤곽

    def atoms(self, obj, hand_at=(900.0, 900.0)):
        return photo_atoms({"kpts": face_kpts(hand_at), "gaze": None, "yolo": [PERSON], "yolo_low": []}, [obj])

    def test_mouth_inside_held_cup_outline_is_mouth_on(self):
        self.assertIn("{person}{mouth_on}{cup_1}", self.atoms(cup(self.IN, held_by="R")))

    def test_mouth_just_outside_outline_is_not(self):
        self.assertNotIn("{person}{mouth_on}{cup_1}", self.atoms(cup(self.NEAR, held_by="R")))

    def lips_atoms(self, obj):
        """입술 바깥 점 12개(71~82번)를 입 가운데 (500, 300) 둘레 좌우 ±20, 위아래 ±8픽셀 타원에 둠."""
        k = face_kpts((900.0, 900.0))
        for n, i in enumerate(range(71, 83)):
            a = 2 * np.pi * n / 12
            k[i] = [500.0 + 20.0 * np.cos(a), 300.0 + 8.0 * np.sin(a), 5.0]
        return photo_atoms({"kpts": k, "gaze": None, "yolo": [PERSON], "yolo_low": []}, [obj])

    def test_cup_touching_lip_corner_is_mouth_on(self):
        """kw-water2 23.4~27.9초(옆에서 찍음): 컵이 입을 가리지 않고 입술 끝에 닿아 입 가운데는 윤곽 가장자리(−1~+1px).
        입술 점 하나라도 잡은 컵 윤곽 안이면 입에 댐(12-07 3회차)."""
        self.assertIn("{person}{mouth_on}{cup_1}", self.lips_atoms(cup(self.NEAR, held_by="R")))

    def test_cup_beside_lips_not_touching_is_not(self):
        beside = [[525, 280], [580, 280], [580, 320], [525, 320]]   # 입술 오른쪽 끝(520)에서 5픽셀 밖
        self.assertNotIn("{person}{mouth_on}{cup_1}", self.lips_atoms(cup(beside, held_by="R")))

    def test_cup_no_hand_touches_is_not_even_with_mouth_inside(self):
        # kw-water2 10.3~10.9초: 식탁 위 컵 옆으로 얼굴을 숙여 사진에서 입이 컵 윤곽에 겹침
        self.assertNotIn("{person}{mouth_on}{cup_1}", self.atoms(cup(self.IN)))

    def test_hand_at_mouth_without_outline_on_mouth_is_not(self):
        self.assertNotIn("{person}{mouth_on}{cup_1}", self.atoms(cup(self.FAR, held_by="R"), hand_at=(500.0, 300.0)))

    def test_cup_with_no_view_is_not(self):
        """이번 사진에서 어디 있는지 모르면(손도 안 보임) 입에 댐 아님."""
        self.assertNotIn("{person}{mouth_on}{cup_1}", self.atoms(cup(self.IN, held_by="R", seen_now=False, view=None)))

    def test_hidden_cup_drawn_on_mouth_is_mouth_on(self):
        """YOLO가 못 찾았어도 기억으로 그린 윤곽(view)이 입을 덮으면 입에 댐(12-07)."""
        self.assertIn("{person}{mouth_on}{cup_1}", self.atoms(cup(self.FAR, held_by="R", seen_now=False, view=self.IN)))


if __name__ == "__main__":
    unittest.main()


TV_LINE, CUP_LINE = "{person}{looking_at}{tv}", "{person}{looking_at}{cup_1}"


class GazeUnknownTest(unittest.TestCase):
    """시선을 모르면 바라봄 줄은 «안 봄»이 아니라 «모름»: 끝 세기에 안 넣는다(12-04 결정 (12-08))."""

    def test_unknown_photos_do_not_end_a_line(self):
        d, ev = Debounce(5, 5), []
        for i in range(5):
            ev += d.step(round(i / 10, 3), {TV_LINE})
        for i in range(5, 40):                          # 3.5초 동안 모름
            ev += d.step(round(i / 10, 3), set(), keep={TV_LINE})
        self.assertEqual(ev, [(0.0, "start", TV_LINE)])

    def test_known_not_looking_after_unknown_ends_at_first_known_photo(self):
        d, ev = Debounce(5, 5), []
        for i in range(5):
            ev += d.step(round(i / 10, 3), {TV_LINE})
        for i in range(5, 10):
            ev += d.step(round(i / 10, 3), set(), keep={TV_LINE})
        for i in range(10, 15):                         # 확실히 다른 곳을 봄
            ev += d.step(round(i / 10, 3), set())
        self.assertEqual(ev, [(0.0, "start", TV_LINE), (1.0, "end", TV_LINE)])

    def cup(self):
        o = Obj("cup_1", "cup", {"cup": 1.0}, [0, 0, 10, 10], [[0, 0], [10, 0], [10, 10], [0, 10]], 0.0, 0.0)
        o.view = o.poly
        return o

    def test_no_gaze_result_keeps_every_looking_line(self):
        on = {TV_LINE, CUP_LINE, A}
        row = {"kpts": eyes(), "gaze": None}
        self.assertEqual(gaze_unknown(row, [self.cup()], on), {TV_LINE, CUP_LINE})

    def test_gaze_outside_photo_keeps_every_looking_line(self):
        row = {"kpts": eyes(), "gaze": {"x": 5.0, "y": 5.0, "inout": 0.3}}
        self.assertEqual(gaze_unknown(row, [self.cup()], {TV_LINE, CUP_LINE}), {TV_LINE, CUP_LINE})

    def test_back_turned_keeps_object_lines_only(self):
        """눈이 안 보이면 가구만 판단하므로, 물건 바라봄은 모름."""
        row = {"kpts": eyes(1.0), "gaze": {"x": 5.0, "y": 5.0, "inout": 0.9}}
        self.assertEqual(gaze_unknown(row, [self.cup()], {TV_LINE, CUP_LINE}), {CUP_LINE})

    def test_eyes_seen_and_gaze_inside_keeps_nothing(self):
        row = {"kpts": eyes(5.0), "gaze": {"x": 5.0, "y": 5.0, "inout": 0.9}}
        self.assertEqual(gaze_unknown(row, [self.cup()], {TV_LINE, CUP_LINE}), set())
