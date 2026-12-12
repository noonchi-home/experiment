import os
import tempfile
import unittest

import cv2
import numpy as np

from common import sample_frames, sample_frames_n


def make_video(path, n=30, fps=30.0):
    """장마다 밝기가 장 번호인 작은 영상."""
    vw = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"MJPG"), fps, (32, 32))
    for i in range(n):
        vw.write(np.full((32, 32, 3), i * 8, np.uint8))
    vw.release()


class SampleFramesTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.video = os.path.join(self.dir, "v.avi")
        make_video(self.video)

    def test_frame_numbers_every_tenth_second(self):
        got = [(t, i) for t, i, _ in sample_frames_n(self.video, 0.1)]
        self.assertEqual([i for _, i in got], [0, 3, 6, 9, 12, 15, 18, 21, 24, 27])
        self.assertEqual(got[1][0], 0.1)

    def test_old_function_gives_same_photos(self):
        a = [(t, f) for t, f in sample_frames(self.video, 0.1)]
        b = [(t, f) for t, _, f in sample_frames_n(self.video, 0.1)]
        self.assertEqual([t for t, _ in a], [t for t, _ in b])
        for (_, fa), (_, fb) in zip(a, b):
            self.assertTrue(np.array_equal(fa, fb))


if __name__ == "__main__":
    unittest.main()
