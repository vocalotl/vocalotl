"""Tests of the live resonance retraining study's scripts: python3 bench/livevowel/test_rt.py"""
import os, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rt_pick as RP  # noqa: E402


class Pick(unittest.TestCase):
    def test_splits_are_disjoint_and_sized(self):
        sid = lambda i: f"{i:016x}"
        n = 3000
        splits = {"speakers": [{"corpus": "commonvoice", "fold": i % 6, "label": "FM"[(i // 6) % 2], "speaker": sid(i), "subset": "s"} for i in range(n)]}
        # three sizes of the largest session: too short, long enough to train on, long enough for the takes
        table = {sid(i): {"cv-s": {0: (5, 12, 45)[(i // 12) % 3], 1: 2}} for i in range(n)}
        earlier, dev, locked = {sid(i) for i in range(24, 60)}, {sid(i) for i in range(60, 120)}, {sid(i) for i in range(120, 200)}
        rows, counts = RP.pick(splits, table, dev, locked, earlier)
        got = {}
        for r in rows:
            got.setdefault(r[5], set()).add(r[0])
        for sx in "FM":
            self.assertEqual((counts[f"{sx}/picked_explore"], counts[f"{sx}/picked_confirm"], counts[f"{sx}/picked_check"]), (10, 30, 20))
        self.assertGreater(len(got["train"]), 100)
        self.assertEqual(sum(len(v) for v in got.values()), len(set().union(*got.values())))
        used = set().union(*got.values())
        self.assertFalse(used & (earlier | locked))
        self.assertFalse((got["explore"] | got["confirm"]) & dev)
        fold = {s["speaker"]: s["fold"] for s in splits["speakers"]}
        self.assertTrue(all(fold[s] <= 3 for s in used))
        self.assertTrue(all(table[s]["cv-s"][0] == 45 for s in got["explore"] | got["confirm"]))
        self.assertTrue(all(table[s]["cv-s"][0] == 12 for s in got["train"] | got["check"]))


if __name__ == "__main__":
    unittest.main()
