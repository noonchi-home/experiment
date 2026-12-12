import unittest

from draw_names import feed_lines, map_box

EV = [{"t": 0.0, "kind": "start", "atom": "{person}{not_visible}", "known": 0.4},
      {"t": 0.5, "kind": "start", "atom": "{cup_1}{placed_on}{dining_table}", "known": 0.9},
      {"t": 1.1, "kind": "end", "atom": "{person}{not_visible}", "known": 2.0},
      {"t": 65.2, "kind": "start", "atom": "{person}{holding}{cup_1}", "known": 65.6}]


class Feed(unittest.TestCase):
    def test_lines_come_up_when_known_newest_last(self):
        self.assertEqual(feed_lines(EV, 0.3), [])
        self.assertEqual(feed_lines(EV, 1.0), [("00:00:00 start {person}{not_visible}", "start"), ("00:00:00 start {cup_1}{placed_on}{dining_table}", "start")])
        self.assertEqual(feed_lines(EV, 70, n=2), [("00:00:01 end {person}{not_visible}", "end"), ("00:01:05 start {person}{holding}{cup_1}", "start")])


class MapBox(unittest.TestCase):
    def test_box_around_camera_cut_at_home_walls(self):
        self.assertEqual(map_box([[1.0, 5.0, 1.2], [3.0, 6.0, 1.2]]), ((0.0, 2.5), (5.5, 8.5)))
