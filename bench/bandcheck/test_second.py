"""python3 bench/bandcheck/test_second.py: the rule, speakers and scorer of the second band check test."""

import json, os, sys, tempfile, unittest

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "bandheard")]
import features as F  # noqa: E402
import test_bandcheck as B  # noqa: E402  (its helpers; it puts bench/ first)

sys.path.insert(0, HERE)
import rule2  # noqa: E402
import judge2 as K  # noqa: E402

J, S = K.J, K.S
S.DRAWS = 200
MOVE = lambda v, g: 0.5 if v in J.CUT + J.LOW else 0.0
GOOD = lambda v: {
    **B.GOOD(v),
    "high": v in J.CUT and "gentle" not in v and "soft" not in v,
}


def outcome(new):
    data = B.rows(new, MOVE, n=320)
    out, _ = K.score(data, lambda f: f, S.labels())
    return {
        k[0] for k, (ok, j) in K.verdicts(out, {"libri": out}).items() if not (ok and j)
    }


class Second(unittest.TestCase):
    def test_the_rule_on_the_test_clip(self):
        x = np.fromfile(B.CLIP, "<f4")
        out = B.M.variants(x, 16000, {"id": "a_long", "speaker": "a"})
        got = {k: rule2.decide(F.features(v)) for k, v in out.items()}
        for v in (S.FULL, *J.VOICES, "3.4 gentle"):
            self.assertEqual(got[v], {"high": False, "low": False, "end": None}, v)
        for v in J.STEEP:
            self.assertEqual((got[v]["high"], got[v]["end"]), (True, "under 5"), v)
        self.assertEqual(got["5.5 steep"]["end"], "over 5")
        self.assertTrue(got["300 steep"]["low"] and got["3.4 phone"]["low"])

    def test_each_fault_fails_its_own_criterion(self):
        self.assertEqual(outcome(GOOD), set())
        cases = {
            "A": lambda v: {**GOOD(v), "high": GOOD(v)["high"] and v != "GSM"},
            "C": lambda v: {**GOOD(v), "low": GOOD(v)["low"] or v == S.FULL},
            "D": lambda v: {**GOOD(v), "high": GOOD(v)["high"] or v == "lisp"},
            "E": lambda v: {**GOOD(v), "high": GOOD(v)["high"] or v == "noise 18"},
            "F": lambda v: {**GOOD(v), "low": v in J.LOW},
            "G": lambda v: {**GOOD(v), "end": "over 5"},
        }
        for k, new in cases.items():
            self.assertEqual(outcome(new), {k})
        self.assertIn(
            "B", outcome(lambda v: {"high": False, "low": False, "end": None})
        )

    def test_a_rate_near_the_limit_does_not_hold(self):
        # 2.5 % of 320 good takes, but the interval reaches over 3 %
        data = B.rows(GOOD, MOVE, n=320)
        n = 0
        for r in data:
            if r["variant"] == S.FULL and r["length"] == "long":
                n += 1
                if n % 40 == 0:
                    r["f"] = {**r["f"], "low": True}
        out, _ = K.score(data, lambda f: f, S.labels())
        self.assertLess(out[("F", "long")]["refused"]["rate"], J.REFUSED)
        self.assertFalse(K.verdicts(out, {})["C good takes refused"][0])

    def test_speakers_are_new(self):
        load = lambda p: json.load(open(os.path.join(HERE, p)))
        old = load("../bandheard/speakers.json")
        used = {*old["more"], *old["part2"]}.union(*old["librispeech"].values())
        new = [s for part in load("speakers2.json").values() for s in part]
        self.assertEqual((len(new), len(set(new))), (500, 500))
        self.assertFalse(used & set(new))

    def test_the_whole_script(self):
        x = np.fromfile(B.CLIP, "<f4")
        f = {
            v: F.features(y)
            for v, y in B.M.variants(x, 16000, {"id": "a_long", "speaker": "a"}).items()
        }
        data = B.rows(lambda v: f[v], MOVE, n=120)
        for r in [r for r in data if r["variant"] in ("3.4 phone", "3.9 link")]:
            data.append({**r, "variant": K.CODECS[r["variant"] == "3.9 link"]})
        with tempfile.TemporaryDirectory() as d:
            p = lambda n: os.path.join(d, n)
            with open(p("r.jsonl"), "w") as o:
                o.writelines(json.dumps(r) + "\n" for r in data)
            sys.argv = ["judge2.py", p("o.md"), p("o.json"), p("r.jsonl")]
            K.main()
            text, js = open(p("o.md")).read(), json.load(open(p("o.json")))
        self.assertIn("| AMR phone | female, long", text)
        self.assertTrue(js["A sudden ends found"]["holds"])
        self.assertNotIn("nan", text)


if __name__ == "__main__":
    unittest.main()
