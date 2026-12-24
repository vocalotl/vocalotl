"""python3 bench/bandheard/test_factors.py: the widening of the shown range on made-up takes."""

import copy, os, sys, unittest

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import factors as T  # noqa: E402
import factors2 as N  # noqa: E402

H = T.Heard()


def errors(times, n=300):
    rng, chol = np.random.default_rng(3), np.linalg.cholesky(H.sigma_e)
    return {
        g: [times * rng.standard_normal((2, 7)) @ chol.T for _ in range(n)]
        for g in "FM"
    }


def rows(corpus="libri", n=60):
    """Good takes of typical voices, one per speaker, with a noisy, a cut and a short version."""
    rng, label = np.random.default_rng(4), T.S.labels()
    who = [k for k in label if k[0] == T.S.CORPUS[corpus]]
    out = []
    for g, k in (("F", 0), ("M", 1)):
        for key in [w for w in who if label[w] == g][:n]:
            z = H.fit.mu[k] + 0.4 * rng.standard_normal(7)
            base = {
                "corpus": corpus,
                "speaker": key[1],
                "length": "long",
                "variant": "full",
                "fatal": None,
                "excluded": {},
                "snr": 30.0,
                "vowels": 60,
                "vLnS": 1e-4,
                "values": dict(zip(T.CUES, (z * H.fit.scale + H.fit.center).tolist())),
                "arms": {"all": {"at": 0.0}},
            }
            out.append(base)
            for change in (
                {"variant": "white 18", "snr": 17.0},
                {"variant": "white 12", "snr": 12.0},
                {"variant": "5.5 steep"},
                {"length": "8s", "vowels": 15},
                {"length": "5s", "vowels": 11},
            ):
                out.append({**copy.deepcopy(base), **change})
    return out


class Factors(unittest.TestCase):
    def test_the_range_is_that_of_the_map(self):
        for r in rows(n=5):
            x = np.array(T.values(r))
            got = H.place(H.z(x), r["vLnS"], [1.3])
            want = T.H.one_take_range(
                H.fit, H.thr, x, r["vLnS"], H.noise * 1.3 * H.fit.scale
            )
            if got:
                np.testing.assert_allclose(got[1][0], want[:2], atol=1e-9)

    def test_right_and_too_small_errors(self):
        good = T.takes(rows())["good"]
        for times, lo, hi in ((1.0, 1.0, 1.2), (1.5, 1.4, 1.8)):
            w = T.factor(T.case_holds(H, good, errors(times)))
            self.assertTrue(lo <= w <= hi, (times, w))
        for c in T.cue_holds(errors(1.5), H.sigma_e).values():
            self.assertTrue(1.4 <= T.factor(c) <= 1.65)

    def test_the_next_take_needs_a_wider_range_than_the_usual_voice(self):
        good, right = T.takes(rows())["good"], errors(1.0)
        # these are deviations of two independent draws; the scale of n = 2 is taken off again inside
        both = {g: [e * np.sqrt(2) for e in v] for g, v in right.items()}
        usual = N.factor(N.case_holds(H, good, right, "usual voice"))
        self.assertTrue(0.9 <= usual <= 1.15, usual)
        after = N.factor(N.case_holds(H, good, both, "next take"))
        self.assertTrue(1.3 <= after <= 1.6, after)

    def test_takes_of_each_case(self):
        t = T.takes(rows(n=3))
        self.assertEqual([len(t[c]) for c in T.CASES], [6] * 4)
        for c in T.CASES:
            for _, items in t[c].values():
                self.assertEqual(len(items), 1)
        noisy = next(iter(t["15 to 20 dB"].values()))[1][0][1]
        few = next(iter(t["10 to 19 vowels"].values()))[1][0][1]
        self.assertEqual((noisy["snr"], few["vowels"]), (17.0, 15))

    def test_a_noisy_take_with_few_vowels_is_in_no_case(self):
        rs = rows(n=1)
        for r in rs:
            if r["variant"] == "white 18":
                r["vowels"] = 15
            if r["length"] in ("8s", "5s"):
                r["snr"] = 17.0
        t = T.takes(rs)
        self.assertEqual((len(t["15 to 20 dB"]), len(t["10 to 19 vowels"])), (0, 0))

    def test_no_factor_when_none_holds(self):
        never = [(False, np.zeros(len(T.GRID)))] * 30
        shares = {"F": never, "M": never}
        self.assertIsNone(T.factor(shares))
        self.assertIn("none", T.line("x", shares, None)[0])


if __name__ == "__main__":
    unittest.main()
