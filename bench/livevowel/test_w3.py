"""Tests of the whole-vowel study's guard and decoders on synthetic data: python3 bench/livevowel/test_w3.py"""

import os, sys, unittest
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import w3_eval as W, w3_guard as GD


class Guard(unittest.TestCase):
    F = dict(model_sha256="m" * 64, trees={"a": "1"})

    def refuse(self, arm="phone", attempt=1, doc="", art=(), sha="m" * 64, obj="1"):
        return GD.refusals(arm, attempt, 5, doc, art, sha, self.F, {"a": obj})

    def test_guard(self):
        self.assertEqual(self.refuse(), [])
        self.assertTrue(self.refuse(attempt=2))
        self.assertTrue(self.refuse(arm="other"))
        self.assertTrue(self.refuse(sha="n" * 64))
        self.assertTrue(self.refuse(obj="2"))
        self.assertTrue(self.refuse(doc="phone arm confirm run (scored once): 5"))
        a = [dict(name="w3-confirm-phone", workflow_run=dict(id=4))]
        self.assertTrue(self.refuse(art=a))
        self.assertEqual(self.refuse(arm="clean", art=a), [])
        self.assertTrue(GD.refusals("phone", 1, 5, "", [], "m" * 64, None, {}))


class Decode(unittest.TestCase):
    def test_frame_rule(self):
        lp = np.full((30, W.NC), -9.0)
        lp[:10, W.VID[0]] = -0.1
        lp[10:20, W.VID[7]] = -1.5  # unsure: dropped at 0.5, kept at 0
        lp[20:, 0] = -0.1
        self.assertEqual(W.dec_frames(lp, 0.5)[0].tolist(), [[0, 10]])
        seg, w = W.dec_frames(lp, 0.0)
        self.assertEqual(seg.tolist(), [[0, 10], [10, 20]])
        self.assertEqual(w.argmax(1).tolist(), [0, 7])

    def test_followed_text_gives_way_in_garbage(self):
        free = (np.array([[5, 9], [40, 50]]), W.onehot([1, 2]))
        c = W.VID[3]
        seg, w = W.merge_follow([(0, 20, c), (20, 30, 0), (30, 60, -2)], free)
        self.assertEqual(seg.tolist(), [[0, 20], [40, 50]])
        self.assertEqual(w.argmax(1).tolist(), [3, 2])

    def test_value_is_the_mean_of_the_halves(self):
        m = np.zeros((1, W.COLS))
        m[0, 5:15], m[0, 15:25] = 0.1, 0.3
        m[0, 6] = np.nan
        v = W.values(m)[0]
        self.assertAlmostEqual(v[0], 0.2)
        self.assertAlmostEqual(v[1], 0.3)


if __name__ == "__main__":
    unittest.main()
