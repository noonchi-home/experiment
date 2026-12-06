import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import FURNITURE, OBJECTS  # noqa: E402
from objects import Memory  # noqa: E402
from tests.helpers import det, hand_points, make_row, square  # noqa: E402

BOTTLE = (600, 400, 640, 500)                       # 긴 변 100
GRIP = [(610, 420), (620, 440), (630, 460), (615, 480), (625, 490)]  # 병 윤곽 안 끝 5개
TABLE = det("dining table", (0, 500, 1000, 800), conf=0.3)
BOOK_UP = (400, 300, 600, 380)                       # 들린 책 (식탁 상자 밖)
BOOK_DOWN = (400, 560, 600, 640)                     # 식탁 위 책 (바닥 가운데가 식탁 상자 안)


def names(objs, alive=True):
    return sorted(o.name for o in objs if not (alive and o.gone))


class ObjectsTest(unittest.TestCase):
    def setUp(self):
        self.m = Memory(OBJECTS, FURNITURE)
        self.t = 0.0

    def step(self, *a, **k):
        r = self.m.step(make_row(self.t, *a, **k))
        self.t = round(self.t + 0.1, 3)
        return r

    def hold_bottle(self, n=5):
        for _ in range(n):
            objs = self.step([det("bottle", BOTTLE)], left=hand_points(620, 450, GRIP))
        return objs

    def test_moves_to_other_empty_hand(self):
        self.hold_bottle()
        moved = (300, 400, 340, 500)
        grip_r = [(310, 420), (320, 440), (330, 460), (315, 480), (325, 490)]
        for _ in range(3):
            objs = self.step([det("bottle", moved)], left=hand_points(900, 700), right=hand_points(320, 450, grip_r))
        self.assertEqual([(o.name, o.held_by) for o in objs], [("bottle_1", "R")])

    def test_new_object_needs_five_photos(self):
        for _ in range(4):
            self.assertEqual(names(self.step([det("bottle", BOTTLE)])), [])
        self.assertEqual(names(self.step([det("bottle", BOTTLE)])), ["bottle_1"])

    def test_held_bottle_stays_while_hidden(self):
        self.assertEqual(self.hold_bottle()[0].held_by, "L")
        for i in range(6):
            objs = self.step([], left=hand_points(560, 300 - 10 * i))
        self.assertEqual(names(objs), ["bottle_1"])
        self.assertEqual(objs[0].held_by, "L")

    def test_reappears_as_cup_next_to_hand_is_same(self):
        self.hold_bottle()
        for _ in range(6):
            self.step([], left=hand_points(560, 300))
        objs = self.step([det("cup", (540, 310, 580, 410), conf=0.3)], left=hand_points(560, 300))
        self.assertEqual(names(objs), ["bottle_1"])
        self.assertIn("cup", objs[0].votes)
        self.assertEqual(objs[0].cls, "bottle")

    def test_hand_lost_releases(self):
        self.hold_bottle()
        for _ in range(4):
            objs = self.step([])
        self.assertEqual(objs[0].held_by, "L")
        objs = self.step([])
        self.assertIsNone(objs[0].held_by)

    def test_fingers_off_releases(self):
        grip = [(450, 320), (500, 330), (550, 340), (520, 350), (480, 360)]
        for _ in range(5):
            objs = self.step([det("book", BOOK_UP), TABLE], right=hand_points(500, 340, grip))
        self.assertEqual(objs[0].held_by, "R")
        objs = self.step([det("book", BOOK_DOWN), TABLE], right=hand_points(650, 600))
        self.assertIsNone(objs[0].held_by)
        self.assertEqual(objs[0].surface, "dining table")

    def test_touching_on_table_is_not_holding(self):
        rest = [(450, 580), (480, 590), (500, 600), (520, 610), (550, 620)]
        for _ in range(5):
            self.step([det("book", BOOK_DOWN), TABLE])
        objs = self.step([det("book", BOOK_DOWN), TABLE], right=hand_points(500, 600, rest))
        self.assertIsNone(objs[0].held_by)
        self.assertEqual(objs[0].touch_by, "R")

    def test_static_gap_same_name(self):
        for _ in range(5):
            self.step([det("book", BOOK_DOWN), TABLE])
        for _ in range(20):
            self.step([TABLE])
        objs = self.step([det("book", (405, 562, 605, 642)), TABLE])
        self.assertEqual(names(objs, alive=False), ["book_1"])
        self.assertTrue(objs[0].seen_now)

    def test_gone_and_revived(self):
        for _ in range(5):
            self.step([det("book", BOOK_DOWN), TABLE])
        for _ in range(35):
            objs = self.step([TABLE])
        self.assertTrue(objs[0].gone)
        objs = self.step([det("book", BOOK_DOWN), TABLE])
        self.assertEqual(names(objs, alive=False), ["book_1"])
        self.assertFalse(objs[0].gone)

    def test_far_same_class_is_new(self):
        for _ in range(5):
            objs = self.step([det("cup", (100, 400, 140, 500)), det("cup", (400, 400, 440, 500))])
        self.assertEqual(names(objs), ["cup_1", "cup_2"])

    def test_duplicate_other_class_box_is_absorbed(self):
        for _ in range(10):
            objs = self.step([det("bottle", BOTTLE)], low=[{"cls": "cup", "conf": 0.17, "box": [598, 402, 641, 501]}])
        self.assertEqual(names(objs), ["bottle_1"])



class ViewTest(unittest.TestCase):
    """이번 사진의 물건 윤곽(view). 물건은 손으로만 움직이니, YOLO가 못 찾아도 든 손을 따라간다(12-07)."""

    def setUp(self):
        self.m, self.t = Memory(OBJECTS, FURNITURE), 0.0

    def step(self, *a, **k):
        r = self.m.step(make_row(self.t, *a, **k))
        self.t = round(self.t + 0.1, 3)
        return r

    def hold(self):
        for _ in range(5):
            objs = self.step([det("bottle", BOTTLE)], left=hand_points(620, 450, GRIP))
        return objs

    def test_seen_object_view_is_its_outline(self):
        self.assertEqual(self.hold()[0].view, square(*BOTTLE))

    def test_hidden_held_object_follows_hand(self):
        self.hold()
        moved = [(x + 30, y - 20) for x, y in GRIP]
        objs = self.step([], left=hand_points(650, 430, moved))          # 손이 오른쪽 30·위 20 움직임, 병은 못 찾음
        self.assertEqual(objs[0].view, square(630, 380, 670, 480))

    def test_hidden_held_object_without_hand_has_no_view(self):
        self.hold()
        objs = self.step([], left=None)
        self.assertEqual((objs[0].held_by, objs[0].view), ("L", None))   # 잡고 있음은 그대로, 자리는 모름


if __name__ == "__main__":
    unittest.main()
