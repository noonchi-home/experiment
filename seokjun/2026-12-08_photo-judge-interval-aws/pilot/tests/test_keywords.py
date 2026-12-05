import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import RUNTIME  # noqa: E402
from keywords import Debounce, photo_atoms, run  # noqa: E402
from objects import Obj  # noqa: E402

A = "{person}{holding}{bottle_1}"
REAL = RUNTIME / "pilot-out" / "gpu-2차" / "out2" / "tracktrack" / "raw" / "read_193230597.jsonl"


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


@unittest.skipUnless(REAL.exists(), "실제 결과 파일 없음")
class RealReadVideoTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with tempfile.TemporaryDirectory() as d:
            cls.res = run(REAL, Path(d))
        cls.ev = cls.res["events"]

    def times(self, kind, atom):
        return [e["t"] for e in self.ev if e["kind"] == kind and e["atom"] == atom]

    def test_one_drink_name(self):
        drink = [o["name"] for o in self.res["objects"] if o["cls"] in ("cup", "bottle")]
        self.assertEqual(drink, ["bottle_1"])

    def test_bottle_holding(self):
        s, e = self.times("start", A), self.times("end", A)
        self.assertEqual(len(s), 1)
        self.assertTrue(6.4 <= s[0] <= 7.0, s)
        self.assertEqual(len(e), 1)
        self.assertTrue(13.5 <= e[0] <= 14.3, e)

    def test_bottle_mouth(self):
        s = self.times("start", "{person}{mouth_on}{bottle_1}")
        self.assertTrue(s and 8.2 <= s[0] <= 8.8, s)

    def test_bottle_placed_after_put_down(self):
        end = self.times("end", A)[0]
        s = [t for t in self.times("start", "{bottle_1}{placed_on}{dining_table}") if t >= end - 0.5]
        self.assertTrue(s, "식탁 위에 놓임 start 없음")

    def test_book_put_down(self):
        e = self.times("end", "{person}{holding}{book_1}")
        self.assertTrue(e and e[0] <= 5.8, e)


class AtomsTest(unittest.TestCase):
    def test_hand_on_cup_on_table_is_holding(self):
        """손이 닿아 있으면 잡고 있음(만짐을 따로 두지 않음, 12-06 결정). 식탁 위면 놓여 있음도 같이."""
        o = Obj("cup_1", "cup", {"cup": 1.0}, [0, 0, 10, 10], [[0, 0], [10, 0], [10, 10]], 0.0, 0.0,
                touch_by="R", surface="dining table")
        atoms = photo_atoms({"kpts": None, "gaze": None}, [o])
        self.assertEqual(atoms, {"{person}{holding}{cup_1}", "{cup_1}{placed_on}{dining_table}"})


if __name__ == "__main__":
    unittest.main()
