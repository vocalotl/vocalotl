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
        self.assertEqual(set(self.out), {S.FULL, "noise 18", *J.CUT, *J.LOW, *J.VOICES})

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
                for v in [S.FULL, "noise 18", *J.CUT, *J.LOW, *J.VOICES]:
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


GOOD = lambda v: {"high": v in J.CUT, "low": v in J.LOW}
MOVE = lambda v, g: -0.3 if v in J.CUT[:4] else 0.0


class Scorer(unittest.TestCase):
    def test_a_check_that_works(self):
        self.assertEqual(outcome(rows(GOOD, MOVE)), {k: (True, True) for k in "12345"})

    def test_each_fault_fails_its_own_criterion(self):
        cases = {
            "1": lambda v: {**GOOD(v), "high": v in J.CUT[1:]},
            "2": lambda v: {**GOOD(v), "high": v in J.CUT or v == S.FULL},
            "3": lambda v: {**GOOD(v), "high": v in J.CUT or v == "lisp"},
            "4": lambda v: {"high": v in J.CUT + J.LOW, "low": False},
            "5": lambda v: {**GOOD(v), "low": v in J.LOW or v == "noise 18"},
        }
        for k, new in cases.items():
            r = outcome(rows(new, MOVE))
            self.assertEqual({q for q, (ok, _) in r.items() if not ok}, {k})

    def test_as_good_as_today_is_not_enough(self):
        data = rows(
            lambda v: {**GOOD(v), "high": v in J.CUT[1:]},
            MOVE,
            edge=lambda v: 3500 if v in J.CUT[1:] else None,
        )
        self.assertFalse(outcome(data)["1"][0])

    def test_few_people_are_not_a_finding(self):
        self.assertFalse(outcome(rows(GOOD, MOVE, n=40))["2"][1])

    def test_small_counts_are_bounds(self):
        self.assertEqual(
            [J.share(3, 200), J.share(195, 200), J.share(50, 200)],
            ["under 5 %", "over 95 %", "25 %"],
        )


if __name__ == "__main__":
    unittest.main()
