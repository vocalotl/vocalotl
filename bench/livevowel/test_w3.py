"""Tests of the whole-vowel study's guard and decoders on synthetic data: python3 bench/livevowel/test_w3.py"""

import contextlib, hashlib, io, json, os, sys, tempfile, unittest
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

    def test_the_groups_come_from_a_private_folder(self):
        row = lambda s, part: "\t".join([s, "", "", "", "", part]) + "\n"
        files = {
            "c.txt": "".join(row(f"c{i}", "confirm") for i in range(12)),
            "t.txt": row("t0", "train") + row("k0", "check"),
            "groups_commonvoice.json": '{"groups": [["c0", "t0"]]}',
        }
        with tempfile.TemporaryDirectory() as d:

            def put(name, text):
                with open(f"{d}/{name}", "w") as f:
                    f.write(text)

            for name, text in files.items():
                put(name, text)
            args = [f"{d}/c.txt", f"{d}/t.txt", d]
            with self.assertRaisesRegex(FileNotFoundError, "cv_validation.json"):
                GR.main(args)
            put("cv_validation.json", '{"dataset_of_speaker": {"c0": "x", "t0": "x"}}')
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                GR.main(args)
            self.assertIn("to drop: fewer than 10", out.getvalue())
            with self.assertRaises(SystemExit):
                GR.main(args[:2])


class Criteria(unittest.TestCase):
    def study(self, right=0.65, oo=0.1):
        def row(r, given, dot):
            c = np.array([[100, r * 100, given * 100, 100, dot * 100]] * 20, float)
            return c, np.full(20, 0.001)

        rows = {
            "F": np.arange(20) < 10,
            "NEW": row(right, 0.85, 0.65),
            "OLD+": row(0.55, 0.84, 0.64),
            "TODAY": row(0.33, 0.45, 0.66),
        }
        holds = [
            (f"s{i}", v, x, 0.95 * x, 0.0)
            for i in range(5)
            for v, x in ((0, 0.9), (7, 0.9), (9, oo))
        ]
        held = {"NEW": holds, "OLD+": holds}
        P = {g: rows for g in CR.ROWS}
        return {**P, "heldalone": held, "heldtalk": held}

    def arms(self, P):
        r = {f"criteria {n}": CR.judge(P, n) for n in ("NEW", "OLD+")}
        return {a: self.part(r, a) for a in ("phone", "clean", "free", "held")}

    def part(self, r, arm):
        return {k: [x for x in v if x["group"].startswith(arm)] for k, v in r.items()}

    def test_judged_and_powered(self):
        r = CR.judge(self.study())
        self.assertTrue(all(x["met"] for x in r))
        self.assertEqual(
            {x["criterion"] for x in r},
            {f"V{k}" for k in (1, 2, 3, 4, 5, 6, 8, 9, 10)},
        )
        bad = {x["criterion"] for x in CR.judge(self.study(0.45)) if not x["met"]}
        self.assertEqual(bad, {"V1", "V3"})
        p = CR.power(self.study(), n=20)
        self.assertEqual(p["all"], 1.0)
        v2 = next(x for x in p["criteria"] if x["criterion"] == "V2")
        self.assertAlmostEqual(v2["up_to"], 0.80)  # equal speakers: no room needed

    def test_outcomes(self):
        good = self.arms(self.study())
        o = CR.outcome(good)
        self.assertEqual(o["labeller"], "new")
        self.assertTrue(o["free_speech"] and o["held_vowels"])
        oo = CR.outcome(self.arms(self.study(oo=0.5)))
        self.assertTrue(oo["running_speech"] and not oo["held_vowels"])
        o = CR.outcome(self.arms(self.study(0.54)))  # no gain over OLD+
        self.assertEqual(o["labeller"], "shipped, with the search")
        bad = self.arms(self.study(0.45))
        for arm, want in (("phone", None), ("clean", None), ("free", "new")):
            o = CR.outcome({**good, arm: {}})
            self.assertEqual(o["labeller"], want)
            self.assertFalse(o["free_speech"])
            lost = CR.outcome({k: v for k, v in good.items() if k != arm})
            self.assertEqual((lost["labeller"], lost["lost_arms"]), (want, [arm]))
        o = CR.outcome({**good, "free": bad["free"]})
        self.assertTrue(o["running_speech"])

    def test_few_holds_are_not_counted_out_loud(self):
        P = self.study()
        P["heldalone"]["NEW"][0] = ("s0", 0, 0.0, 0.0, 1.0)
        r = [x["value"] for x in CR.judge(P) if x["what"] == "ah holds without a value"]
        self.assertEqual(r[0], "fewer than 10")


class Display(unittest.TestCase):
    def test_rules(self):
        # three pieces of a hold (halves agree, agree, differ), then running speech whose halves differ
        m = np.zeros((4, W.COLS))
        m[2:, 15:25] = 1.0
        hold = np.array([5, 5, 5, -1])
        w = W.onehot([0, 9, 9, 0])
        got = {r: W.shown(r, hold, w, m).tolist() for r in ("all", "filter", *W.RULES)}
        self.assertEqual(got["all"], [True] * 4)
        self.assertEqual(got["filter"], [True, True, False, False])
        self.assertEqual(got["halves"], [True, True, False, True])
        self.assertEqual(got["most"], [True] * 4)
        self.assertEqual(got["both"], [True, True, False, True])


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
