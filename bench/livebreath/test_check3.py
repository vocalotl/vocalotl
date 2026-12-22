"""Tests of the speaker pick, guard and scorer of prereg-live-breath-noise-real.md.  python3 -I bench/livebreath/test_check3.py"""

import contextlib, io, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check3_pick as K  # noqa: E402
import check3_guard as G  # noqa: E402
import check3_score as S  # noqa: E402


def spk(i, label="F"):
    return {
        "corpus": "commonvoice",
        "speaker": f"{i:016x}",
        "label": label,
        "fold": 0,
        "subset": "a-1",
    }


class Pick(unittest.TestCase):
    def test_never_an_earlier_live_study_or_the_dev_list(self):
        sp = [spk(i) for i in range(10)] + [spk(100 + i, "M") for i in range(10)]
        table = {s["speaker"]: {"ds-a-1": {0: 25}} for s in sp}
        dev = {f"{i:016x}" for i in (0, 100)}
        earlier = {f"{i:016x}" for i in (2, 3, 101)}
        rows, counts = K.pick(
            {"speakers": sp}, table, dev, set(), earlier, n_explore=2, n_confirm=3
        )
        self.assertFalse({r[0] for r in rows} & (dev | earlier))
        self.assertEqual(counts["F/picked_explore"], 2)
        self.assertEqual(counts["M/picked_confirm"], 3)

    def test_order_is_not_the_floor_studys(self):
        import floor_pick as F

        ids = [f"{i:016x}" for i in range(50)]
        self.assertNotEqual(
            sorted(ids, key=K.order)[:12], sorted(ids, key=F.order)[:12]
        )


class Once(unittest.TestCase):
    ART = [{"name": G.ART, "workflow_run": {"id": 9}}]

    def test_guards(self):
        self.assertEqual(
            G.refusals("explore", 3, 1, "Confirm run (scored once): 9", self.ART), []
        )
        self.assertEqual(G.refusals("confirm", 1, 7, "none", []), [])
        self.assertEqual(len(G.refusals("confirm", 2, 7, "none", [])), 1)
        self.assertEqual(len(G.refusals("confirm", 1, 7, "none", self.ART)), 1)
        self.assertEqual(
            len(G.refusals("confirm", 1, 7, "x\nConfirm run (scored once): 9\n", [])), 1
        )
        self.assertEqual(G.refusals("confirm", 1, 9, "none", self.ART), [])


def cond(von, rules, e1=0.0):
    """One condition: rules {name: (n_val, n_fig, n_agree, med)}."""
    return {
        "n_both": 100,
        "sum_d": 100 * e1,
        "sum_ad": 5.0,
        "n_app_only": 0,
        "n_study_only": 0,
        "n_none": 0,
        "von_study": von,
        "von_app": von,
        "n_von": 100,
        "n_value_no_von": 0,
        "dur_s": 60,
        "rules": [
            {
                "rule": r,
                "n_val": v[0],
                "n_fig": v[1],
                "n_agree": v[2],
                "n_show": v[1],
                "med": v[3],
                "n_flip": 0,
            }
            for r, v in rules.items()
        ],
    }


def unit(speed, agree=None, cover=None, e1=0.0, von_hi=20.0):
    """speed {rule: (set_s, clear_s)} (None: not within the time); agree/cover {rule: share} (default 1)."""
    agree, cover = agree or {}, cover or {}
    vons = {"clean": 60.0, "30": 34.0, "20": 27.0, "15": 23.0}
    conds = {}
    for c, v in vons.items():
        rules = {
            r: (
                100,
                round(100 * cover.get(r, 1.0)),
                round(100 * cover.get(r, 1.0) * agree.get(r, 1.0)),
                v,
            )
            for r in S.RULES
        }
        conds[c] = cond(v, rules, e1)
    sw = [
        {
            "rule": r,
            "set_s": speed[r][0],
            "clear_s": speed[r][1],
            "before": False,
            "during": True,
        }
        for r in S.RULES
    ]
    return {
        "unit": "u",
        "sex": "F",
        "env": "X",
        "dur_s": 60,
        "conds": conds,
        "switch": {"dur_s": 100, "von_lo": 34.0, "von_hi": von_hi, "rules": sw},
    }


FAST = {"V60": (None, 2.0), "R3": (2.0, 1.0), "R4": (3.0, 1.0), "R6": (5.5, 1.0)}


class Score(unittest.TestCase):
    def figs(self, units):
        return {r: S.item2(units, r) for r in S.RULES}

    def test_unset_counts_as_the_whole_30_s_and_ineligible_speakers_are_left_out(self):
        f = self.figs([unit(FAST), unit(FAST), unit(FAST, von_hi=29.0)])
        self.assertEqual(f["V60"]["switch"]["set"], 30.0)
        self.assertEqual(f["V60"]["switch"]["speakers"], 2)
        self.assertEqual(f["R6"]["switch"]["set"], 5.5)

    def test_pass_needs_every_criterion_against_v60(self):
        f = self.figs([unit(FAST)] * 3)
        self.assertTrue(S.passes(f["R3"], f["V60"])[0])
        self.assertEqual(S.passes(f["R6"], f["V60"])[1], ["F4 set"])
        f = self.figs([unit(FAST, agree={"R3": 0.97})] * 3)
        self.assertEqual(
            S.passes(f["R3"], f["V60"])[1], ["F2 clean", "F2 30", "F2 20", "F2 15"]
        )
        f = self.figs([unit(FAST, cover={"R3": 0.94})] * 3)
        self.assertIn("F3 clean", S.passes(f["R3"], f["V60"])[1])

    def test_choice_best_agreement_then_fastest_then_longest(self):
        f = self.figs([unit(FAST)] * 3)
        self.assertEqual(S.choose(f), "R3")
        f = self.figs([unit(FAST, agree={"R3": 0.985, "R4": 0.99})] * 3)
        self.assertEqual(S.choose(f), "R4")
        f = self.figs([unit(FAST, agree={"R3": 0.996})] * 3)
        self.assertEqual(S.choose(f), "R3")  # within 0.5 point: the faster
        f = self.figs(
            [
                unit(
                    {
                        "V60": (None, 2.0),
                        "R3": (3.0, 1.0),
                        "R4": (3.0, 1.0),
                        "R6": (9.0, 1.0),
                    }
                )
            ]
            * 3
        )
        self.assertEqual(S.choose(f), "R4")
        f = self.figs([unit({r: (9.0, 1.0) for r in S.RULES})] * 3)
        self.assertIsNone(S.choose(f))

    def test_item3(self):
        ok, bad = S.item3_pass(S.item3([unit(FAST, e1=0.04)] * 2))
        self.assertTrue(ok)
        ok, bad = S.item3_pass(S.item3([unit(FAST, e1=0.06), unit(FAST, e1=0.05)]))
        self.assertEqual(bad, ["E1 clean", "E1 30", "E1 20", "E1 15"])

    def test_modes(self):
        self.assertEqual(S.parse_mode("confirm:R4"), ("confirm", "R4"))
        self.assertEqual(S.parse_mode("confirm:none"), ("confirm", None))
        for bad in ("confirm", "confirm:R8", "confirm:V60", "explor"):
            with self.assertRaises(SystemExit):
                S.parse_mode(bad)

    def test_prints_pooled_figures_only(self):
        import json, tempfile

        with tempfile.NamedTemporaryFile("w", suffix=".jsonl", delete=False) as f:
            for _ in range(3):
                f.write(json.dumps(unit(FAST)) + "\n")
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            S.main(["explore", f.name])
        os.unlink(f.name)
        self.assertIn("pick: R3", out.getvalue())
        self.assertIn("item 3: PASS", out.getvalue())
        self.assertNotIn('"unit"', out.getvalue())


if __name__ == "__main__":
    unittest.main()
