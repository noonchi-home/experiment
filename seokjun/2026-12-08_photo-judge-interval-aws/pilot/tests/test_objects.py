"""물건 잇기: (가) 이번 사진에서 물건이 있을 자리를 먼저 그리고 (나) YOLO 상자를 겹치는 물건에 하나씩 붙이고
(다) 보이는 물건에서 손 뗌을 센다(12-07)."""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import OBJECTS  # noqa: E402
from objects import Memory  # noqa: E402
from tests.helpers import A, CUP_A, FakeWorld, det, hand_points, make_row, square  # noqa: E402

AIR = (600, 300, 640, 400)                                            # 공중의 병(상자 바닥 광선이 수평: 놓인 면 없음), 긴 변 100
GRIP_AIR = [(610, 320), (620, 340), (630, 360), (615, 380), (625, 390)]  # 병 윤곽 안 손가락 끝 5개
GRIP_CUP = [(490, 410), (500, 420), (510, 430), (495, 440), (505, 450)]  # 식탁 위 컵(CUP_A) 윤곽 안
FAR = hand_points(900, 700)                                           # 물건에서 먼 손, 손가락 끝 안 닿음


def grip_air(dx=0, dy=0):
    return hand_points(620 + dx, 350 + dy, [(x + dx, y + dy) for x, y in GRIP_AIR])


def grip_cup():
    return hand_points(500, 430, GRIP_CUP)


def alive(objs):
    return sorted(n for n, o in objs.items() if not o.gone)


class MemoryTest(unittest.TestCase):
    def setUp(self):
        self.m, self.t = Memory(OBJECTS, FakeWorld(A)), 0.0

    def step(self, dets=(), **k):
        objs = self.m.step(make_row(self.t, dets, **k))
        self.t = round(self.t + 0.1, 3)
        return {o.name: o for o in objs}

    def hold_bottle(self, n=5):
        for _ in range(n):
            objs = self.step([det("bottle", AIR)], left=grip_air())
        return objs

    def grab_cup(self):
        """식탁 위 컵(5장 동안 손 안 닿음)을 왼손으로 잡음(3장)."""
        for _ in range(5):
            self.step([det("cup", CUP_A)])
        for _ in range(3):
            objs = self.step([det("cup", CUP_A)], left=grip_cup())
        return objs

    # (나) 짝짓기
    def test_new_object_needs_five_photos(self):
        for _ in range(4):
            self.assertEqual(alive(self.step([det("cup", CUP_A)])), [])
        self.assertEqual(alive(self.step([det("cup", CUP_A)])), ["cup_1"])

    def test_box_where_the_hand_took_the_bottle_is_the_bottle_whatever_its_name(self):
        """kw-water2 14.4초: 손에 든 물병을 YOLO가 «컵»이라 불러도 손이 옮긴 물병 예상 자리와 겹치면 그 물병.
        이 상자 바닥 광선은 식탁 위 컵 자리에서 0.36m(집 안 자리로 고르면 컵이 됨)."""
        for _ in range(5):
            self.step([det("cup", CUP_A), det("bottle", AIR)], left=grip_air())
        moved = (560, 370, 600, 470)                                  # 손과 같이 왼쪽 40·아래 70
        for _ in range(6):
            objs = self.step([det("cup", CUP_A), det("cup", moved, conf=0.6)], left=grip_air(-40, 70))
        self.assertEqual(alive(objs), ["bottle_1", "cup_1"])
        self.assertEqual((objs["bottle_1"].box, objs["cup_1"].box), (list(moved), list(CUP_A)))
        self.assertIn("cup", objs["bottle_1"].votes)

    def test_box_at_an_object_already_matched_only_adds_a_vote(self):
        for _ in range(10):
            objs = self.step([det("bottle", AIR)], low=[{"cls": "cup", "conf": 0.17, "box": [598, 302, 641, 401]}])
        self.assertEqual(alive(objs), ["bottle_1"])
        self.assertIn("cup", objs["bottle_1"].votes)

    def test_far_same_class_is_new(self):
        for _ in range(5):
            objs = self.step([det("cup", (100, 400, 140, 500)), det("cup", (400, 400, 440, 500))])
        self.assertEqual(alive(objs), ["cup_1", "cup_2"])

    def test_hand_leaving_bottle_for_cup_leaves_cup_box_to_cup(self):
        """kw-water2 21.6초: 손가락이 식탁 위 물병을 떠나 옆 컵을 잡음. 물병을 못 찾은 사진에서도 컵 상자는 컵 것."""
        bottle = (560, 400, 590, 462.5)
        grip_b = [(565, 410), (575, 420), (585, 430), (570, 440), (580, 450)]
        for _ in range(5):
            self.step([det("cup", CUP_A), det("bottle", bottle)])
        for _ in range(3):
            self.step([det("cup", CUP_A), det("bottle", bottle)], left=hand_points(575, 430, grip_b))
        self.step([det("cup", CUP_A), det("bottle", bottle)], left=grip_cup())
        objs = self.step([det("cup", CUP_A)], left=grip_cup())
        self.assertEqual((objs["cup_1"].seen_now, objs["bottle_1"].seen_now), (True, False))

    # 잡음·(다) 손 뗌
    def test_fingers_on_cup_on_table_is_holding_and_cup_stays_put(self):
        """손가락 3개가 닿으면 식탁 위든 공중이든 잡고 있음. 손이 옮기기 전까지 집 안 자리는 그대로."""
        self.assertEqual(self.grab_cup()["cup_1"].held_by, "L")
        np.testing.assert_allclose(self.m.pos["cup_1"].xy, [2.0, 0.0], atol=1e-6)

    def test_hand_not_seen_while_object_seen_counts_as_let_go(self):
        self.hold_bottle()
        for _ in range(4):
            objs = self.step([det("bottle", AIR)])                    # 병은 보이는데 손이 안 보임
        self.assertEqual(objs["bottle_1"].held_by, "L")
        self.assertIsNone(self.step([det("bottle", AIR)])["bottle_1"].held_by)

    def test_held_object_unseen_stays_held(self):
        self.hold_bottle()
        for _ in range(30):
            objs = self.step([])
        self.assertEqual(objs["bottle_1"].held_by, "L")

    def test_cup_seen_again_after_person_left_is_put_down_there(self):
        """kw-water2 45.8~46.8초: 잡은 컵을 YOLO가 놓치는 사이 사람이 나감. 다시 보이고 손이 없으면 5장째 그 자리에 놓임."""
        self.grab_cup()
        for _ in range(8):
            self.step([], person=False)
        for _ in range(4):
            objs = self.step([det("cup", CUP_A)], person=False)
        self.assertEqual(objs["cup_1"].held_by, "L")
        objs = self.step([det("cup", CUP_A)], person=False)
        self.assertEqual((alive(objs), objs["cup_1"].held_by, objs["cup_1"].placed), (["cup_1"], None, "dining_table"))

    def test_let_go_after_five_photos_fingers_off_and_hand_away(self):
        self.grab_cup()
        for _ in range(4):
            objs = self.step([det("cup", CUP_A)], left=FAR)
        self.assertEqual(objs["cup_1"].held_by, "L")
        objs = self.step([det("cup", CUP_A)], left=FAR)
        self.assertEqual((objs["cup_1"].held_by, objs["cup_1"].placed), (None, "dining_table"))

    def test_fingers_off_but_hand_beside_keeps_holding(self):
        self.grab_cup()
        for _ in range(10):
            objs = self.step([det("cup", CUP_A)], left=hand_points(500, 430, [(560, 300)] * 5))
        self.assertEqual(objs["cup_1"].held_by, "L")

    def test_other_hand_holding_when_first_hand_leaves_takes_over(self):
        self.hold_bottle()
        for _ in range(3):
            self.step([det("bottle", AIR)], left=grip_air(), right=grip_air())
        self.assertEqual(self.step([det("bottle", AIR)], left=FAR, right=grip_air())["bottle_1"].held_by, "R")

    # (가) 이번 사진 윤곽
    def test_seen_object_view_is_its_outline(self):
        self.assertEqual(self.hold_bottle()["bottle_1"].view, square(*AIR))

    def test_hidden_held_object_follows_hand(self):
        self.hold_bottle()
        self.assertEqual(self.step([], left=grip_air(30, -20))["bottle_1"].view, square(630, 280, 670, 380))

    def test_hidden_held_object_without_hand_has_no_view(self):
        self.hold_bottle()
        o = self.step([])["bottle_1"]
        self.assertEqual((o.held_by, o.view), ("L", None))


if __name__ == "__main__":
    unittest.main()
