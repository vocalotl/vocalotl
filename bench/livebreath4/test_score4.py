"""Synthetic tests of score4.py and prep28.py: python3 -I bench/livebreath4/test_score4.py"""

import contextlib, hashlib, io, os, sys, unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import criteria4 as C  # noqa: E402
import guard4 as G  # noqa: E402
import prep28 as P  # noqa: E402
import score4 as S  # noqa: E402


def cond(truth, n=300, noisy=0, flips=0, reading=None, **change):
    reading = n - noisy if reading is None else reading
    r = {
        "n": n,
        "noisy": noisy,
        "reading": reading,
        "flips": flips,
        "noisy_flips": flips,
        **change,
    }
    return {
        "truth": truth,
        "live": 15.5,
        "mismatch": 0,
        "speech": 400,
        "rules": {"R": r},
    }


def unit(sex="F", hi=20.0):
    c = {"clean": cond([60.0], reading=225), "runon clean": cond([None], reading=0)}
    c["runon room 30"] = cond([35.0])
    for k in S.KINDS:
        c |= {f"{k} 30": cond([35.0]), f"{k} 20": cond([29.0], noisy=30, flips=3)}
        c[f"{k} 15"] = cond([20.0], noisy=270, flips=1)
    c |= {f"{k} {d}": cond([38.0]) for k in C.BREATHS.values() for d in (15, 20)}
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
        self.assertAlmostEqual(v["flips room 20"], 3)  # 3 changes in a minute
        self.assertAlmostEqual(
            v["wrong room 15"], 0.1
        )  # a reading though the room is noisy
        self.assertAlmostEqual(v["wrong room 20"], 0.1)  # noisy though it is not
        self.assertAlmostEqual(v["wrong sure"], 0.05)
        self.assertEqual(v["shown clean"], 0.75)
        self.assertNotIn("noisy runon clean", v)  # no figure for the stream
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
                rec = [unit() for _ in range(n)]
                for u in rec:
                    u["conds"]["room 20"]["rec"] = "X"
                rec[0]["conds"]["room 20"]["truth"] = [None]
                S.show_recordings(rec + [unit()])
                us = [unit() for _ in range(n)]
                for i, u in enumerate(us):
                    u["offset"]["saved"] += i / 10
                S.show_offset(us, "x")
            self.assertEqual("  R " in out.getvalue(), there)
            self.assertNotIn("recording X", out.getvalue())  # 9 at most count
            self.assertEqual("(saved)" in out.getvalue(), there)

    def test_criteria(self):
        us = []
        for i in range(160):
            u = unit("FM"[i // 80])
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

        ok, text = run(C.judge, us)
        self.assertTrue(ok, text)
        self.assertRegex(run(C.power, us, 20)[1], r"every criterion +power 1\.000")
        self.assertFalse(run(C.judge, us[:80])[0])  # too few speakers
        us[3]["conds"]["clean"]["mismatch"] = 1
        ok, text = run(C.judge, us)
        self.assertEqual((ok, text.count(" FAIL")), (False, 1))
        us[3]["conds"]["clean"]["mismatch"] = 0
        for u in us:
            u["conds"]["change hum"]["rules"][C.NEW]["set_s"] = None
        ok, text = run(C.judge, us)
        self.assertEqual((ok, text.count(" FAIL")), (False, 1))

    def test_figures(self):
        # upper end of the one-sided 95 % Wilson interval: 0 of 160, and 8 of 124
        self.assertAlmostEqual(C.value("share", [0.0] * 160), 0.0166, 3)
        self.assertAlmostEqual(C.value("share", [1.0] * 8 + [0.0] * 116), 0.1109, 3)
        self.assertAlmostEqual(
            C.value("bias", [-1.0, -2.0, -3.0, -2.0]), 2 + 1.96 * 0.8165 / 2, 3
        )

    def state(self, **kw):
        frozen = b'{"trees": {"a": "x"}}'
        doc = f"`frozen4.json` sha256: `{hashlib.sha256(frozen).hexdigest()}`\n"
        s = dict(attempt=1, artifacts=[], assets=["locked.tsv"], results="")
        return {**s, "prereg": doc, "frozen": frozen, "now": {"a": "x"}, **kw}

    def test_guard(self):
        ok = self.state()
        self.assertEqual(G.refusals(ok), [])
        for name, r in G.selftest(ok):
            self.assertEqual(len(r), 1, name)
        for bad in (dict(prereg=""), dict(frozen=b""), dict(now={"a": None})):
            self.assertTrue(G.refusals(self.state(**bad)), bad)
        # the last named hash counts, so an amendment can freeze anew
        old = "`frozen4.json` sha256: `" + "0" * 64 + "`\n"
        self.assertEqual(G.refusals(self.state(prereg=old + ok["prereg"])), [])
        self.assertTrue(G.refusals(self.state(prereg=ok["prereg"] + old)))

    def test_guard_fails_closed(self):
        gone = G.subprocess.CompletedProcess([], 1, b"", b"gh: Not Found (HTTP 404)")
        with mock.patch.dict(os.environ, GITHUB_REPOSITORY="a/b"):
            with mock.patch.object(G, "gh", lambda *a, **k: gone):
                self.assertEqual(G.on_main("x", optional=True), b"")
                self.assertRaises(SystemExit, G.on_main, "x")
                self.assertRaises(SystemExit, G.state, "1")

    def test_shards_split_the_speakers(self):
        rows = [
            (f"{i:016x}", "F", "explore" if i % 2 else "confirm") for i in range(40)
        ]
        got = [P.mine(rows, "explore", f"{k}/8") for k in range(8)]
        self.assertEqual(sum(map(len, got)), 20)
        self.assertEqual(set().union(*got), {r[0] for r in rows if r[2] == "explore"})


if __name__ == "__main__":
    unittest.main()
