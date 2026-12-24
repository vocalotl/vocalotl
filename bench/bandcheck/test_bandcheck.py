"""python3 bench/bandcheck/test_bandcheck.py: versions, features and the scorer, on made-up takes and the test clip of crates/dsp."""

import os, random, sys, unittest

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "bandheard")]
import features as F  # noqa: E402
import judge as J  # noqa: E402
import make as M  # noqa: E402
import score as S  # noqa: E402

CLIP = os.path.join(HERE, "../../crates/dsp/tests/fixtures/real_clip.f32")
band = lambda hz: F.EDGES.index(hz)


class Versions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        x = np.fromfile(CLIP, "<f4")
        cls.out = M.variants(x, 16000, {"id": "a_long", "speaker": "a"})
        cls.f = {k: F.features(v) for k, v in cls.out.items()}

    def test_every_version_is_there(self):
        self.assertEqual(set(self.out), {S.FULL, *J.NOISY, *J.CUT, *J.LOW, *J.VOICES})

    def drop(self, v, group, hz):
        return self.f["full"][group][band(hz)] - self.f[v][group][band(hz)]

    def test_a_microphone_changes_every_sound(self):
        for group in ("loud", "hiss"):
            self.assertAlmostEqual(
                self.drop("3.9 gentle", group, 5000),
                10 * np.log10(1 + (5250 / 3900) ** 8),
                delta=1.5,
            )
            self.assertGreater(self.drop("300 steep", group, 150), 30)
            self.assertLess(abs(self.drop("3.9 gentle", group, 1000)), 0.5)

    def test_a_voice_changes_one_kind_of_sound(self):
        self.assertGreater(self.drop("soft s", "hiss", 5000), 5)
        self.assertLess(abs(self.drop("soft s", "loud", 3000)), 1.5)
        self.assertGreater(self.drop("dull voice", "loud", 3000), 5)
        self.assertLess(len(self.out["few s"]), len(self.out["full"]))
        self.assertLess(abs(self.drop("few s", "loud", 1000)), 1)

    def test_as_is(self):
        self.assertEqual(
            list(M.variants(np.zeros(9), 16000, {"as_is": "clean"})), ["clean"]
        )


def rows(new, moved=lambda v, g: 0.0, n=320, edge=lambda w: None):
    rng, lab, out = random.Random(2), S.labels(), []
    for g in "FM":
        who = [k[1] for k in lab if k[0] == "librispeech" and lab[k] == g][: n // 2]
        for w in who:
            at = (1 if g == "F" else -1) * rng.uniform(0.5, 0.9)
            for length in S.LENGTHS:
                for v in [S.FULL, *J.NOISY, *J.CUT, *J.LOW, *J.VOICES]:
                    a = at + (moved(v, g) if v != S.FULL else 0)
                    e = edge(v)
                    out.append(
                        {
                            "corpus": "libri", "speaker": w, "length": length, "variant": v, "fatal": None,
                            "band": {"status": "suspect" if e else "pass", "edge": e},
                            "values": {"f0_med": 2.0 if v in J.LOW and g == "M" else 0.0},
                            "arms": {"all": {"at": a, "lo": a - 0.4, "hi": a + 0.4}},
                            "f": new(v),
                        }
                    )  # fmt: skip
    return out


def outcome(data):
    out, _, _ = J.score(data, lambda f: f, S.labels())
    return {k[0]: v for k, v in J.verdicts(out).items()}


GOOD = lambda v: {
    "high": v in J.CUT,
    "low": v in J.LOW or v == "3.4 phone",
    "end": ("over 5" if v == "5.5 steep" else "under 5") if v in J.CUT else None,
}
MOVE = lambda v, g: -0.3 if v in J.CUT[:4] else 0.0


class Scorer(unittest.TestCase):
    def test_a_check_that_works(self):
        self.assertEqual(outcome(rows(GOOD, MOVE)), {k: (True, True) for k in "12345"})

    def test_each_fault_fails_its_own_criterion(self):
        cases = {
            "1": lambda v: {**GOOD(v), "high": v in J.CUT and v != "3.9 link"},
            "2": lambda v: {**GOOD(v), "high": v in J.CUT or v == S.FULL},
            "3": lambda v: {**GOOD(v), "high": v in J.CUT or v == "lisp"},
            "4": lambda v: {**GOOD(v), "high": v in J.CUT + J.LOW, "low": False},
            "5": lambda v: {**GOOD(v), "low": v in J.LOW or v == "automatic gain"},
        }
        for k, new in cases.items():
            r = outcome(rows(new, MOVE))
            self.assertEqual({q for q, (ok, _) in r.items() if not ok}, {k})

    def test_each_fault_fails_its_own_criterion_of_amendment_2(self):
        def second(new):
            out, _, _ = J.score(rows(new, MOVE), lambda f: f, S.labels())
            bad = {q[0] for q, (ok, j) in J.second(out).items() if not (ok and j)}
            return bad

        self.assertEqual(second(GOOD), set())
        cases = {
            "A": lambda v: {**GOOD(v), "high": v in J.CUT and v != "GSM"},
            "C": lambda v: {**GOOD(v), "low": GOOD(v)["low"] or v == S.FULL},
            "D": lambda v: {**GOOD(v), "high": v in J.CUT or v == "few s"},
            "E": lambda v: {**GOOD(v), "high": v in J.CUT or v == "noise 18"},
            "F": lambda v: {**GOOD(v), "low": v in J.LOW},
            "G": lambda v: {**GOOD(v), "end": "gradual"},
        }
        for k, new in cases.items():
            self.assertEqual(second(new), {k})
        self.assertIn("B", second(lambda v: {"high": False, "low": False, "end": None}))

    def test_the_choice(self):
        good, bad = {"A": (True, True)}, {"A": (False, True)}
        got = [J.choose(a, b) for a, b in ((good, good), (good, bad), (bad, bad))]
        self.assertEqual(got, ["either check", "simple check", None])
        self.assertIsNone(J.choose({"A": (True, False)}, bad))
        found = {"band": {"status": "suspect", "edge": 3500}}
        self.assertEqual(J.either(found, GOOD(S.FULL))["end"], "under 5")
        self.assertEqual(J.either(found, GOOD("5.5 steep"))["end"], "over 5")

    def test_the_rule_on_the_test_clip(self):
        sys.path.insert(0, HERE)
        import rule

        x = np.fromfile(CLIP, "<f4")
        out = M.variants(x, 16000, {"id": "a_long", "speaker": "a"})
        got = {k: rule.decide(F.features(v)) for k, v in out.items()}
        for v in (S.FULL, *J.VOICES):
            self.assertEqual((got[v]["high"], got[v]["low"]), (False, False), v)
        for v in J.STEEP:
            self.assertEqual(got[v]["end"], "under 5", v)
        self.assertEqual(got["5.5 steep"]["end"], "over 5")
        self.assertTrue(got["300 steep"]["low"] and got["3.4 phone"]["low"])

    def test_as_good_as_today_is_not_enough(self):
        data = rows(
            lambda v: {**GOOD(v), "high": v in J.CUT and v != "3.9 link"},
            MOVE,
            edge=lambda v: 3500 if v in J.CUT and v != "3.9 link" else None,
        )
        self.assertFalse(outcome(data)["1"][0])

    def test_few_people_are_not_a_finding(self):
        self.assertFalse(outcome(rows(GOOD, MOVE, n=40))["2"][1])

    def test_small_counts_are_bounds(self):
        one = lambda k, kp: J.cell(
            [
                {"private": p, "v": i < h}
                for p, h, n in ((False, k, 100), (True, kp, 100))
                for i in range(n)
            ],
            ["v"],
            lambda p, v: True,
            bool,
        )
        got = [J.share(one(k, kp)) for k, kp in ((0, 3), (100, 97), (20, 30))]
        self.assertEqual(got, ["0 to 4 %", "96 to 100 %", "25 %"])
        many = J.cell(
            [{"private": True, "a": i < 4, "b": i < 4} for i in range(60)],
            ["a", "b"],
            lambda p, v: True,
            bool,
        )
        self.assertEqual(J.share(many), "about 5 %")

    def test_the_tables_are_written(self):
        import json, subprocess, tempfile

        with tempfile.TemporaryDirectory() as d:
            p = lambda n: os.path.join(d, n)
            with open(p("rule.py"), "w") as f:
                f.write("def decide(f):\n    return f\n")
            with open(p("rows.jsonl"), "w") as f:
                f.writelines(json.dumps(r) + "\n" for r in rows(GOOD, MOVE, n=120))
            code = f"import sys; sys.path[:0] = [{d!r}, {HERE!r}]; import rule, judge; judge.main()"
            args = [p("out.md"), p("out.json"), p("rows.jsonl")]
            subprocess.run([sys.executable, "-c", code, *args], check=True)
            check = os.path.join(HERE, "../private_out.py")
            subprocess.run([sys.executable, check, *args[:2]], check=True)
            with open(p("out.md")) as f:
                self.assertIn("| GSM |", f.read())


if __name__ == "__main__":
    unittest.main()
