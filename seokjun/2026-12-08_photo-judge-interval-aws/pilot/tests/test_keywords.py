import sys
import unittest

import numpy as np
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from keywords import Debounce, drop_moves_while_drinking, gaze_unknown, photo_atoms  # noqa: E402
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

    def test_lines_other_than_looking_wait_longer_to_end(self):
        # 12-08: 바라봄 말고 다른 줄은 1.0초(10장) 안 나와야 끝 — 컵을 나르는 중 YOLO가 0.5~1초 놓친 끊김(kw-reenter 78초)
        look = "{person}{looking_at}{tv}"
        d, ev = Debounce(5, 5, 10), []
        for i, on in enumerate([1] * 5 + [0] * 6 + [1] * 5):
            ev += d.step(round(i / 10, 3), {A, look} if on else set())
        self.assertEqual(ev, [(0.0, "start", A), (0.0, "start", look), (0.5, "end", look), (1.1, "start", look)])

    def test_start_time_from_state_that_already_waited(self):
        """잡음은 물건 기억이 이미 5장을 기다려 정하므로 잡고 있음 줄의 시작은 손가락이 처음 닿은 장(원칙 7)."""
        d, ev = Debounce(5, 5), []
        for i in range(5):
            ev += d.step(round(1.0 + i / 10, 3), {A}, since={A: 0.6})
        self.assertEqual(ev, [(0.6, "start", A)])

    def test_restart_soon_after_end_waits_longer(self):
        """12-09 보충(다시 시작 거르기): 끝난 지 recent_s 안에 다시 시작하면 restart_n장, 처음 시작은 start_n장."""
        d, ev = Debounce(1, 1, restart_n=2, recent_s=2.0), []
        for i, on in enumerate([1, 1, 0, 1, 0, 1, 1]):
            ev += d.step(i * 0.5, {A} if on else set())
        self.assertEqual(ev, [(0.0, "start", A), (1.0, "end", A), (2.5, "start", A)])

    def test_restart_long_after_end_needs_only_start_n(self):
        d, ev = Debounce(1, 1, restart_n=2, recent_s=2.0), []
        for i, on in enumerate([1, 0, 0, 0, 0, 0, 1]):
            ev += d.step(i * 0.5, {A} if on else set())
        self.assertEqual(ev, [(0.0, "start", A), (0.5, "end", A), (3.0, "start", A)])


class SecondsTest(unittest.TestCase):
    """줄 켜고 끄기는 장 수가 아니라 시간(0.5초, 12-08): 사진 간격을 바꿔도 같은 시간을 기다린다(간격 실험)."""

    def test_seconds_to_photos(self):
        from keywords_rules import photos
        self.assertEqual([photos(0.5, s) for s in (0.1, 0.2, 0.3, 0.5, 1.0)], [5, 3, 2, 1, 1])

    def test_photo_interval_from_rows(self):
        from keywords import photo_step
        self.assertAlmostEqual(photo_step([{"t": 0.0}, {"t": 0.3}, {"t": 0.6}, {"t": 1.2}, {"t": 1.5}]), 0.3)
        self.assertAlmostEqual(photo_step([{"t": 0.0}]), 0.1)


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
        row = {"kpts": eyes(), "gaze": None, "yolo": [PERSON], "yolo_low": []}
        self.assertEqual(gaze_unknown(row, [self.cup()], on), {TV_LINE, CUP_LINE})

    def test_gaze_outside_photo_keeps_every_looking_line(self):
        row = {"kpts": eyes(), "gaze": {"x": 5.0, "y": 5.0, "inout": 0.3}, "yolo": [PERSON], "yolo_low": []}
        self.assertEqual(gaze_unknown(row, [self.cup()], {TV_LINE, CUP_LINE}), {TV_LINE, CUP_LINE})

    def test_back_turned_keeps_object_lines_only(self):
        """눈이 안 보이면 가구만 판단하므로, 물건 바라봄은 모름."""
        row = {"kpts": eyes(1.0), "gaze": {"x": 5.0, "y": 5.0, "inout": 0.9}, "yolo": [PERSON], "yolo_low": []}
        self.assertEqual(gaze_unknown(row, [self.cup()], {TV_LINE, CUP_LINE}), {CUP_LINE})

    def test_eyes_seen_and_gaze_inside_keeps_nothing(self):
        row = {"kpts": eyes(5.0), "gaze": {"x": 5.0, "y": 5.0, "inout": 0.9}, "yolo": [PERSON], "yolo_low": []}
        self.assertEqual(gaze_unknown(row, [self.cup()], {TV_LINE, CUP_LINE}), set())

    def test_no_person_keeps_no_looking_line(self):
        """사람이 안 보이면 시선을 모르는 것이 아니라 볼 사람이 없음: 바라봄 줄도 다른 사람 줄처럼 끝을 센다
        (kw-s3 105초 나간 뒤 TV 바라봄이 끝까지 이어짐). 카메라가 돌아서 안 보이는 때는 person_keep이 따로 붙잡는다."""
        row = {"kpts": None, "gaze": None, "yolo": [], "yolo_low": []}
        self.assertEqual(gaze_unknown(row, [self.cup()], {TV_LINE, CUP_LINE}), set())


class WalkTest(unittest.TestCase):
    """서서 걷는 중(지난 1초 몸통 자리에 맞춘 직선 기울기가 0.6m/s 넘음)에는 바라봄을 안 친다(kw-s3 101~105초 걸어 나가며 TV 쪽을 향함)."""

    def walk(self, xs, dt=0.1):
        from keywords import Walk
        w = Walk()
        return [w.step(round(i * dt, 3), None if x is None else (x, 0.0, 1.0)) for i, x in enumerate(xs)]

    def test_standing_still_is_not_walking(self):
        self.assertEqual(self.walk([0.0, 0.01, 0.0, 0.02, 0.01, 0.0, 0.01, 0.02]), [False] * 8)

    def test_depth_jitter_is_not_walking(self):
        # 12-08: 깊이가 사진마다 ±0.2m 흔들림 — 0.5초 전 한 장과 비교하면 0.8m/s(kw-reenter 53~55초 서서 책 읽기 0.45~0.71m/s)
        self.assertEqual(self.walk([0.2 * (-1) ** i for i in range(15)]), [False] * 15)

    def test_one_metre_per_second_is_walking_after_0_7_seconds(self):
        out = self.walk([i * 0.1 for i in range(10)])
        self.assertEqual(out[:7], [False] * 7)          # 지난 자리가 아직 0.7초어치가 안 됨
        self.assertEqual(out[7:], [True] * 3)

    def test_slow_sway_is_not_walking(self):
        self.assertEqual(self.walk([i * 0.03 for i in range(10)]), [False] * 10)   # 0.3m/s

    def test_unknown_place_is_not_walking(self):
        self.assertEqual(self.walk([0.0, 0.1, None, 0.3, None, 0.5, None, 0.7, 0.8]), [False] * 7 + [True, True])

    def test_sparse_photos_use_the_photos_of_the_last_second(self):
        """사진 간격이 0.5초면 지난 1초의 3장, 1초면 2장으로 잰다."""
        self.assertEqual(self.walk([0.0, 0.5, 1.0], dt=0.5), [False, False, True])
        self.assertEqual(self.walk([0.0, 1.0], dt=1.0), [False, True])


class PlaceSeenTest(unittest.TestCase):
    """12-08: 사람이 안 보일 때 마지막 자리가 사진에 보이면 떠남, 안 보이면 모름."""

    class Cam:
        def __init__(self, px, d, s=1.0):
            self.px, self.d, self.w, self.h, self.s = px, d, 1280, 720, s   # s: 깊이 1단위가 몇 m(카메라 길 축척)

        def project(self, q):
            return self.px

        def depth(self, q):
            return self.d

    def test_place_in_photo_and_nothing_in_front_is_seen(self):
        from keywords import place_seen
        self.assertTrue(place_seen(self.Cam((640, 360), 3.0), lambda u, v: 3.1, (0, 0, 0)))

    def test_place_outside_photo_is_not_seen(self):
        from keywords import place_seen
        self.assertFalse(place_seen(self.Cam((-50, 360), 3.0), lambda u, v: 3.1, (0, 0, 0)))
        self.assertFalse(place_seen(self.Cam(None, 3.0), lambda u, v: 3.1, (0, 0, 0)))   # 카메라 뒤

    def test_wall_in_front_of_place_is_not_seen(self):
        from keywords import place_seen
        self.assertFalse(place_seen(self.Cam((100, 300), 3.0), lambda u, v: 1.2, (0, 0, 0)))   # 1.2m에 벽, 자리는 3m

    def test_no_depth_there_counts_as_seen(self):
        from keywords import place_seen
        self.assertTrue(place_seen(self.Cam((640, 360), 3.0), lambda u, v: None, (0, 0, 0)))

    def test_turned_away_keeps_person_lines_and_writes_no_not_visible(self):
        from keywords import person_keep
        on = {"{person}{sitting_on}{sofa}": 45.0, "{person}{looking_at}{tv}": 87.0, "{cup_1}{placed_on}{dining_table}": 6.0,
              "{person}{not_visible}": 105.4}   # 이미 켜진 «안 보임»도 모름 동안 이어진다
        atoms = {"{person}{not_visible}"}
        keep, out = person_keep(on, atoms, seen=False)
        self.assertEqual(keep, {"{person}{sitting_on}{sofa}", "{person}{looking_at}{tv}"})
        self.assertIn("{person}{not_visible}", out)   # 이미 켜진 «안 보임»은 이어 셈(가끔 잘못 잡힌 사람 한 장이 쌓여 끝나지 않게)
        keep, out = person_keep({"{person}{sitting_on}{sofa}": 45.0}, atoms, seen=False)
        self.assertNotIn("{person}{not_visible}", out)   # 새 «안 보임»은 안 씀
        keep, atoms = person_keep(on, {"{person}{not_visible}"}, seen=True)
        self.assertEqual((keep, atoms), (set(), {"{person}{not_visible}"}))

    def test_gone_kind_is_decided_on_the_first_photo_without_the_person(self):
        """사라진 첫 사진에서 마지막 자리가 보였으면 «떠남»: 그 뒤 카메라가 사람을 따라 돌아 자리가 화면 밖이 돼도 떠남
        (kw-water2 46.8초·kw-reenter 88.4초 걸어 나감). 첫 사진에서 안 보였으면 «모름»(카메라가 돎, kw-s3 50.4초),
        모름 동안 카메라가 돌아와 빈 자리를 보면 그때부터 떠남."""
        from keywords import Gone
        g = Gone()
        self.assertEqual([g.step(p, s) for p, s in [(True, False), (False, True), (False, False), (False, False)]],
                         [None, "left", "left", "left"])
        self.assertEqual([g.step(p, s) for p, s in [(True, False), (False, False), (False, False), (False, True), (False, False)]],
                         [None, "away", "away", "left", "left"])
        self.assertEqual([g.step(p, s) for p, s in [(False, False), (True, False)]], ["left", None])   # 다시 보이면 처음부터

    def test_place_within_half_a_body_of_the_side_is_not_seen(self):
        """몸 폭 절반(half픽셀)보다 좌우 끝에 가까우면 몸이 반 넘게 잘려 YOLO가 못 찾는다 — 거기서 안 보여도 떠남으로 치지 않는다
        (kw-s3 50.4초: 몸통 가운데가 화면 왼쪽 12픽셀, 사람 상자 폭 약 118픽셀, 카메라가 부엌 쪽으로 돎)."""
        from keywords import place_seen
        self.assertFalse(place_seen(self.Cam((12, 155), 1.67), lambda u, v: 1.67, (0, 0, 0), half=59))
        self.assertFalse(place_seen(self.Cam((1250, 155), 1.67), lambda u, v: 1.67, (0, 0, 0), half=59))
        self.assertTrue(place_seen(self.Cam((200, 155), 1.67), lambda u, v: 1.67, (0, 0, 0), half=59))

    def test_hiding_margin_is_in_metres(self):
        """깊이 지도는 카메라 길 단위(1단위 ≈ 4~6m)라 차이에 축척을 곱해 m로 비교한다(12-08 전에는 단위를 섞어 2~3m 앞이어야 가림)."""
        from keywords import place_seen
        self.assertFalse(place_seen(self.Cam((640, 360), 1.665, s=5.0), lambda u, v: 1.47, (0, 0, 0)))   # 0.98m 앞에 무언가
        self.assertTrue(place_seen(self.Cam((640, 360), 1.665, s=1.0), lambda u, v: 1.47, (0, 0, 0)))    # 0.2m 앞: 가림 아님

    def test_walking_out_is_left_even_if_the_place_is_out_of_view(self):
        """걷다가 사라지면 그 자리를 떠난 것(kw-water2 46.8초: 사람이 화면 오른쪽 끝으로 걸어 나감)."""
        from keywords import Gone
        g = Gone()
        self.assertEqual([g.step(True, walking=True), g.step(False, seen=False)], [None, "left"])
        g = Gone()
        self.assertEqual([g.step(True, walking=False), g.step(False, seen=False)], [None, "away"])


class DrinkingMoveTest(unittest.TestCase):
    """12-10 상식: 입에 댄 동안(마시는 중) 컵을 더 기울이는 것은 올라감·내려감이 아니다(네 영상 정답 기준, kw-s3 20.8~21.8초 헛줄)."""

    EV = [(19.6, "start", "{person}{mouth_on}{cup_1}", 19.6), (23.0, "end", "{person}{mouth_on}{cup_1}", 23.0)]

    def test_move_of_same_cup_while_mouth_on_is_dropped(self):
        moves = [(19.2, 19.6, "{cup_1}{moving_up}", 19.2, 19.6), (20.8, 21.8, "{cup_1}{moving_up}", 20.8, 21.8),
                 (23.0, 23.6, "{cup_1}{moving_down}", 23.0, 23.6)]
        self.assertEqual([m[:3] for m in drop_moves_while_drinking(moves, self.EV)],
                         [(19.2, 19.6, "{cup_1}{moving_up}"), (23.0, 23.6, "{cup_1}{moving_down}")])   # 입에 대기 전 듦·뗀 뒤 내림은 남김

    def test_move_of_other_object_is_kept(self):
        moves = [(21.0, 21.6, "{bottle_1}{moving_down}", 21.0, 21.6)]
        self.assertEqual(drop_moves_while_drinking(moves, self.EV), moves)

    def test_lift_running_into_drinking_is_cut_at_mouth_on(self):
        """kw-reenter 21.6~23.6초: 입으로 드는 줄이 마시는 중까지 이어짐 → 입에 댄 순간(22.4초)에서 끊음(정답 21.4~22.0)."""
        ev = [(22.4, "start", "{person}{mouth_on}{cup_1}", 22.4), (25.2, "end", "{person}{mouth_on}{cup_1}", 25.2)]
        moves = [(21.6, 23.6, "{cup_1}{moving_up}", 21.6, 23.4), (24.6, 26.4, "{cup_1}{moving_down}", 24.6, 26.2)]
        self.assertEqual(drop_moves_while_drinking(moves, ev),
                         [(21.6, 22.4, "{cup_1}{moving_up}", 21.6, 22.4), (25.2, 26.4, "{cup_1}{moving_down}", 25.2, 26.2)])

    def test_mouth_on_still_open_at_end_counts(self):
        moves = [(30.0, 30.6, "{cup_2}{moving_up}", 30.0, 30.6)]
        self.assertEqual(drop_moves_while_drinking(moves, [(29.0, "start", "{person}{mouth_on}{cup_2}", 29.0)]), [])
