"""Tests of the whole-vowel study's guard and decoders on synthetic data: python3 bench/livevowel/test_w3.py"""

import hashlib, json, os, sys, unittest
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import w3_criteria as CR, w3_eval as W, w3_groups as GR, w3_guard as GD


class Guard(unittest.TestCase):
    def state(self, **k):
        t = {"streams_confirm_phone_x.tar": "sha256:1"}
        z = json.dumps(dict(model_sha256="m", trees={"a": "1"}, streams=t)).encode()
        s = dict(
            arm="phone",
            attempt=1,
            artifacts=[],
            assets={**t, "streams_confirm_clean.tar": "sha256:2"},
            results="",
            prereg=f"`w3_frozen.json` sha256: `{hashlib.sha256(z).hexdigest()}`\n",
            frozen=z,
            model="m",
            now={"a": "1"},
        )
        return {**s, **k}

    def test_every_fault_is_refused(self):
        s = self.state()
        self.assertEqual(GD.refusals(s), [])
        for name, r in GD.selftest(s):
            self.assertTrue(r, name)
        self.assertTrue(GD.refusals(self.state(arm="other")))
        self.assertTrue(GD.refusals(self.state(frozen=b"")))
        other = self.state(results="clean arm confirm run (scored once): 5\n")
        self.assertEqual(GD.refusals(other), [])


class Groups(unittest.TestCase):
    def test_same_voice_under_two_ids(self):
        g = [["a", "x"], ["b", "c"], ["d", "y", "z"]]
        self.assertEqual(
            GR.matches({"a", "b", "c", "e"}, {"x", "z", "e"}, g), {"a", "e"}
        )
        self.assertEqual(
            [GR.few(n) for n in (0, 3, 12)], ["none", "fewer than 10", "12"]
        )


class Criteria(unittest.TestCase):
    def study(self, right=0.65):
        def row(r, given, dot):
            c = np.array([[100, r * 100, given * 100, 100, dot * 100]] * 20, float)
            return c, np.full(20, 0.001)

        P = {
            "phone/raw": {
                "F": np.arange(20) < 10,
                "NEW": row(right, 0.86, 0.65),
                "OLD+": row(0.58, 0.84, 0.60),
                "TODAY": row(0.33, 0.45, 0.66),
            },
            "heldalone": [
                (f"s{i}", v, 0.9, 0.95, 0.0) for i in range(5) for v in (0, 7)
            ],
        }
        return P

    def test_judged_and_powered(self):
        r = CR.judge(self.study())
        self.assertTrue(all(x["met"] for x in r))
        self.assertEqual(
            {x["criterion"] for x in r}, {f"V{k}" for k in (1, 2, 3, 4, 5, 6, 8)}
        )
        bad = [x["criterion"] for x in CR.judge(self.study(0.45)) if not x["met"]]
        self.assertEqual(bad, ["V1", "V3"])
        p = CR.power(self.study(), 20)
        self.assertEqual(p["all"], 1.0)
        v2 = next(x for x in p["criteria"] if x["criterion"] == "V2")
        self.assertAlmostEqual(v2["up_to"], 0.80)  # equal speakers: no room needed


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
