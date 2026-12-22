"""Tests of part B's speaker pick, guard and scorer rules.  python3 -I bench/livebreath/test_floor.py"""

import contextlib, io, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import floor_pick as F  # noqa: E402
import floor_guard as FG  # noqa: E402
import floor_score as FS  # noqa: E402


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
        earlier = {
            f"{i:016x}" for i in (2, 3, 101)
        }  # the phone check's and the gate study's speakers
        rows, counts = F.pick(
            {"speakers": sp}, table, dev, set(), earlier, n_explore=2, n_confirm=3
        )
        got = {r[0] for r in rows}
        self.assertFalse(got & (dev | earlier))
        self.assertEqual(counts["F/picked_explore"], 2)
        self.assertEqual(counts["M/picked_confirm"], 3)


class Once(unittest.TestCase):
    ART = [{"name": "live-breath-floor-score-confirm", "workflow_run": {"id": 9}}]

    def test_guards(self):
        self.assertEqual(
            FG.refusals(
                "explore", 3, 1, "Part B confirm runs (scored once): 9", self.ART
            ),
            [],
        )
        self.assertEqual(FG.refusals("confirm", 1, 7, "none", []), [])
        self.assertEqual(len(FG.refusals("confirm", 2, 7, "none", [])), 1)
        self.assertEqual(len(FG.refusals("confirm", 1, 7, "none", self.ART)), 1)
        self.assertEqual(
            len(
                FG.refusals(
                    "confirm", 1, 7, "x\nPart B confirm runs (scored once): 9\n", []
                )
            ),
            1,
        )
        self.assertEqual(FG.refusals("confirm", 1, 9, "none", self.ART), [])
        # part A's record line does not block part B
        self.assertEqual(
            FG.refusals("confirm", 1, 7, "Part A confirm runs (scored once): 5\n", []),
            [],
        )


def fake(fail=(), alone=None):
    """A result table: every criterion passes except (cand, key) in fail; alone[cand] = pooled share."""
    res = {}
    for c in [FS.UNGATED, FS.SHIPPED] + FS.CANDS:
        res[(c, "clean")] = (
            {},
            {"1 bias": (c, "1 bias") not in fail, "4 loa": (c, "4 loa") not in fail},
        )
        for snr in FS.SNRS:
            res[(c, snr)] = (
                {"von_median": 27.2},
                {"N2": (c, f"N2 @{snr:g}") not in fail},
            )
        a = (alone or {}).get(c, 0.001)
        res[(c, "alone")] = (
            {"all": a, "worst": a},
            {"A1 all": a <= 0.05, "A2 worst env": a <= 0.10},
        )
    return res


HV = {
    "G15": (0.45, 0.10, 0.9, 0, 10),
    "G15u": (0.50, 0.12, 0.88, 0, 10),
    "G15u5": (0.99, 0.98, 0.0, 0.02, 10),
}


class Decide(unittest.TestCase):
    def test_non_inferior_to_the_shipped_rule_per_criterion(self):
        # a criterion the shipped rule fails too does not count against the candidate
        a, lost, b, c = FS.decide(
            fake(fail={("B1h.G15", "4 loa"), ("B1h.G15u5", "4 loa")}), HV, "B1h.G15u5"
        )
        self.assertTrue(a and b and c)
        a, lost, _, _ = FS.decide(fake(fail={("B1h.G15u5", "N2 @20")}), HV, "B1h.G15u5")
        self.assertFalse(a)
        self.assertEqual(lost, ["N2 @20"])

    def test_noise_alone_and_held_vowel(self):
        _, _, b, _ = FS.decide(
            fake(alone={"B1h.G15": 0.001, "B1h.G15u5": 0.0061}), HV, "B1h.G15u5"
        )
        self.assertFalse(b)
        _, _, _, c = FS.decide(fake(), HV, "B1h.G15u")
        self.assertFalse(c)  # +2 points of updates with a reading, not +20

    def test_choice_prefers_the_specified_rule_within_2_points(self):
        self.assertEqual(FS.choose(fake(), HV), "B1h.G15u5")
        hv = dict(HV, G15u=(0.99, 0.97, 0, 0, 10))
        self.assertEqual(FS.choose(fake(), hv), "B1h.G15u")
        self.assertIsNone(FS.choose(fake(), dict(HV, G15u5=HV["G15u"])))

    def test_confirm_needs_the_candidate_picked_on_explore(self):
        for bad in ("confirm", "confirm:G15", "confirm:G15u9", "explor"):
            sys.argv = ["x", bad, "-"]
            with (
                self.assertRaises(SystemExit, msg=bad),
                contextlib.redirect_stdout(io.StringIO()),
            ):
                FS.main()


if __name__ == "__main__":
    unittest.main()
