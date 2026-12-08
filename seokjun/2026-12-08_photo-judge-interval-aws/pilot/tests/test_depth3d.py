import os
import tempfile
import unittest

import numpy as np

from depth3d import Depth, load_depth, save_depth


class DepthFileTest(unittest.TestCase):
    def test_round_trip_keeps_times_frames_and_values(self):
        path = os.path.join(tempfile.mkdtemp(), "depth.npz")
        depth = np.array([[[[1.25], [2.5]]], [[[0.75], [3.0]]]], np.float32)   # (장 2, 높이 1, 폭 2, 1)
        conf = np.array([[[4.0, 1.5]], [[2.0, 8.0]]], np.float32)
        save_depth(path, [0.0, 0.1], [0, 3], depth, conf)
        z = load_depth(path)
        self.assertEqual(z["t"].tolist(), [0.0, 0.1])
        self.assertEqual(z["frame"].tolist(), [0, 3])
        self.assertEqual(z["depth"].shape, (2, 1, 2))          # 끝의 1 차원은 뺀다
        self.assertEqual(z["depth"].dtype, np.float16)
        self.assertAlmostEqual(float(z["depth"][1, 0, 1]), 3.0, places=2)
        self.assertAlmostEqual(float(z["conf"][0, 0, 1]), 1.5, places=2)



def fake_folder(depth_value=2.0):
    """카메라: 집 안 (0, 0, 1.5)에서 +x를 봄(오른쪽 = -y, 아래 = -높이). 깊이 지도 100×50, 사진 200×100."""
    d = tempfile.mkdtemp()
    axes = np.array([[0.0, 0.0, 1.0], [-1.0, 0.0, 0.0], [0.0, -1.0, 0.0]])   # 열: 오른쪽·아래·앞
    K = np.array([[50.0, 0, 50], [0, 50.0, 25], [0, 0, 1]])
    np.savez(os.path.join(d, "twin_pose.npz"), t=np.array([0.0, 0.1]), center=np.array([[0, 0, 1.5]] * 2, float),
             axes=np.array([axes] * 2), intrinsic=np.array([K] * 2), size=np.array([100, 50]))
    depth = np.full((2, 50, 100), depth_value, np.float32)
    depth[:, :, :10] = 0.0                                      # 왼쪽 끝은 깊이 없음
    depth[:, 30:, 60:] = 5.0                                    # 오른쪽 아래는 먼 벽
    save_depth(os.path.join(d, "depth.npz"), [0.0, 0.1], [0, 3], depth, np.ones((2, 50, 100)))
    return d


class DepthPointTest(unittest.TestCase):
    def setUp(self):
        self.d = Depth(fake_folder(), 200, 100)

    def test_center_pixel_is_straight_ahead(self):
        np.testing.assert_allclose(self.d.point(0.0, 100, 50), [2.0, 0.0, 1.5], atol=1e-6)

    def test_lower_pixel_is_lower_in_house(self):
        np.testing.assert_allclose(self.d.point(0.1, 100, 75), [2.0, 0.0, 1.0], atol=1e-6)   # 아래로 0.25 × 깊이 2

    def test_time_without_photo_is_none(self):
        self.assertIsNone(self.d.point(5.0, 100, 50))

    def test_no_depth_is_none(self):
        self.assertIsNone(self.d.point(0.0, 10, 50))

    def test_patch_uses_middle_depth_at_middle_pixel(self):
        pts = [(100, 50)] * 15 + [(140, 80)] * 6               # 15점은 손(깊이 2), 6점은 먼 벽(깊이 5)
        u = (100 * 15 + 140 * 6) / 21
        v = (50 * 15 + 80 * 6) / 21
        np.testing.assert_allclose(self.d.patch(0.0, pts), self.d.point(0.0, u, v, depth=2.0), atol=1e-6)

if __name__ == "__main__":
    unittest.main()


class DepthAtPixelTest(unittest.TestCase):
    def test_pixel_depth_in_photo_coords(self):
        dp = Depth(fake_folder(2.0), 200, 100)
        self.assertAlmostEqual(dp.at_pixel(0.0, 100, 20), 2.0, places=2)
        self.assertAlmostEqual(dp.at_pixel(0.1, 150, 80), 5.0, places=2)   # 오른쪽 아래 먼 벽
        self.assertIsNone(dp.at_pixel(0.0, 5, 20))                          # 깊이 없음
        self.assertIsNone(dp.at_pixel(0.5, 100, 20))                        # 그 시각 장 없음
