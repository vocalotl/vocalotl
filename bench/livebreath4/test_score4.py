"""Synthetic tests of score4.py and prep28.py: python3 -I bench/livebreath4/test_score4.py"""

import contextlib, io, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import criteria4 as C  # noqa: E402
import guard4 as G  # noqa: E402
import prep28 as P  # noqa: E402
import score4 as S  # noqa: E402


def cond(truth, n=300, noisy=0, flips=0, **change):
    r = {"n": n, "noisy": noisy, "flips": flips, **change}
    return {"truth": truth, "mismatch": 0, "speech": 400, "rules": {"R": r}}


def unit(sex="F", hi=20.0):
    c = {"clean": cond([60.0]), "runon clean": cond([None], n=0)}
    c["runon room 30"] = cond([35.0])
    for k in S.KINDS:
        c |= {f"{k} 30": cond([35.0]), f"{k} 20": cond([29.0], noisy=30, flips=3)}
        c[f"{k} 15"] = cond([20.0], noisy=270, flips=1)
    late = dict(set_s=None, clear_s=4.0, early=[0, 100], miss=[25, 100], stay=[0, 100])
    for x in [*(f"change {k}" for k in S.KINDS), "runon change room"]:
        c[x] = cond([35.0, hi], **late)
    off = dict(saved=16.0, live=15.0, vowels=15.8, inside=15.9, outside=13.9)
    off |= dict(pooled=15.1, share_outside=0.4, ungated=14.9, share_gated_out=0.1)
    off["readings"] = [15.0, 18.0, 12.0]
    return {"sex": sex, "conds": c, "offset": off}


class Score(unittest.TestCase):
    def test_measures(self):
        v = {k: x[0] for k, x in S.per_speaker([unit()], "R").items()}
        self.assertAlmostEqual(v["flips room"], 4 / 3)  # 4 changes in 3 minutes
        self.assertAlmostEqual(v["wrong room"], 60 / 900)
        self.assertAlmostEqual(v["wrong clear room"], 30 / 600)
        self.assertEqual(v["judged clean"], 0.75)
        self.assertNotIn("wrong runon clean", v)  # no figure for the stream
        got = [v[f"{k} change hum"] for k in ("set", "set late", "clear", "miss")]
        self.assertEqual(got, [60.0, 1.0, 4.0, 0.25])

    def test_a_change_that_is_none_is_left_out(self):
        self.assertIsNone(S.change(unit(hi=29.0), "R", "change room"))

    def test_offset_parts_add_up(self):
        p = S.parts(unit()["offset"])
        vals = list(p.values())
        self.assertAlmostEqual(vals[0], sum(vals[1:5]))
        self.assertAlmostEqual(p["(calibration 1.36: readings over the band)"], 1 / 3)
        self.assertAlmostEqual(p["(calibration 1.36: readings under the band)"], 1 / 3)
        self.assertIsNone(S.parts({**unit()["offset"], "saved": None}))

    def test_small_cells_are_not_printed(self):
        for n, there in ((9, False), (10, True)):
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                S.show_rules([unit()] * n)
                us = [unit() for _ in range(n)]
                for i, u in enumerate(us):
                    u["offset"]["saved"] += i / 10
                S.show_offset(us, "x")
            self.assertEqual("  R " in out.getvalue(), there)
            self.assertEqual("(saved)" in out.getvalue(), there)

    def test_criteria(self):
        us = []
        for i in range(80):
            u = unit("FM"[i // 40])
            u["offset"]["live"] = u["offset"]["saved"] - 0.7 + (i % 5 - 2) / 10
            for c in u["conds"].values():
                r = c["rules"].pop("R")
                c["rules"] = {C.NEW: dict(r), C.OLD: dict(r)}
                if "set_s" in r:
                    c["rules"][C.NEW]["set_s"] = 5.0
            for k in S.KINDS:
                u["conds"][f"{k} 20"]["rules"][C.OLD]["flips"] = 6
            us.append(u)

        def run(f, *a):
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                return f(*a), out.getvalue()

        ok, text = run(C.judge, us, us)
        self.assertTrue(ok, text)
        self.assertRegex(run(C.power, us, us, 20)[1], r"every criterion +power 1\.000")
        for u in us:
            u["conds"]["change hum"]["rules"][C.NEW]["set_s"] = None
        ok, text = run(C.judge, us, us)
        self.assertFalse(ok)
        self.assertEqual(text.count(" FAIL"), 1)
        self.assertFalse(run(C.judge, us[:40], us[:40])[0])  # too few speakers

    def test_guard(self):
        art = [{"name": G.ART, "workflow_run": {"id": 7}}]
        ok = dict(attempt=1, run_id=7, doc="", artifacts=art, frozen={"a": "x"})
        self.assertEqual(G.refusals(**ok, now=lambda p: "x"), [])
        done = "Confirm run (scored once): 7"
        for bad in (dict(attempt=2), dict(run_id=8), dict(doc=done), dict(frozen={})):
            self.assertEqual(len(G.refusals(**{**ok, **bad}, now=lambda p: "x")), 1)
        self.assertEqual(len(G.refusals(**ok, now=lambda p: "y")), 1)

    def test_shards_split_the_speakers(self):
        rows = [
            (f"{i:016x}", "F", "explore" if i % 2 else "confirm") for i in range(40)
        ]
        got = [P.mine(rows, "explore", f"{k}/8") for k in range(8)]
        self.assertEqual(sum(map(len, got)), 20)
        self.assertEqual(set().union(*got), {r[0] for r in rows if r[2] == "explore"})


if __name__ == "__main__":
    unittest.main()
