import os
import tempfile
import unittest

import numpy as np

from depth3d import load_depth, save_depth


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


if __name__ == "__main__":
    unittest.main()
