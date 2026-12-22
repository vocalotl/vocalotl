"""Tests of the phone check's speaker pick and session selection.  python3 -I bench/livevq/test_phone.py"""

import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phone_pick as P  # noqa: E402
import phone_prep as Q  # noqa: E402


def spk(i, label="F", fold=0, subset="a-1"):
    return {
        "corpus": "commonvoice",
        "speaker": f"{i:016x}",
        "label": label,
        "fold": fold,
        "subset": subset,
    }


class Pick(unittest.TestCase):
    def test_largest_qualifying_session_ties_to_the_earlier(self):
        self.assertEqual(P.best_session({0: 25, 1: 30, 2: 30}), 1)
        self.assertIsNone(P.best_session({0: 19, 1: 5}))

    def test_fresh_speakers_first_then_used_ones(self):
        sp = [spk(i) for i in range(6)] + [
            spk(10, fold=4),
            spk(11, label="O"),
            spk(12, fold="test"),
        ]
        table = {s["speaker"]: {"ds-a-1": {0: 25}} for s in sp}
        dev = {f"{i:016x}" for i in (0, 1, 2)}
        rows, counts = P.pick(
            {"speakers": sp}, table, dev, set(), {f"{5:016x}"}, per_sex=3
        )
        self.assertEqual(len(rows), 3)
        self.assertEqual(sorted(r[4] for r in rows), [1, 1, 2])
        self.assertNotIn(f"{5:016x}", {r[0] for r in rows})
        self.assertNotIn(f"{10:016x}", {r[0] for r in rows})
        self.assertEqual(counts["F/picked_pool1"], 2)

    def test_session_of_the_own_subset_only(self):
        sp = [spk(1, subset="a-1")]
        rows, _ = P.pick(
            {"speakers": sp},
            {sp[0]["speaker"]: {"ds-b-2": {0: 40}}},
            set(),
            set(),
            set(),
        )
        self.assertEqual(rows, [])


class Prep(unittest.TestCase):
    def test_listed_session_in_clip_number_order(self):
        rows = [
            ["commonvoice", "s1", "common_voice_en_300", "w", "t", "sex=F;session=1"],
            ["commonvoice", "s1", "common_voice_en_20", "w", "t", "sex=F;session=1"],
            ["commonvoice", "s1", "common_voice_en_5", "w", "t", "sex=F;session=0"],
            ["commonvoice", "s2", "common_voice_en_7", "w", "t", "sex=M;session=1"],
        ]
        got = Q.session_clips(rows, {"s1": {"session": 1, "sex": "F"}})
        self.assertEqual(
            [r[2] for r in got["s1"]], ["common_voice_en_20", "common_voice_en_300"]
        )
        self.assertNotIn("s2", got)


if __name__ == "__main__":
    unittest.main()
