"""Synthetic tests of score5.py and arte.py: python3 -I bench/livebreath5/test_score5.py"""

import contextlib, io, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arte as A  # noqa: E402
import score5 as S  # noqa: E402


def hist(**at):
    h = [0] * 36
    for k, n in at.items():
        h[int(k[1:]) - S.BIN0] = n
    return h


def cond(reading, noisy=None, flips=0, truth=35.0, rec="X", **more):
    noisy = noisy or hist()
    r = {"n": 300, "shown": sum(reading) + sum(noisy), "flips": flips, "noisy": noisy, "reading": reading}  # fmt: skip
    r |= {"cmp": sum(reading), "bad": sum(reading) // 10, **more}
    off = [[0.0, 0.0, 0.0] for _ in range(36)]
    off[12] = [100.0, 50.0, 20.0]
    return {"rec": rec, "truth": truth, "local": truth, "mismatch": 0, "off": off, "rules": {"R": r}}  # fmt: skip


def unit(loud_db=18.0, set_s=None):
    quiet = lambda: cond(hist(d36=280), hist(d36=20))
    c = {x: quiet() for x in ("clean", "long", *S.QUIET_STREAMS, "talker spells", "talker steady", "spells room", "spells babble")}  # fmt: skip
    for k in S.KINDS:
        c |= {f"{k} 30": quiet(), f"{k} 25": quiet(), f"{k} 20": cond(hist(d28=300))}
        c[f"{k} 15"] = cond(hist(d20=60), hist(d20=180, d25=60), 3, 20.0)
    ch = dict(set_s=set_s, clear_s=4.0, miss=[25, 100], loud_db=loud_db, quiet_db=36.0)
    for x in [*S.KINDS, "rarely", "breaths"]:
        c[f"change {x}"] = cond(hist(d36=200), hist(d18=100), 2, **ch)
    return {"sex": "F", "conds": c}


class Score(unittest.TestCase):
    def test_only_the_clear_cases_count(self):
        u = unit()
        self.assertAlmostEqual(S.loud(u, "R", S.steady()), 0.25)
        self.assertAlmostEqual(S.quiet(u, "R", S.steady()), 20 / 300)
        self.assertIsNone(S.loud(u, "R", ["room 20"]))  # 28 dB: neither
        self.assertAlmostEqual(S.flips(u, "R", ["room 15"]), 3)  # a minute of updates
        self.assertAlmostEqual(S.bad(u, "R", ["room 15"]), 0.1)

    def test_a_change_counts_where_it_is_one(self):
        got = S.change(unit(), "R", "change room")
        self.assertEqual(got, {"set": 60.0, "clear": 4.0, "miss": 0.25})
        got = S.change(unit(loud_db=25.0), "R", "change room")
        self.assertEqual(got, {"set": None, "clear": 4.0, "miss": None})

    def test_small_cells_are_not_printed(self):
        for show in (S.show_rules, S.show_places, S.show_off):
            for n in (9, 10):
                out = io.StringIO()
                with contextlib.redirect_stdout(out):
                    show([unit() for _ in range(n)])
                rows = [l for l in out.getvalue().splitlines() if l.startswith(("loud", "X", "room"))]  # fmt: skip
                self.assertEqual(any(c.isdigit() for l in rows for c in l.split("(")[-1].replace("under 10", "") if show != S.show_rules or "%" in l), n == 10, show)  # fmt: skip


class Arte(unittest.TestCase):
    def test_every_place_is_pinned(self):
        self.assertEqual({n + "_binaural.7z" for n in A.PLACES.values()}, set(A.pinned()))  # fmt: skip

    def test_the_recording_is_not_the_impulse_response(self):
        x = [f"1_{r}binaural_{e}.wav" for r in ("RIR_0deg_", "") for e in ("noEQ", "withEQ")]  # fmt: skip
        self.assertEqual(A.recording(x), "1_binaural_withEQ.wav")
        self.assertRaises(SystemExit, A.recording, x[:2])


if __name__ == "__main__":
    unittest.main()
