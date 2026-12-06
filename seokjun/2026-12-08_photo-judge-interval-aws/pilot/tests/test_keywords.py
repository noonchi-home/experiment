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


def face_kpts(hand_at, hand_score=5.0):
    """얼굴 높이 100픽셀(얼굴 점 y 250~350), 입 가운데 (500, 300), 오른손 21점 모두 hand_at."""
    k = [[0.0, 0.0, 0.0] for _ in range(133)]
    for n, i in enumerate(range(23, 71)):
        k[i] = [500.0, 250.0 + 100.0 * n / 47, 5.0]
    for i in range(71, 91):
        k[i] = [500.0, 300.0, 5.0]
    for i in range(112, 133):
        k[i] = [hand_at[0], hand_at[1], hand_score]
    return k


def cup(poly, **kw):
    return Obj("cup_1", "cup", {"cup": 1.0}, [0, 0, 10, 10], poly, 0.0, 0.0, **kw)


class MouthTest(unittest.TestCase):
    """입에 댐 숫자: kw-water2 마시는 45장에서 잰 가장 먼 값(12-06 결정)."""
    FAR = [[900, 900], [910, 900], [910, 910]]   # 입에서 먼 윤곽

    def test_hand_one_face_height_from_mouth_is_mouth_on(self):
        a = photo_atoms({"kpts": face_kpts((600.0, 300.0)), "gaze": None}, [cup(self.FAR, held_by="R")])
        self.assertIn("{person}{mouth_on}{cup_1}", a)      # 손↔입 1.00 × 얼굴 높이 ≤ 1.05

    def test_hand_1_1_face_heights_from_mouth_is_not(self):
        a = photo_atoms({"kpts": face_kpts((610.0, 300.0)), "gaze": None}, [cup(self.FAR, held_by="R")])
        self.assertNotIn("{person}{mouth_on}{cup_1}", a)   # 1.10 > 1.05

    def test_outline_0_2_face_heights_from_mouth_is_not(self):
        poly = [[520, 280], [560, 280], [560, 320], [520, 320]]   # 입 가운데에서 20픽셀(0.2 × 얼굴 높이) 밖
        a = photo_atoms({"kpts": face_kpts((900.0, 900.0), hand_score=0.0), "gaze": None}, [cup(poly, held_by="R")])
        self.assertNotIn("{person}{mouth_on}{cup_1}", a)   # 0.2 > 0.13

    def test_outline_0_1_face_heights_from_mouth_is_mouth_on(self):
        poly = [[510, 280], [560, 280], [560, 320], [510, 320]]   # 10픽셀(0.1 × 얼굴 높이) 밖
        a = photo_atoms({"kpts": face_kpts((900.0, 900.0), hand_score=0.0), "gaze": None}, [cup(poly, held_by="R")])
        self.assertIn("{person}{mouth_on}{cup_1}", a)

if __name__ == "__main__":
    unittest.main()
