"""Tests of the live resonance phone and free-speech check scripts: python3 -I bench/livevowel/test_pf.py"""

import gzip, json, math, os, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pf_score as SC  # noqa: E402
import pf_guard as G  # noqa: E402
import pf_pick as P  # noqa: E402

FROZEN = json.load(open(os.path.join(HERE, "frozen.json")))


class Guard(unittest.TestCase):
    def test_refusals(self):
        sha = FROZEN["model_sha256"]
        self.assertEqual(G.refusals("phone", "explore", "2", "1", "", [], sha, sha), [])
        self.assertEqual(
            len(G.refusals("phone", "explore", "1", "1", "", [], "0" * 64, sha)), 1
        )
        self.assertEqual(G.refusals("phone", "confirm", "1", "5", "", [], sha, sha), [])
        self.assertEqual(
            len(G.refusals("phone", "confirm", "2", "5", "", [], sha, sha)), 1
        )
        art = [
            {"name": "live-reso-gate-score-confirm-phone", "workflow_run": {"id": 4}}
        ]
        self.assertEqual(
            len(G.refusals("phone", "confirm", "1", "5", "", art, sha, sha)), 1
        )
        self.assertEqual(G.refusals("free", "confirm", "1", "5", "", art, sha, sha), [])
        doc = "x\nphone arm confirm run (scored once): 123\n"
        self.assertEqual(
            len(G.refusals("phone", "confirm", "1", "5", doc, [], sha, sha)), 1
        )
        self.assertEqual(G.refusals("free", "confirm", "1", "5", doc, [], sha, sha), [])


class Pick(unittest.TestCase):
    def test_split_sizes_and_exclusion(self):
        splits = {
            "speakers": [
                {
                    "corpus": "commonvoice",
                    "fold": f % 4,
                    "label": "FM"[f % 2],
                    "speaker": f"{f:016x}",
                    "subset": "s",
                }
                for f in range(200)
            ]
        }
        table = {f"{f:016x}": {"cv-s": {0: 25}} for f in range(200)}
        rows, counts = P.pick(splits, table, set(), set(), {f"{0:016x}"})
        self.assertEqual(len(rows), 80)
        self.assertNotIn(f"{0:016x}", {r[0] for r in rows})
        for sx in "FM":
            self.assertEqual(counts[f"{sx}/picked_explore"], 10)
            self.assertEqual(counts[f"{sx}/picked_confirm"], 30)


def unit(i, sex, R, live, variant="", w=None):
    runs = lambda vals: [
        {
            "kind": k,
            "window_s": 10.0,
            "chunks": 0,
            "value": vals,
            "eligible": [1] * len(vals),
            "cost_ms": [1.0] * len(vals),
        }
        for k in ("APP", "LV_0.5", "OR")
    ]
    u = {
        "unit": f"s{i}" + (f"~{variant}" if variant else ""),
        "id": f"s{i}",
        "variant": variant,
        "sex": sex,
        "crit_b": "fuse",
        "saved_a": R,
        "saved_b": R,
        "saved_w": R if w is None else w,
        "stream_w": {"runs": runs(live)},
    }
    if not variant:
        u["stream_b"] = {"runs": runs(live)}
    return u


class FreePrep(unittest.TestCase):
    def test_pseudo_utterances(self):
        import numpy as np
        import pf_prep as PR

        seg = lambda n, s, t="A B": (n, t, np.ones(int(s * PR.FS)))
        us = PR.pseudo_utts(
            [
                seg(1, 5),
                seg(2, 0.5),
                seg(3, 2, "IGNORE_TIME_SEGMENT_IN_SCORING"),
                seg(4, 4),
                seg(5, 9),
                seg(6, 3),
            ]
        )
        # 5 s + 0.2 s + 4 s; the short and ignored segments are left out; 9 s alone; the last 3 s is not long enough
        self.assertEqual([round(len(x) / PR.FS, 1) for _, x in us], [9.2, 9.0])
        self.assertEqual(us[0][0], "A B A B")


class Score(unittest.TestCase):
    def test_perfect_agreement_passes_and_bias_fails(self):
        units = []
        for i in range(20):
            sex = "FM"[i % 2]
            R = (0.1 if sex == "F" else -0.1) + 0.01 * i
            units.append(unit(i, sex, R, [R + 0.005 * math.sin(k) for k in range(300)]))
            for v, a in (
                ("warp0.90", 0.9),
                ("warp0.95", 0.95),
                ("warp1.05", 1.05),
                ("warp1.10", 1.10),
            ):
                units.append(
                    unit(i, sex, R, [R + math.log(a)] * 300, v, R + math.log(a))
                )
            for v in ("f0x0.70", "f0x1.40"):
                units.append(unit(i, sex, R, [R] * 300, v, R))
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "x.jsonl.gz")
            with gzip.open(p, "wt") as f:
                f.write("".join(json.dumps(u) + "\n" for u in units))
            ok, res = SC.run("phone", "explore", FROZEN, [p], out=lambda *a: None)
            self.assertTrue(ok, {k: v for k, v in res["APP"][1].items() if not v})
            for u in units:
                for st in ("stream_b", "stream_w"):
                    if st in u:
                        u[st]["runs"][0]["value"] = [
                            v + 0.03 for v in u[st]["runs"][0]["value"]
                        ]
            with gzip.open(p, "wt") as f:
                f.write("".join(json.dumps(u) + "\n" for u in units))
            ok, res = SC.run("phone", "explore", FROZEN, [p], out=lambda *a: None)
            self.assertFalse(ok)
            self.assertFalse(res["APP"][1]["bias"])


if __name__ == "__main__":
    unittest.main()
