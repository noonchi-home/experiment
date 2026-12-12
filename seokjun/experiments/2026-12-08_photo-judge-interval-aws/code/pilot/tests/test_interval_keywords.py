import unittest

from interval_keywords import every_rows


class EveryRows(unittest.TestCase):
    def test_keeps_photos_on_the_interval_grid(self):
        rows = [{"t": round(0.1 * i, 1)} for i in range(12)]
        self.assertEqual([r["t"] for r in every_rows(rows, 0.5)], [0.0, 0.5, 1.0])
        self.assertEqual([r["t"] for r in every_rows(rows, 0.2)], [0.0, 0.2, 0.4, 0.6, 0.8, 1.0])
        self.assertEqual(len(every_rows(rows, 0.1)), 12)
