"""Tests of the gate study's speaker pick and scorer.  python3 -I bench/livevq/test_gate.py"""

import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gate_pick as G  # noqa: E402


def spk(i, label="F"):
    return {"corpus": "commonvoice", "speaker": f"{i:016x}", "label": label, "fold": 0, "subset": "a-1"}


class Pick(unittest.TestCase):
    def test_fresh_pool_only_and_never_the_phone_check(self):
        sp = [spk(i) for i in range(10)] + [spk(100 + i, "M") for i in range(10)]
        table = {s["speaker"]: {"ds-a-1": {0: 25}} for s in sp}
        dev = {f"{i:016x}" for i in (0, 1, 100)}
        phone = {f"{i:016x}" for i in (2, 3, 101)}
        rows, counts = G.pick({"speakers": sp}, table, dev, set(), phone, n_explore=2, n_confirm=3)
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
        rows, _ = G.pick({"speakers": sp}, table, set(), set(), set(), n_explore=2, n_confirm=3)
        self.assertEqual(sorted(r[5] for r in rows), ["confirm", "explore", "explore"])


if __name__ == "__main__":
    unittest.main()
