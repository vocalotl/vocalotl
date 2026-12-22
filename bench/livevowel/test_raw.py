"""Tests of raw_prep.py and raw_score.py on synthetic values: python3 -m unittest bench/livevowel/test_raw.py"""

import math, os, random, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import raw_guard as G  # noqa: E402
import raw_prep as P  # noqa: E402
import raw_score as S  # noqa: E402


def unit(i, bias=0.0, var="", level=0.0, seed=0, n=300, sd=0.05, step=None):
    """Dots every 0.4 s: IY (label 7) `bias` above the rest."""
    rng = random.Random(f"{i}{seed}")
    out = []
    for k in range(n):
        v = rng.choice([1, 4, 6, 7])
        t = 0.4 * k
        x = (
            level
            + (bias if v == 7 else 0)
            + rng.gauss(0, sd)
            + (step[1] if step and t >= step[0] else 0)
        )
        out.append(
            [t, t + 0.1, t + 0.3, v, v, 1.0, 0.9, 150 + rng.random(), x, x, x, 8]
        )
    u = {
        "id": str(i),
        "variant": var,
        "sex": "F",
        "saved": level,
        "dur_s": 0.4 * n,
        "voiced_s": 0.2 * n,
        "utts": [0.0, 0.2 * n],
    }
    return u | {k: out for k in ("closed", "open", "oracle", "oracle_open")}


class Raw(unittest.TestCase):
    def test_scatter_rate_and_delay(self):
        a = S.arm([unit(i, level=0.02 * i) for i in range(6)])
        self.assertAlmostEqual(a["single"]["sd_pct"], 5.1, delta=0.5)
        self.assertAlmostEqual(a["rate"]["per_s"], 2.5, places=2)
        self.assertAlmostEqual(a["delay"]["from_end_p50"], 0.2, places=6)
        self.assertLess(abs(a["together"]["corr_lag1"]), 0.08)

    def test_a_vowel_that_always_reads_bright_is_found_and_removed(self):
        us = [unit(i, bias=0.1) for i in range(8)]
        a = S.arm(us)
        self.assertGreater(a["vowels"]["IY"]["mean_pct"], 5)
        self.assertEqual(a["vowels"]["IY"]["speakers_same_side"], 1)
        self.assertGreater(a["parts"]["vowel_common"], 0.2)
        self.assertLess(
            a["fixes"]["vowel offsets"]["sd_pct"], a["fixes"]["as is"]["sd_pct"] - 1
        )

    def test_step_is_timed_from_the_first_vowel_after_it(self):
        us = [
            unit(i, var="step", step=(60.0, math.log(1.1)), sd=0.02) for i in range(5)
        ] + [unit(i, var="same") for i in range(5)]
        s = S.moves(us)["step"]
        self.assertAlmostEqual(s["first_dot_p50"], 0.3, places=6)
        self.assertLess(s["last1"]["half_p50"], s["last5"]["half_p50"])

    def test_a_lasting_stray_is_an_excursion_and_a_short_one_is_not(self):
        far = lambda a, b: [
            ([0, 0, 0.4 * k], 0.1 if a <= k < b else 0.0) for k in range(60)
        ]
        self.assertEqual(S.excursions(far(20, 40)), 1)
        self.assertEqual(S.excursions(far(20, 24)), 0)

    def test_step_unit_is_half_and_half(self):
        self.assertEqual(P.step_rows(list("abcd"), list("ABCD")), list("abCD"))

    def test_holds_with_and_without_dots(self):
        us = [unit(i, var="i_n", n=12) for i in range(5)] + [
            unit(i, var="a_n", n=12) for i in range(5)
        ]
        quiet = unit(9, var="a_n_hum", n=0) | {"dur_s": 2.0}
        h = S.held([*us, quiet])["holds"]
        self.assertEqual(h["a_n_hum"]["no_dot"], 1)
        self.assertGreater(h["i_n"]["flips_per_10_s"], 0)

    def test_guard_catches_confirm_and_locked_speakers(self):
        self.assertEqual(G.bad(["1", "2", "3"], ["2"], ["3"]), {"2", "3"})
        self.assertEqual(G.bad(["1"], ["2"], ["3"]), set())

    def test_synthetic_sounds(self):
        x = P.synth_sounds()
        self.assertIn("breaths", x)
        self.assertTrue(
            all(len(v) == P.SYNTH_S * P.FS and abs(v).max() < 1.5 for v in x.values())
        )


if __name__ == "__main__":
    unittest.main()
