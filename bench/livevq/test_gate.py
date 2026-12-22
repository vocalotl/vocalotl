"""Tests of the gate study's speaker pick and scorer.  python3 -I bench/livevq/test_gate.py"""

import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gate_pick as G  # noqa: E402
import gate_score as GS  # noqa: E402
import gate_guard as GG  # noqa: E402


def spk(i, label="F"):
    return {
        "corpus": "commonvoice",
        "speaker": f"{i:016x}",
        "label": label,
        "fold": 0,
        "subset": "a-1",
    }


class Pick(unittest.TestCase):
    def test_fresh_pool_only_and_never_the_phone_check(self):
        sp = [spk(i) for i in range(10)] + [spk(100 + i, "M") for i in range(10)]
        table = {s["speaker"]: {"ds-a-1": {0: 25}} for s in sp}
        dev = {f"{i:016x}" for i in (0, 1, 100)}
        phone = {f"{i:016x}" for i in (2, 3, 101)}
        rows, counts = G.pick(
            {"speakers": sp}, table, dev, set(), phone, n_explore=2, n_confirm=3
        )
        got = {r[0] for r in rows}
        self.assertFalse(got & (dev | phone))
        self.assertEqual(len(rows), 10)
        self.assertEqual(counts["F/picked_explore"], 2)
        self.assertEqual(counts["M/picked_confirm"], 3)
        # explore comes first in the hash order
        f = sorted((r for r in rows if r[3] == "F"), key=lambda r: G.order(r[0]))
        self.assertEqual([r[5] for r in f], ["explore"] * 2 + ["confirm"] * 3)

    def test_too_few_speakers_fill_explore_first(self):
        sp = [spk(i) for i in range(3)]
        table = {s["speaker"]: {"ds-a-1": {0: 25}} for s in sp}
        rows, _ = G.pick(
            {"speakers": sp}, table, set(), set(), set(), n_explore=2, n_confirm=3
        )
        self.assertEqual(sorted(r[5] for r in rows), ["confirm", "explore", "explore"])


HERE = os.path.dirname(os.path.abspath(__file__))


def read(*parts):
    with open(os.path.join(HERE, *parts), encoding="utf-8") as f:
        return f.read()


PRIM = [("W1f", 6.0), ("B1h", 3.0), ("B1h", 6.0)]


def fake(alone=None, cov=None, clean=True, noise_ok=None, von=None):
    """A scorer result table. alone[(cand, w)] = (pooled, worst); cov[gate] = N3 coverage at 15 dB; noise_ok[(cand, w)] = {snr: bool}."""
    res = {}
    for b in GS.BASES:
        for g in GS.GATES:
            c = f"{b}.{g}"
            for w in GS.WINDOWS:
                a, wo = (alone or {}).get((c, w), (0.0, 0.0))
                res[(c, w, "alone")] = (
                    {"all": a, "env": {"x": wo}, "worst": wo},
                    {"A1": a <= GS.ALONE_ALL, "A2": wo <= GS.ALONE_WORST},
                )
                res[(c, w, "clean")] = (
                    {},
                    {"1": clean if not callable(clean) else clean(c, w)},
                )
                for snr in GS.SNRS:
                    ok = (noise_ok or {}).get((c, w), {}).get(snr, True)
                    v = (von or {}).get((c, w, snr), 20.0)
                    res[(c, w, snr)] = (
                        {
                            "coverage": (cov or {}).get(g, 0.9) if snr == 15.0 else 0.9,
                            "von_median": v,
                        },
                        {"N": ok},
                    )
    return res


def quiet(f):
    import contextlib, io

    with contextlib.redirect_stdout(io.StringIO()) as o:
        r = f()
    return r, o.getvalue()


class Choose(unittest.TestCase):
    def test_highest_coverage_among_gates_within_the_bounds(self):
        cov = {"G6": 0.99, "G10": 0.97, "G10L": 0.91, "G15": 0.90}
        alone = {(f"{b}.G6", w): (0.2, 0.5) for b, w in PRIM}  # G6 outside the bounds
        alone.update(
            {(f"{b}.G10", w): (0.01, 0.142) for b, w in PRIM}
        )  # G10 too: worst 14 %
        alone.update(
            {(f"{b}.G10L", w): (0.01, 0.08) for b, w in PRIM}
        )  # G10L: worst 8 % > 7 %
        alone.update({(f"{b}.G15", w): (0.01, 0.034) for b, w in PRIM})
        g, _ = quiet(lambda: GS.choose(fake(alone=alone, cov=cov)))
        self.assertEqual(g, "G15")

    def test_bounds_are_checked_on_every_primary_and_are_inclusive(self):
        cov = {"G6": 0.99, "G10": 0.97, "G10L": 0.91, "G15": 0.90}
        alone = {
            (f"{b}.G6", w): (GS.PICK_ALL, GS.PICK_WORST) for b, w in PRIM
        }  # exactly on the bounds: within
        g, _ = quiet(lambda: GS.choose(fake(alone=alone, cov=cov)))
        self.assertEqual(g, "G6")
        alone[("B1h.G6", 3.0)] = (0.031, 0.05)  # one primary just over: out
        g, _ = quiet(lambda: GS.choose(fake(alone=alone, cov=cov)))
        self.assertEqual(g, "G10")

    def test_none_within_bounds_takes_the_lowest_worst_environment(self):
        alone = {
            (f"{b}.{g}", w): (0.5, x)
            for g, x in (("G6", 0.5), ("G10", 0.3), ("G10L", 0.2), ("G15", 0.25))
            for b, w in PRIM
        }
        g, out = quiet(lambda: GS.choose(fake(alone=alone)))
        self.assertEqual(g, "G10L")
        self.assertIn("none met the choice bounds", out)


class Decide(unittest.TestCase):
    def ship(self, **kw):
        _, out = quiet(lambda: GS.decide(fake(**kw), "G15"))
        return out

    def test_threshold_is_the_median_rounded_up(self):
        for von, t in ((23.7, 24), (23.0, 23), (23.01, 24), (27.566, 28)):
            out = self.ship(
                von={
                    ("B1h.G15", 6.0, 15.0): von,
                    ("B1h.G15", 3.0, 15.0): von,
                    ("W1f.G15", 6.0, 15.0): von,
                }
            )
            self.assertIn(f"'Too noisy' below {t} dB", out)

    def test_cautious_threshold_uses_20_db_when_15_does_not_pass(self):
        nz = {("B1h.G15", w): {15.0: False} for w in (3.0, 6.0)}
        nz[("W1f.G15", 6.0)] = {15.0: False}
        von = {(c, w, 20.0): 27.566 for c in ("B1h.G15", "W1f.G15") for w in (3.0, 6.0)}
        out = self.ship(noise_ok=nz, von=von)
        self.assertIn("below 28 dB voice over noise (median at 20 dB", out)

    def test_shortest_passing_breathiness_window_and_failures(self):
        out = self.ship(clean=lambda c, w: not (c == "B1h.G15" and w == 3.0))
        self.assertIn("SHIP B1h.G15 6 s", out)
        self.assertIn("B1h.G15@3: clean 1-9 FAIL", out)
        out = self.ship(alone={("W1f.G15", 6.0): (0.06, 0.06)})
        self.assertIn("NOT SHIPPED", out.split("weight")[1].split("breath")[0])
        self.assertIn("SHIP B1h.G15 3 s", out)
        out = self.ship(
            noise_ok={("B1h.G15", 6.0): {20.0: False}, ("B1h.G15", 3.0): {20.0: False}}
        )
        self.assertEqual(out.count("NOT SHIPPED"), 1)


class Mode(unittest.TestCase):
    def test_confirm_needs_the_gate_chosen_on_explore(self):
        self.assertEqual(GS.parse_mode("explore"), ("explore", None))
        self.assertEqual(GS.parse_mode("confirm:G15"), ("confirm", "G15"))
        for bad in (
            "confirm",
            "confirm:",
            "confirm:G99",
            "confirm:g15",
            "explor",
            "",
            "confirm:G15:G10",
        ):
            with self.assertRaises(SystemExit, msg=bad):
                GS.parse_mode(bad)

    def test_confirm_never_runs_the_gate_choice(self):
        src = read("gate_score.py")
        main = src[src.index("def main()") :]
        self.assertEqual(main.count("choose("), 1)  # only on the explore branch
        self.assertIn('if kind == "explore"', main)


class Once(unittest.TestCase):
    ART = [{"name": "live-vq-gate-score-confirm", "workflow_run": {"id": 50915250007}}]
    REC = "x\nConfirm runs (scored once): 50915250007\n"

    def test_explore_is_never_refused(self):
        self.assertEqual(GG.refusals("explore", 3, 1, self.REC, self.ART), [])

    def test_first_confirm_is_allowed(self):
        self.assertEqual(GG.refusals("confirm", 1, 7, "no record", []), [])
        self.assertEqual(
            GG.refusals(
                "confirm",
                1,
                7,
                "no record",
                [{"name": "live-vq-gate-score-explore", "workflow_run": {"id": 5}}],
            ),
            [],
        )

    def test_each_guard_refuses_alone(self):
        self.assertEqual(len(GG.refusals("confirm", 2, 7, "none", [])), 1)
        self.assertEqual(len(GG.refusals("confirm", 1, 7, "none", self.ART)), 1)
        self.assertEqual(len(GG.refusals("confirm", 1, 7, self.REC, [])), 1)
        self.assertEqual(len(GG.refusals("confirm", 2, 7, self.REC, self.ART)), 3)

    def test_the_own_artifact_is_not_a_prior_run(self):
        self.assertEqual(GG.refusals("confirm", 1, 50915250007, "none", self.ART), [])

    def test_record_must_start_a_line(self):
        self.assertEqual(
            GG.refusals("confirm", 1, 7, "see Confirm runs (scored once): later", []),
            [],
        )

    def test_results_doc_records_the_scored_run(self):
        doc = read("../../docs/research/live-vq-gate-results.md")
        self.assertTrue(GG.RECORD.search(doc))
        self.assertIn(
            "50915250007", doc[GG.RECORD.search(doc).start() :].split("\n")[0]
        )
        self.assertTrue(GG.refusals("confirm", 1, 8, doc, []))


if __name__ == "__main__":
    unittest.main()
