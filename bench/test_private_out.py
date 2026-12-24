"""python3 -I bench/test_private_out.py"""

import os, re, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import private_out as P  # noqa: E402


class PrivateOut(unittest.TestCase):
    def test_a_small_private_part_cannot_be_worked_out(self):
        """What someone who has the public takes can still think of the private hits."""
        for n in (30, 167, 300):
            for k in (0, 3, n // 2, n - 2, n):
                for m in (4, 13, 20, 47, 350):
                    small = set(range(min(m, 9) + 1))
                    for hits in range(m + 1):
                        left = P.fits(P.share((k, n), (hits, m)), k, n + m, m)
                        self.assertIn(hits, left)
                        if hits < 10:
                            self.assertLessEqual(small, left)
                        if m - hits < 10:
                            self.assertLessEqual({m - j for j in small}, left)

    def test_a_plain_percentage_gives_it_away(self):
        # 98 % of 294 of 300 public and 346 of 350 private takes
        rest = {350 - j for j in P.fits("98 %", 294, 650, 350)}
        self.assertLess(max(rest), 11)
        self.assertGreater(min(rest), 0)

    def test_public_takes_alone_are_plain(self):
        self.assertEqual(P.share((3, 200), (0, 0)), "2 %")
        self.assertEqual(P.share((100, 200), (150, 300)), "50 %")

    def test_parts_do_not_give_each_other_away(self):
        for b in range(10):
            out = P.shares([(3, 60), (50, 60 - b), (0, b)])
            self.assertTrue(
                out[0].startswith("about") or P.share((0, 53), (b, 120)) == out[2]
            )

    def test_tens(self):
        got = [P.tens(16, 4), P.tens(104, 101), P.tens(5, 0)]
        self.assertEqual(got, ["16 to 25", "200", "under 10"])

    def test_files(self):
        with tempfile.TemporaryDirectory() as d:
            for name, body, n in (
                ("a.json", '{"x": {"push": [0.12345]}, "n": 4, "m": 4, "y": 0.12}', 2),
                ("a.md", "| 0.12 | 51472965052 |\n| 0.123456 |\n", 1),
                ("b.json", '{"holds": true, "n": 40}', 0),
            ):
                p = os.path.join(d, name)
                with open(p, "w") as f:
                    f.write(body)
                self.assertEqual(len(P.faults(p)), n, name)

    def test_workflows_with_private_data_check_what_they_upload(self):
        folder = os.path.join(HERE, "..", ".github", "workflows")
        with open(os.path.join(HERE, "private-studies.md"), encoding="utf-8") as f:
            listed = set(re.findall(r"`([\w-]+\.yml)`", f.read()))
        without = set()
        for name in os.listdir(folder):
            with open(os.path.join(folder, name), encoding="utf-8") as f:
                s = f.read()
            if (
                "DATA_REPO_TOKEN" in s
                and "upload-artifact" in s
                and "private_out.py" not in s
            ):
                without.add(name)
        self.assertEqual(without, listed)


if __name__ == "__main__":
    unittest.main()
