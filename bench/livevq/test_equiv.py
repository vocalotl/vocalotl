"""Tests of the live breathiness equivalence scorer.  python3 -I bench/livevq/test_equiv.py"""

import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import equiv_score as E  # noqa: E402


def cond(d, n=100, von_app=30.0, von_study=30.0, app=0, study=0):
    return {
        "n_both": n,
        "sum_d": d * n,
        "sum_ad": abs(d) * n,
        "n_app_only": app,
        "n_study_only": study,
        "n_none": 0,
        "von_study": von_study,
        "von_app": von_app,
        "n_von": n,
        "n_value_no_von": 0,
    }


def unit(d, **k):
    return {"unit": "x", "conds": {c: cond(d, **k) for c in E.CONDS}}


class Score(unittest.TestCase):
    def test_pass_within_both_tolerances(self):
        figs = {c: E.cond_figures([unit(0.04), unit(0.02)], c) for c in E.CONDS}
        self.assertAlmostEqual(figs["20"]["e1"], 0.03)
        self.assertTrue(E.verdict(figs)[0])

    def test_e1_is_the_mean_of_speaker_means_not_of_updates(self):
        figs = {
            c: E.cond_figures([unit(0.0, n=1000), unit(0.12, n=10)], c) for c in E.CONDS
        }
        self.assertAlmostEqual(figs["clean"]["e1"], 0.06)
        self.assertLess(figs["clean"]["pooled_mean"], 0.002)
        ok, bad = E.verdict(figs)
        self.assertFalse(ok)
        self.assertTrue(all(b.startswith("E1") for b in bad))

    def test_e2_fails_on_a_voice_over_noise_shift_and_clean_is_not_judged(self):
        units = [unit(0.0, von_app=27.0, von_study=27.6)]
        figs = {c: E.cond_figures(units, c) for c in E.CONDS}
        ok, bad = E.verdict(figs)
        self.assertFalse(ok)
        self.assertEqual(
            sorted(b.split(":")[0] for b in bad), ["E2 15", "E2 20", "E2 30"]
        )

    def test_no_speaker_read_fails(self):
        figs = {c: E.cond_figures([unit(0.0, n=0)], c) for c in E.CONDS}
        self.assertFalse(E.verdict(figs)[0])


if __name__ == "__main__":
    unittest.main()
