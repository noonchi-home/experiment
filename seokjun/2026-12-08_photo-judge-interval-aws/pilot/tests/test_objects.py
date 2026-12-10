"""물건 잇기: (가) 이번 사진에서 물건이 있을 자리를 먼저 그리고 (나) YOLO 상자를 겹치는 물건에 하나씩 붙이고
(다) 보이는 물건에서 손 뗌을 센다(12-07)."""
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import OBJECTS  # noqa: E402
from objects import Memory  # noqa: E402
from tests.helpers import A, CUP_A, FakeDepth, FakeWorld, det, hand_points, make_row, square  # noqa: E402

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

    def hold_bottle(self, n=9):
        """공중 병을 왼손으로 쥔 채 나타남: 새 물건 5장, 잡음 5장(첫 장이 겹침)."""
        for _ in range(n):
            objs = self.step([det("bottle", AIR)], left=grip_air())
        return objs

    def grab_cup(self):
        """식탁 위 컵(5장 동안 손 안 닿음)을 왼손으로 잡음(5장)."""
        for _ in range(5):
            self.step([det("cup", CUP_A)])
        for _ in range(5):
            objs = self.step([det("cup", CUP_A)], left=grip_cup())
        return objs

    # (나) 짝짓기
    def test_new_object_needs_five_photos(self):
        for _ in range(4):
            self.assertEqual(alive(self.step([det("cup", CUP_A)])), [])
        self.assertEqual(alive(self.step([det("cup", CUP_A)])), ["cup_1"])

    def test_half_a_second_photos_make_a_new_object_and_grab_in_one_photo(self):
        """이어짐은 장 수가 아니라 시간(START_S·END_S 0.5초, 12-08): 0.5초 간격이면 한 장으로 새 물건·잡음·손 뗌(간격 실험)."""
        m = Memory(OBJECTS, FakeWorld(A), step=0.5)
        objs = {o.name: o for o in m.step(make_row(0.0, [det("cup", CUP_A)]))}
        self.assertEqual(alive(objs), ["cup_1"])
        objs = {o.name: o for o in m.step(make_row(0.5, [det("cup", CUP_A)], left=grip_cup()))}
        self.assertEqual((objs["cup_1"].held_by, objs["cup_1"].held_since), ("L", 0.5))
        objs = {o.name: o for o in m.step(make_row(1.0, [det("cup", CUP_A)], left=FAR))}
        self.assertIsNone(objs["cup_1"].held_by)

    def test_new_object_time_set_apart_from_grab(self):
        """12-09 보충: 새 물건 이름 시간(NEW_S)을 잡음(START_S)과 따로 — 0.5초 간격에 NEW_S 1.0초면 새 물건은 2장, 잡음은 1장."""
        import objects
        old = objects.NEW_S
        objects.NEW_S = 1.0
        try:
            m = Memory(OBJECTS, FakeWorld(A), step=0.5)
            self.assertEqual(alive({o.name: o for o in m.step(make_row(0.0, [det("cup", CUP_A)]))}), [])
            self.assertEqual(alive({o.name: o for o in m.step(make_row(0.5, [det("cup", CUP_A)]))}), ["cup_1"])
            objs = {o.name: o for o in m.step(make_row(1.0, [det("cup", CUP_A)], left=grip_cup()))}
            self.assertEqual(objs["cup_1"].held_by, "L")
        finally:
            objects.NEW_S = old

    def test_regrab_soon_after_letting_go_waits_longer(self):
        """12-09 보충(다시 시작 거르기): 놓은 지 RECENT_S 안에 다시 잡으면 RESTART_S, 처음 잡음은 START_S(0.5초 간격 1장)."""
        import objects
        old = objects.RESTART_S
        objects.RESTART_S = 1.0
        try:
            m = Memory(OBJECTS, FakeWorld(A), step=0.5)
            seq = [(0.0, None), (0.5, grip_cup()), (1.0, FAR), (1.5, grip_cup()), (2.0, grip_cup())]
            held = []
            for t, hand in seq:
                objs = {o.name: o for o in m.step(make_row(t, [det("cup", CUP_A)], left=hand) if hand is not None else make_row(t, [det("cup", CUP_A)]))}
                held.append(objs["cup_1"].held_by)
            self.assertEqual(held, [None, "L", None, None, "L"])
        finally:
            objects.RESTART_S = old

    def test_box_where_the_hand_took_the_bottle_is_the_bottle_whatever_its_name(self):
        """kw-water2 14.4초: 손에 든 물병을 YOLO가 «컵»이라 불러도 손이 옮긴 물병 예상 자리와 겹치면 그 물병.
        이 상자 바닥 광선은 식탁 위 컵 자리에서 0.36m(집 안 자리로 고르면 컵이 됨)."""
        for _ in range(9):
            self.step([det("cup", CUP_A), det("bottle", AIR)], left=grip_air())
        moved = (560, 370, 600, 470)                                  # 손과 같이 왼쪽 40·아래 70
        for _ in range(6):
            objs = self.step([det("cup", CUP_A), det("cup", moved, conf=0.6)], left=grip_air(-40, 70))
        self.assertEqual(alive(objs), ["bottle_1", "cup_1"])
        self.assertEqual((objs["bottle_1"].box, objs["cup_1"].box), (list(moved), list(CUP_A)))
        self.assertIn("cup", objs["bottle_1"].votes)

    def test_box_under_holding_fingertips_is_the_held_object(self):
        """kw-water2 3.3초: 들고 걷던 컵을 0.4초 못 찾는 사이 손과 컵의 화면 위치 관계가 바뀌어(손이 컵 왼쪽 끝 → 오른쪽 끝)
        손을 따라 옮긴 예상과 안 겹쳐도, 잡은 손 손가락 끝 3개 이상이 닿은 상자면 그 물건."""
        self.hold_bottle()
        for _ in range(4):
            self.step([], left=grip_air(-100, 0))
        tips = [(430, 320), (440, 340), (450, 360), (435, 380), (445, 390)]
        for _ in range(6):
            objs = self.step([det("bottle", (420, 300, 460, 400))], left=hand_points(500, 350, tips))
        self.assertEqual((alive(objs), objs["bottle_1"].seen_now), (["bottle_1"], True))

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
    def test_one_photo_brush_is_not_holding(self):
        """kw-water2 11.8초: 물병 쪽으로 뻗던 손이 식탁 컵을 한 장 스침. 잡음도 5장 이어져야 시작(원칙 7)."""
        for _ in range(5):
            self.step([det("cup", CUP_A)])
        self.step([det("cup", CUP_A)], left=grip_cup())
        for _ in range(5):
            objs = self.step([det("cup", CUP_A)], left=FAR)
            self.assertEqual((objs["cup_1"].held_by, objs["cup_1"].placed), (None, "dining_table"))

    def test_grab_needs_five_photos_and_starts_at_the_first(self):
        for _ in range(5):
            self.step([det("cup", CUP_A)])
        for _ in range(4):
            objs = self.step([det("cup", CUP_A)], left=grip_cup())
        self.assertIsNone(objs["cup_1"].held_by)
        objs = self.step([det("cup", CUP_A)], left=grip_cup())
        self.assertEqual((objs["cup_1"].held_by, objs["cup_1"].held_since), ("L", 0.5))

    def test_object_vanishing_under_grabbing_fingers_is_held(self):
        """kw-tv 11.6초: 두 손 손가락 끝 5개가 리모컨에 닿은 2장 뒤 리모컨이 손에 가려져 안 보임. 그 손이 보이는 동안의
        안 보인 장도 잡음 장으로 센다(집 안 물건은 갑자기 사라지지 않는다, 12-07 2회차)."""
        for _ in range(5):
            self.step([det("cup", CUP_A)])
        for _ in range(2):
            self.step([det("cup", CUP_A)], left=grip_cup())
        for _ in range(3):
            objs = self.step([], left=hand_points(500, 300))            # 손이 들어 올림, 컵은 손에 가려 안 보임
        self.assertEqual((objs["cup_1"].held_by, objs["cup_1"].held_since), ("L", 0.5))

    def test_object_vanishing_when_hand_also_gone_is_not_held(self):
        for _ in range(5):
            self.step([det("cup", CUP_A)])
        for _ in range(2):
            self.step([det("cup", CUP_A)], left=grip_cup())
        for _ in range(3):
            objs = self.step([])
        self.assertIsNone(objs["cup_1"].held_by)

    def test_held_object_reappearing_away_from_hand_is_same_object_put_down(self):
        """kw-tv 19.1초: 손에 든 채 안 보이던 리모컨이 손이 없는 탁자 위에 나타남 → 새 이름(remote_4) 대신 그 리모컨, 그 사이 내려놓음."""
        self.hold_bottle()
        for _ in range(3):
            self.step([], left=FAR)
        put = (200, 400, 240, 500)
        for _ in range(5):
            objs = self.step([det("bottle", put)], left=FAR)
        self.assertEqual(alive(objs), ["bottle_1"])
        self.assertEqual((objs["bottle_1"].box, objs["bottle_1"].held_by), (list(put), None))

    def test_held_object_reappearing_at_the_hand_stays_held(self):
        """kw-reenter 78.4초: 뒤돌며 화면 속 컵 자리가 크게 바뀌어 예상과 안 겹침 → 새 후보가 됨. 그 상자가 잡은 손 바로 옆이면
        내려놓은 게 아니라 손에 든 채 다시 보인 것(12-10 상식). 같은 이름·잡고 있음 유지."""
        self.hold_bottle()
        for _ in range(3):
            self.step([])                                                 # 병·손 둘 다 안 보임(뒤돌아섬)
        moved = (200, 300, 240, 400)
        for _ in range(6):
            objs = self.step([det("bottle", moved)], left=hand_points(260, 350))   # 손가락 끝은 안 닿고 손 가운데가 상자 바로 옆
        self.assertEqual(alive(objs), ["bottle_1"])
        self.assertEqual((objs["bottle_1"].box, objs["bottle_1"].held_by), (list(moved), "L"))

    def test_held_object_reappearing_in_air_while_hand_hidden_stays_held(self):
        """손이 안 보이는데 같은 종류가 공중(놓일 면 없음)에 나타나면 손에 든 채 다시 보인 것."""
        self.hold_bottle()
        for _ in range(3):
            self.step([])
        moved = (200, 300, 240, 400)
        for _ in range(6):
            objs = self.step([det("bottle", moved)])
        self.assertEqual((alive(objs), objs["bottle_1"].held_by), (["bottle_1"], "L"))

    def test_new_object_while_unheld_same_kind_unseen_is_new(self):
        """손에 안 든 물건은 자리를 안다: 같은 종류가 다른 데 나타나도 새 물건(싱크대 옆 다른 컵)."""
        for _ in range(5):
            self.step([det("cup", CUP_A)])
        for _ in range(5):
            objs = self.step([det("cup", (200, 400, 240, 460))])
        self.assertEqual(alive(objs), ["cup_1", "cup_2"])

    def test_name_follows_most_votes(self):
        """kw-reenter 52.4초: 처음 «물병»으로 보여 bottle_2가 된 책. «책» 표가 지금 이름 표의 RENAME_LEAD배가 되면
        이름을 book으로 바꾸고 바꾼 것을 남긴다(12-07 3회차)."""
        for _ in range(5):
            self.step([det("bottle", AIR, conf=0.5)])
        for _ in range(5):
            objs = self.step([det("book", AIR, conf=0.9)])
        self.assertEqual(alive(objs), ["bottle_1"])                          # 책 5장(4.5) < 물병(2.5) × 2
        objs = self.step([det("book", AIR, conf=0.9)])
        self.assertEqual(alive(objs), ["book_1"])
        self.assertEqual(self.m.renames, [(1.0, "bottle_1", "book_1")])     # 책 6장째(5.4) ≥ 5.0

    def test_name_does_not_flip_when_votes_are_close(self):
        """kw-reenter 43.2~43.8초(YOLOE): 컵·물병 표가 비슷하면 사진마다 이름이 뒤집혔다. 비슷하면 그대로 둔다."""
        for i in range(12):
            objs = self.step([det("cup", AIR, conf=0.5) if i % 2 == 0 else det("bottle", AIR, conf=0.55)])
        self.assertEqual(alive(objs), ["cup_1"])
        self.assertEqual(self.m.renames, [])

    def test_hand_passing_in_front_of_cup_is_not_holding(self):
        """kw-tv 12.5초: 사진에서는 손가락 끝이 탁자 위 물건 상자에 겹쳤지만 집 안에서 손은 물건과 1.5m 떨어짐(카메라 앞을 지남).
        손과 물건 자리(평면)가 옮김 문턱(넓힘 + CARRY_EXTRA)보다 멀면 잡음으로 안 센다(12-07 3회차)."""
        self.m = Memory(OBJECTS, FakeWorld(A), FakeDepth())
        for _ in range(5):
            self.step([det("cup", CUP_A)])
        for _ in range(6):
            self.m.depth.at[round(self.t, 3)] = (0.5, 0.0, 1.0)
            objs = self.step([det("cup", CUP_A)], left=grip_cup())
        self.assertIsNone(objs["cup_1"].held_by)

    def test_hand_at_the_cup_in_the_house_is_holding(self):
        self.m = Memory(OBJECTS, FakeWorld(A), FakeDepth())
        for _ in range(5):
            self.step([det("cup", CUP_A)])
        for _ in range(5):
            self.m.depth.at[round(self.t, 3)] = (2.1, 0.0, 0.85)
            objs = self.step([det("cup", CUP_A)], left=grip_cup())
        self.assertEqual(objs["cup_1"].held_by, "L")

    def test_equal_fingertips_pick_the_hand_with_higher_score(self):
        """kw-tv 11.3~11.9초: 관절 모델이 몸에 가려진 왼손(점수 3.3~4.5)을 오른손(6.9~8.3) 자리에 겹쳐 찍음.
        손가락 끝 수가 같으면 점수가 높은 손(진짜 손)이 잡은 손(12-07 3회차)."""
        tips = [(x, y) for x, y in GRIP_AIR]
        for _ in range(9):
            objs = self.step([det("bottle", AIR)], left=hand_points(620, 350, tips, score=3.5),
                             right=hand_points(620, 350, tips, score=7.5))
        self.assertEqual(objs["bottle_1"].held_by, "R")

    def test_name_does_not_change_while_held(self):
        """kw-tv: 손에 든 리모컨이 손에 가려 «휴대폰»으로 보이는 동안 이름이 바뀌어 잡음이 끊김. 든 동안은 이름을 안 바꾼다(12-07 3회차)."""
        self.hold_bottle()
        for _ in range(20):                                           # 책 표 18 ≥ 물병 8.1 × 2
            objs = self.step([det("book", AIR)], left=grip_air())
        self.assertEqual(alive(objs), ["bottle_1"])
        self.assertEqual(self.m.renames, [])

    def test_fingers_on_cup_on_table_is_holding_and_cup_stays_put(self):
        """손가락 3개가 닿으면 식탁 위든 공중이든 잡고 있음. 손이 옮기기 전까지 집 안 자리는 그대로."""
        self.assertEqual(self.grab_cup()["cup_1"].held_by, "L")
        np.testing.assert_allclose(self.m.pos["cup_1"].xy, [2.0, 0.0], atol=1e-6)

    def test_hand_hidden_while_object_in_air_keeps_holding(self):
        """12-10 상식: 병은 공중에 보이는데 잡은 손만 가려짐(등 돌려 걷기 등) → 놓은 게 아니라 모름, 잡고 있음 유지."""
        self.hold_bottle()
        for _ in range(20):
            objs = self.step([det("bottle", AIR)])                    # 병은 보이는데 손이 안 보임
        self.assertEqual(objs["bottle_1"].held_by, "L")

    def test_hand_hidden_while_object_on_furniture_counts_as_let_go(self):
        """손이 가려졌는데 물건이 가구 위에 있으면 놓음(5장째, 손이 멀어질 때와 같은 장 수)."""
        self.grab_cup()
        for _ in range(4):
            objs = self.step([det("cup", CUP_A)])                     # 식탁 위 컵, 손이 안 보임
        self.assertEqual(objs["cup_1"].held_by, "L")
        objs = self.step([det("cup", CUP_A)])
        self.assertEqual((objs["cup_1"].held_by, objs["cup_1"].placed), (None, "dining_table"))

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

    def test_held_object_while_hand_is_away_is_placed_where_it_is(self):
        """손 뗌은 5장 보고 정하지만 시각은 떨어진 첫 장(원칙 7): 떨어짐을 세는 동안 컵은 손에 없으니 놓임은 그 자리 가구
        (kw-water2 7.2초·46.7초. 빼면 놓임이 0.4초 늦어 싱크대 컵 놓임을 놓침)."""
        self.grab_cup()
        for _ in range(3):
            objs = self.step([det("cup", CUP_A)], left=FAR)
        self.assertEqual((objs["cup_1"].held_by, objs["cup_1"].placed), ("L", "dining_table"))

    def test_hand_grabbing_new_object_while_its_held_object_is_unseen_holds_that_object(self):
        """kw-water2 43.0~43.8초: 몸에 가려 안 보이던 컵이 손이 안 잡힌 사이 다시 보여 새 이름(그릇)이 생겼는데, 컵을 잡은
        손 손가락 끝이 그것에 닿음. 한 손은 물건 하나만 잡으니 그것이 잡고 있던 컵."""
        self.hold_bottle()
        for _ in range(3):
            self.step([])
        bowl = (200, 300, 240, 400)
        for _ in range(5):
            self.step([det("bowl", bowl)])
        tips = [(210, 320), (220, 340), (230, 360), (215, 380), (225, 390)]
        hand = hand_points(300, 450, tips)                                # 손 가운데가 병을 쥐던 때와 달라 손을 따라 옮긴 예상은 빗나감(43.8초)
        objs = self.step([det("bowl", bowl)], left=hand)
        self.assertEqual(alive(objs), ["bottle_1"])
        self.assertEqual((objs["bottle_1"].box, objs["bottle_1"].held_by), (list(bowl), "L"))

    def test_holding_hand_kept_while_beside_even_if_other_hand_grips(self):
        """kw-water2 19.7초: 두 손으로 뚜껑을 닫는 동안 잡은 손 손가락 끝이 3개 아래로 줄어도 손이 물건 옆이면
        잡은 손은 그대로(다른 손으로 바꾸는 것은 잡은 손이 떨어졌을 때만)."""
        self.hold_bottle()
        beside = hand_points(620, 350, [(700, 250)] * 5)                  # 손가락 끝은 병 밖, 손 가운데는 병 상자 안
        for _ in range(3):
            objs = self.step([det("bottle", AIR)], left=beside, right=grip_air())
        self.assertEqual(objs["bottle_1"].held_by, "L")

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
