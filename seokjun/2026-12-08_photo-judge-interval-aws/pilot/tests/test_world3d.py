import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import FURNITURE, OBJECTS  # noqa: E402
from objects import Memory  # noqa: E402
from hands import hand_center  # noqa: E402
from tests.helpers import det, hand_points, make_row, square  # noqa: E402
from world3d import Cam, Memory3D, widening  # noqa: E402

# 집 안 좌표: x·y 평면(m), 셋째 값은 높이. 식탁 가운데 (2, 0), 깊이 0.8은 x 방향(facing 0), 폭 1.4는 y 방향, 높이 0.75.
TABLE = {"type": "dining_table", "label": "식탁", "center": np.array([2.0, 0.0]), "size": (1.4, 0.8), "facing": 0.0, "height": 0.75}
K = [[500, 0, 500], [0, 500, 400], [0, 0, 1]]                     # 사진 1000×800


def cam(at, forward_x=True):
    """at(x, y, 높이)에서 수평으로 +x(아니면 -x)를 보는 카메라. 축 = 카메라 오른쪽·아래·앞을 집 좌표로."""
    f = np.array([1.0, 0, 0]) if forward_x else np.array([-1.0, 0, 0])
    down = np.array([0, 0, -1.0])
    right = np.cross(down, f)
    return Cam(np.array(at, float), np.stack([right, down, f], 1), K, [TABLE], 1000, 800)


A = cam((0, 0, 1.0))           # 식탁을 정면으로
B = cam((0, 1.0, 1.0))         # 왼쪽으로 1m 옮김: 같은 컵이 화면 오른쪽에
AWAY = cam((0, 0, 1.0), False)  # 등 돌림: 식탁이 안 보임
NEAR = cam((1.0, 0, 1.0))      # 식탁 쪽으로 1m 다가감: 컵까지 앞 거리 2m → 1m
CUP_A = (480, 400, 520, 462.5)  # 바닥 가운데 (500, 462.5) = 식탁 위 (2, 0)
CUP_B = (730, 400, 770, 462.5)  # 바닥 가운데 (750, 462.5) = 같은 자리


class CamTest(unittest.TestCase):
    def test_ray_hits_table_top(self):
        s = A.place(500, 462.5)
        np.testing.assert_allclose(s.xy, [2.0, 0.0], atol=1e-6)
        self.assertEqual((s.height, s.surface), (0.75, "dining_table"))

    def test_ray_misses_table_lands_on_floor(self):
        s = A.place(500, 400 + 500 / 1.5)                           # 바닥 (1.5, 0)
        np.testing.assert_allclose(s.xy, [1.5, 0.0], atol=1e-6)
        self.assertEqual((s.height, s.surface), (0.0, None))

    def test_table_edge_margin(self):
        s = A.place(500, 400 + 500 * 0.25 / 1.5)                    # 식탁 높이에서 x 1.5 = 앞 끝(1.6)에서 0.1m 밖
        self.assertEqual(s.surface, "dining_table")

    def test_far_floor_is_unknown(self):
        self.assertIsNone(A.place(500, 500))                        # 바닥 5m: FAR_FLOOR_M 넘음

    def test_sees(self):
        self.assertTrue(A.sees((2, 0, 0.75)))
        self.assertFalse(A.sees((-1, 0, 0)))                        # 뒤
        self.assertFalse(A.sees((2, 5, 0)))                         # 화면 밖 옆


class WideningTest(unittest.TestCase):
    def test_median_of_matched_pair_errors(self):
        """넓힘 = 그 영상 도면 맞춤에서 가구 짝 어긋남의 가운데 값(12-06)."""
        import json
        import tempfile
        d = Path(tempfile.mkdtemp())
        pairs = [{"어긋남 m": e} for e in (0.16, 0.29, 0.38, 0.11, 0.2, 0.05, 0.26)]   # kw-water2 맞춤 보고
        (d / "camera_path.json").write_text(json.dumps({"report": {"맞은 짝": pairs}}), encoding="utf-8")
        self.assertAlmostEqual(widening(d), 0.2)


class FakeWorld:
    margin, surfaces = 0.2, [TABLE]

    def __init__(self):
        self.cams = {}

    def at(self, t):
        return self.cams.get(round(t, 3))


class FakeDepth:
    """손 점들의 집 안 자리: 카메라 A 앞 z m(시각마다 정함)."""

    def __init__(self):
        self.z, self.at = {}, {}

    def patch(self, t, pts):
        """at에 시각마다 집 안 자리를 주면 그것, 아니면 카메라 A 앞 z m."""
        t = round(t, 3)
        return np.array(self.at[t], float) if t in self.at else np.array([self.z[t], 0.0, 1.0])


class Memory3DTest(unittest.TestCase):
    def run_rows(self, m, plan):
        """plan: (카메라, 컵 상자 또는 None, 장수) 차례. 사진 0.1초 간격."""
        t, objs = 0.0, []
        for c, box, n in plan:
            for _ in range(n):
                if isinstance(m, Memory3D):
                    m.world.cams[round(t, 3)] = c
                objs = m.step(make_row(t, [det("cup", box)] if box else []))
                t = round(t + 0.1, 3)
        return objs

    def setUp(self):
        self.m = Memory3D(OBJECTS, FURNITURE, FakeWorld())

    def test_camera_moves_same_cup(self):
        objs = self.run_rows(self.m, [(A, CUP_A, 5), (AWAY, None, 50), (B, CUP_B, 5)])
        self.assertEqual([(o.name, o.gone) for o in objs], [("cup_1", False)])
        self.assertEqual(objs[0].surface, "dining_table")

    def test_screen_rule_would_split(self):
        objs = self.run_rows(Memory(OBJECTS, FURNITURE), [(A, CUP_A, 5), (AWAY, None, 50), (B, CUP_B, 5)])
        self.assertEqual(sorted(o.name for o in objs), ["cup_1", "cup_2"])

    def test_not_gone_while_spot_out_of_view(self):
        objs = self.run_rows(self.m, [(A, CUP_A, 5), (AWAY, None, 50)])
        self.assertFalse(objs[0].gone)

    def test_gone_when_spot_in_view_and_empty(self):
        objs = self.run_rows(self.m, [(A, CUP_A, 5), (A, None, 31)])
        self.assertTrue(objs[0].gone)

    def test_no_camera_falls_back_to_screen_rule(self):
        objs = self.run_rows(self.m, [(None, CUP_A, 5), (None, CUP_A, 3)])
        self.assertEqual([o.name for o in objs], ["cup_1"])

    def test_untouched_cup_keeps_its_spot(self):
        """손이 안 닿은 물건은 카메라 흔들림으로 계산 자리가 바뀌어도 처음 자리 그대로(12-06 결정)."""
        shifted = (480, 410, 520, 472.5)                              # 같은 컵이 사진에서 10픽셀 아래로 보임(카메라 흔들림)
        self.run_rows(self.m, [(A, CUP_A, 5), (A, shifted, 5)])
        np.testing.assert_allclose(self.m.pos["cup_1"].xy, [2.0, 0.0], atol=1e-6)

    def test_cup_moved_by_hand_gets_new_spot(self):
        """손이 닿았다 떨어진 물건은 새 자리로."""
        grip = [(490, 410), (500, 420), (510, 430), (495, 440), (505, 450)]
        moved = (480, 410, 520, 472.5)
        t = 0.0
        for n, box, hand in ((5, CUP_A, None), (5, moved, hand_points(500, 430, grip)), (5, moved, hand_points(900, 700))):
            for _ in range(n):
                self.m.world.cams[round(t, 3)] = A
                self.m.step(make_row(t, [det("cup", box)], left=hand))
                t = round(t + 0.1, 3)
        self.assertGreater(abs(self.m.pos["cup_1"].xy[0] - 2.0), 0.05)

    def test_carried_in_air_stays_held_without_hand(self):
        """병이 공중(면 위 아님)에 보이는 동안은 손가락이 안 보여도 손에 든 채(물건은 손으로만 움직인다)."""
        bottle, grip = (600, 400, 640, 500), [(610, 420), (620, 440), (630, 460), (615, 480), (625, 490)]
        t = 0.0
        for n, hand in ((5, hand_points(620, 450, grip)), (10, None)):
            for _ in range(n):
                self.m.world.cams[round(t, 3)] = A
                objs = self.m.step(make_row(t, [det("bottle", bottle)], left=hand))
                t = round(t + 0.1, 3)
        self.assertEqual([(o.name, o.held_by) for o in objs], [("bottle_1", "L")])

    def test_in_air_not_put_down_when_tips_leave(self):
        """손은 보이는데 손가락 끝이 병에서 떨어져 보여도(등 돌림) 공중이면 든 채."""
        bottle, grip = (600, 400, 640, 500), [(610, 420), (620, 440), (630, 460), (615, 480), (625, 490)]
        away = [(700, 300)] * 5
        t = 0.0
        for n, tips in ((5, grip), (5, away)):
            for _ in range(n):
                self.m.world.cams[round(t, 3)] = A
                objs = self.m.step(make_row(t, [det("bottle", bottle)], left=hand_points(620, 450, tips)))
                t = round(t + 0.1, 3)
        self.assertEqual([(o.name, o.held_by) for o in objs], [("bottle_1", "L")])

    def test_carried_in_cup_set_on_table_with_hand_on_it_is_held_not_placed(self):
        """처음부터 들고 나온 컵은 쥔 높이를 몰라, 식탁에 대고 손을 안 떼면 잡고 있음만(놓임은 손을 뗀 뒤, 원칙 10)."""
        air, grip = (600, 400, 640, 500), [(610, 420), (620, 440), (630, 460), (615, 480), (625, 490)]
        grip_t = [(490, 410), (500, 420), (510, 430), (495, 440), (505, 450)]
        t = 0.0
        for n, box, hand in ((5, air, hand_points(620, 450, grip)), (30, CUP_A, hand_points(500, 430, grip_t))):
            for _ in range(n):
                self.m.world.cams[round(t, 3)] = A
                objs = self.m.step(make_row(t, [det("cup", box)], left=hand))
                t = round(t + 0.1, 3)
        o = objs[0]
        self.assertEqual((o.name, o.held_by, o.placed), ("cup_1", "L", None))

    def lift_and_set_back(self, back_h):
        """식탁 위 컵(자리 높이 0.75)을 손 높이 0.85에서 잡고 1.15로 들었다가 back_h로 내림. 마지막 사진 물건."""
        grip = [(490, 410), (500, 420), (510, 430), (495, 440), (505, 450)]
        depth = FakeDepth()
        m, t = Memory3D(OBJECTS, FURNITURE, FakeWorld(), depth), 0.0
        plan = [(CUP_A, None, None)] * 5 + [(CUP_A, 0, 0.85)] * 3                        # 놓인 컵, 잡음
        plan += [((480, 400 - dy, 520, 462.5 - dy), dy, 1.15) for dy in range(20, 121, 20)]  # 0.1초마다 20픽셀씩 듦
        plan += [(CUP_A, 0, back_h)] * 2                                                 # 내림
        for box, dy, h in plan:
            m.world.cams[round(t, 3)] = A
            depth.at[round(t, 3)] = (2.0, 0.0, h if h is not None else 0.0)
            hand = None if dy is None else hand_points(500, 430 - dy, [(x, y - dy) for x, y in grip])
            objs = m.step(make_row(t, [det("cup", box)], left=hand))
            if dy == 120:
                self.assertEqual((objs[0].held_by, objs[0].placed), ("L", None))   # 들려 있는 동안은 안 놓임
            t = round(t + 0.1, 3)
        return objs[0]

    def test_held_cup_back_at_grip_height_is_placed_and_held(self):
        """잡을 때 «손 높이 − 윗면 높이»(쥔 높이 0.10)를 재고, 손 높이 − 쥔 높이가 윗면 ± 0.063이면 놓임 + 잡고 있음."""
        o = self.lift_and_set_back(0.86)
        self.assertEqual((o.held_by, o.placed), ("L", "dining_table"))

    def test_held_cup_above_table_is_not_placed(self):
        o = self.lift_and_set_back(0.95)                                   # 바닥 0.85: 윗면 0.75보다 0.1 위
        self.assertEqual((o.held_by, o.placed), ("L", None))

    def run_hand(self, hand, n):
        """식탁 위 컵을 잡은 뒤(3장) hand를 n장. 마지막 사진 물건."""
        grip = [(490, 410), (500, 420), (510, 430), (495, 440), (505, 450)]
        t = 0.0
        for k, h in ((5, None), (3, hand_points(500, 430, grip)), (n, hand)):
            for _ in range(k):
                self.m.world.cams[round(t, 3)] = A
                objs = self.m.step(make_row(t, [det("cup", CUP_A)], left=h))
                t = round(t + 0.1, 3)
        return objs[0]

    def test_let_go_after_five_photos_fingers_off_and_hand_away(self):
        """원칙 10: 손가락 끝 0개가 5장 이어지고 손 가운데가 물건 상자에서 긴 변 × 0.3보다 멀면 손을 뗌 → 그 자리에 놓임."""
        self.assertEqual(self.run_hand(hand_points(900, 700), 4).touch_by, "L")      # 식탁 위에서 손만 닿음
        o = self.run_hand(hand_points(900, 700), 5)
        self.assertEqual((o.held_by, o.touch_by, o.placed), (None, None, "dining_table"))

    def test_fingers_off_but_hand_beside_keeps_holding(self):
        o = self.run_hand(hand_points(500, 430, [(560, 300)] * 5), 10)    # 손가락 끝은 떨어졌지만 손이 컵 바로 옆
        self.assertEqual(o.touch_by, "L")

    def test_hand_hidden_keeps_holding_on_table(self):
        self.assertEqual(self.run_hand(None, 30).touch_by, "L")


    def test_hidden_cup_drawn_where_camera_now_sees_its_spot(self):
        """못 찾은 컵은 집 안 자리를 지금 카메라로 다시 그린다: 카메라가 왼쪽으로 1m 가면 사진 오른쪽에."""
        objs = self.run_rows(self.m, [(A, CUP_A, 5), (B, None, 1)])
        np.testing.assert_allclose(objs[0].view, square(*CUP_B), atol=1e-6)

    def test_hidden_cup_drawn_bigger_when_camera_comes_closer(self):
        objs = self.run_rows(self.m, [(A, CUP_A, 5), (NEAR, None, 1)])
        np.testing.assert_allclose(objs[0].view, square(460, 400, 540, 525), atol=1e-6)   # 앞 거리 절반 → 두 배

    def test_hidden_cup_out_of_view_has_no_view(self):
        objs = self.run_rows(self.m, [(A, CUP_A, 5), (AWAY, None, 1)])
        self.assertIsNone(objs[0].view)

    def test_hidden_held_bottle_smaller_when_hand_goes_farther(self):
        """든 병을 못 찾으면 손을 따라가고, 손이 카메라 앞 2m → 4m로 멀어지면 윤곽도 손을 가운데로 절반."""
        bottle, grip = (600, 400, 640, 500), [(610, 420), (620, 440), (630, 460), (615, 480), (625, 490)]
        hand, depth = hand_points(620, 450, grip), FakeDepth()
        m, t = Memory3D(OBJECTS, FURNITURE, FakeWorld(), depth), 0.0
        for n, box, z in ((5, bottle, 2.0), (1, None, 4.0)):
            for _ in range(n):
                m.world.cams[round(t, 3)] = A
                depth.z[round(t, 3)] = z
                objs = m.step(make_row(t, [det("bottle", box)] if box else [], left=hand))
                t = round(t + 0.1, 3)
        hc = np.array(hand_center(make_row(0, left=hand)["kpts"], "L"))
        want = (np.array(square(*bottle), float) - hc) * 0.5 + hc
        self.assertEqual(objs[0].held_by, "L")
        np.testing.assert_allclose(objs[0].view, want, atol=1e-4)


    def test_held_bottle_records_hand_house_spot(self):
        """잡은 물건의 움직임은 잡은 손의 집 안 자리로 잰다(손 21점 깊이). 손을 안 대면 없음."""
        bottle, grip = (600, 400, 640, 500), [(610, 420), (620, 440), (630, 460), (615, 480), (625, 490)]
        depth = FakeDepth()
        m = Memory3D(OBJECTS, FURNITURE, FakeWorld(), depth)
        for i in range(5):
            t = round(i * 0.1, 3)
            m.world.cams[t], depth.z[t] = A, 2.0
            objs = m.step(make_row(t, [det("bottle", bottle)], left=hand_points(620, 450, grip)))
        np.testing.assert_allclose(objs[0].hand_at, [2.0, 0.0, 1.0])
        t = 0.5
        m.world.cams[t], depth.at[t] = A, (2.0, 0.0, -0.2)                 # 바닥 아래: 있을 수 없는 깊이
        objs = m.step(make_row(t, [det("bottle", bottle)], left=hand_points(620, 450, grip)))
        self.assertIsNone(objs[0].hand_at)
        t = 0.6
        m.world.cams[t], depth.z[t] = A, 2.0
        objs = m.step(make_row(t, [det("bottle", bottle)], left=hand_points(900, 700)))   # 손가락이 떨어지고 손이 멀어짐
        self.assertEqual((objs[0].held_by, objs[0].hand_at), ("L", None))   # 아직 잡은 채(원칙 10)지만 손 자리는 물건 자리 아님
        o = Memory3D(OBJECTS, FURNITURE, FakeWorld(), depth)
        grip_t = [(490, 410), (500, 420), (510, 430), (495, 440), (505, 450)]
        for i in range(8):
            t = round(i * 0.1, 3)
            o.world.cams[t], depth.z[t] = A, 2.0
            objs = o.step(make_row(t, [det("cup", CUP_A)], left=hand_points(500, 430, grip_t) if i >= 5 else None))
        self.assertEqual((objs[0].touch_by, objs[0].hand_at), ("L", None))   # 식탁 위에서 손만 닿은 컵은 안 움직이니 없음

if __name__ == "__main__":
    unittest.main()
