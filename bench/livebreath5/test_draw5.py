"""Synthetic test of draw5.py: python3 bench/livebreath5/test_draw5.py"""

import os, sys, tempfile, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import draw5  # noqa: E402

D = draw5.D


class Draw(unittest.TestCase):
    def test_earlier_speakers_are_left_out_but_compared(self):
        clips = lambda k: {f"common_voice_en_{k * 100000 + i}.mp3": "a" for i in range(20)}  # fmt: skip
        clients = {f"c{k}": ({"female_feminine"}, clips(k)) for k in range(30)}
        gone = {D.CV.sid(f"c{k}") for k in range(20)}
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "l.tsv")
            with open(p, "w") as f:
                f.write("".join(f"{s}\tF\texplore\t1\n" for s in sorted(gone)))
            self.assertEqual(draw5.read_ids([p]), gone)
            with open(p, "w") as f:
                f.write("no ids\n")
            self.assertRaises(SystemExit, draw5.read_ids, [p])
        cand, want, counts = D.plan(clients, gone, set(), gone)
        self.assertEqual(len(cand), 10)
        self.assertFalse(gone & {c[0] for c in cand})
        self.assertEqual(counts["earlier live speakers found"], 20)

    def test_its_own_draw(self):
        self.assertEqual((D.REL, D.SEED), ("cv-livebreath5", "20261223:livebreath5"))
        self.assertNotEqual(
            D.order("x"), D.hashlib.sha256(b"20261222:livebreath4:x").hexdigest()
        )


if __name__ == "__main__":
    unittest.main()
