import time
import unittest

from live_speed import judge_loop, marked, obs_at, photo_loop, text_at


def clock_from_now():
    t0 = time.perf_counter()
    return lambda: time.perf_counter() - t0


FRAMES = [(round(0.1 * i, 3), 3 * i, f"사진{i}") for i in range(20)]   # (영상 시각, 장 번호, 사진) — frames_of 모양


class PhotoLoop(unittest.TestCase):
    def test_slow_model_drops_photos_and_takes_newest(self):
        out = []
        photo_loop("v", FRAMES, 0.1, lambda f, t, n: (time.sleep(0.25), ({"yolo": 250.0, "rtmw": None, "gaze": None, "low": None}, {"t": t}))[1],
                   clock_from_now(), 1.0, out)
        dues = [r["due"] for r in out]
        self.assertEqual(dues[0], 0.0)
        self.assertTrue(all(b - a >= 0.19 for a, b in zip(dues, dues[1:])), dues)   # 0.25초 걸리면 사이 사진 1~2장 버림
        self.assertTrue(all(r["dropped_after"] >= 1 for r in out[:-1]))

    def test_fast_model_keeps_every_photo(self):
        out = []
        raws = []
        photo_loop("v", FRAMES, 0.2, lambda f, t, n: ({"yolo": 1.0, "rtmw": None, "gaze": None, "low": 2.0}, {"t": t, "frame": n}),
                   clock_from_now(), 1.0, out, raws)
        self.assertEqual([r["due"] for r in out], [0.0, 0.2, 0.4, 0.6, 0.8])
        self.assertEqual(raws, [{"t": t, "frame": n} for t, n in [(0.0, 0), (0.2, 6), (0.4, 12), (0.6, 18), (0.8, 24)]])   # 처리한 사진의 raw 줄
        self.assertEqual(out[0]["low_ms"], 2.0)


class JudgeLoop(unittest.TestCase):
    P = {"system": "s", "head": "h", "obs": [(round(0.1 * i, 1), f"00:00:0{int(0.1 * i)} start {{x}}{{y{int(0.1 * i)}}}") for i in range(1, 40)]}

    def test_fixed_waits_for_ticks_and_slow_answer_keeps_only_newest_tick(self):
        out = []
        judge_loop("v", self.P, "fixed2.5", lambda s, u: (time.sleep(0.05), ("{}", {}))[1], clock_from_now(), 3.0, out)
        self.assertEqual([r["due"] for r in out], [2.5])
        out = []
        judge_loop("v", self.P, "fixed2", lambda s, u: (time.sleep(2.3), ("{}", {}))[1], clock_from_now(), 3.9, out)
        self.assertEqual([r["due"] for r in out], [2.0, 4.0][:len(out)])

    def test_change_calls_only_when_new_line(self):
        out = []
        judge_loop("v", self.P, "change", lambda s, u: ("{}", {}), clock_from_now(), 2.5, out)
        self.assertEqual(len(out), 3)   # 0초·1초·2초 줄이 처음 보일 때

    def test_new_mark_and_obs_at(self):
        self.assertEqual(obs_at(self.P["obs"], 0.05)[0], 0.1)
        self.assertEqual(obs_at(self.P["obs"], 1.25)[0], 1.2)
        self.assertEqual(marked("00:00:01 start a\n[ongoing] b", {"00:00:00 start z"}), "(new) 00:00:01 start a\n[ongoing] b")

    def test_judge_sees_only_photos_already_processed(self):   # 12-09: 사진 처리가 끝난 시각까지만 안다
        clock = clock_from_now()
        know = lambda: None if clock() < 0.5 else 1.0          # 0.5초까지 처리한 사진 없음, 그 뒤 영상 1.0초 사진까지
        out = []
        judge_loop("v", self.P, "change", lambda s, u: ("{}", {}), clock, 1.5, out, know)
        self.assertEqual(len(out), 1)                          # 아는 줄이 생긴 한 번만
        self.assertEqual(out[0]["obs_t"], 1.0)
        self.assertGreaterEqual(out[0]["start"], 0.49)
        sent, out = [], []
        judge_loop("v", self.P, "fixed2", lambda s, u: (sent.append(u), ("{}", {}))[1], clock_from_now(), 2.5, out, lambda: None)
        self.assertEqual((sent, out[0]["obs_t"]), (["h" + chr(10) + "(none)"], None))   # 처리한 사진이 없으면 빈 글

    def test_text_at_is_empty_before_first_text(self):
        self.assertEqual(text_at(self.P["obs"], None), (None, ""))
        self.assertEqual(text_at(self.P["obs"], 0.05), (None, ""))
        self.assertEqual(text_at(self.P["obs"], 1.25)[0], 1.2)
