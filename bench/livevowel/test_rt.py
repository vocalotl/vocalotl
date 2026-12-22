"""Tests of the live resonance retraining study's scripts: python3 bench/livevowel/test_rt.py"""

import json, math, os, sys, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rt_clean_pick as RC  # noqa: E402
import rt_guard as RG  # noqa: E402
import rt_pick as RP  # noqa: E402
import rt_prep as PP  # noqa: E402
import rt_score as RS  # noqa: E402


class Pick(unittest.TestCase):
    def test_splits_are_disjoint_and_sized(self):
        sid = lambda i: f"{i:016x}"
        n = 3000
        splits = {
            "speakers": [
                {
                    "corpus": "commonvoice",
                    "fold": i % 6,
                    "label": "FM"[(i // 6) % 2],
                    "speaker": sid(i),
                    "subset": "s",
                }
                for i in range(n)
            ]
        }
        # three sizes of the largest session: too short, long enough to train on, long enough for the takes
        table = {
            sid(i): {"cv-s": {0: (5, 12, 45)[(i // 12) % 3], 1: 2}} for i in range(n)
        }
        earlier, dev, locked = (
            {sid(i) for i in range(24, 60)},
            {sid(i) for i in range(60, 120)},
            {sid(i) for i in range(120, 200)},
        )
        rows, counts = RP.pick(splits, table, dev, locked, earlier)
        got = {}
        for r in rows:
            got.setdefault(r[5], set()).add(r[0])
        for sx in "FM":
            self.assertEqual(
                (
                    counts[f"{sx}/picked_explore"],
                    counts[f"{sx}/picked_confirm"],
                    counts[f"{sx}/picked_check"],
                ),
                (10, 30, 20),
            )
        self.assertGreater(len(got["train"]), 100)
        self.assertEqual(
            sum(len(v) for v in got.values()), len(set().union(*got.values()))
        )
        used = set().union(*got.values())
        self.assertFalse(used & (earlier | locked))
        self.assertFalse((got["explore"] | got["confirm"]) & dev)
        fold = {s["speaker"]: s["fold"] for s in splits["speakers"]}
        self.assertTrue(all(fold[s] <= 3 for s in used))
        self.assertTrue(
            all(table[s]["cv-s"][0] == 45 for s in got["explore"] | got["confirm"])
        )
        self.assertTrue(
            all(table[s]["cv-s"][0] == 12 for s in got["train"] | got["check"])
        )

    def test_clean_speakers_are_the_committed_list_and_in_no_live_study(self):
        d = json.load(open(os.path.join(HERE, RC.OUT)))
        got = [s for sp in ("explore", "confirm") for sx in "FM" for s in d[sp][sx]]
        self.assertEqual((len(got), len(set(got))), (80, 80))
        for f in (
            "speakers.json",
            "../live/speakers.json",
            "../livepitch/speakers4.json",
            "../livevq/speakers.json",
        ):
            self.assertFalse(
                set(got) & set(json.load(open(os.path.join(HERE, f))).get("sex", {})), f
            )
        self.assertFalse(set(got) & RC.lists.locked_ids())


class Takes(unittest.TestCase):
    def test_take_b_is_long_enough_or_the_speaker_is_left_out(self):
        self.assertEqual(PP.takes([5.0] * 60, 6, 12), 6 + 26)
        self.assertEqual(PP.takes([5.0] * 30, 6, 12), 30)  # all of it: 120 s
        self.assertEqual(PP.takes([5.0] * 29, 6, 12), 0)
        self.assertEqual(
            PP.takes([20.0] * 20, 6, 12), 0
        )  # fewer units than the copies need


def unit(i, sex, R, live, variant="", w=None, off=0.0):
    runs = [
        {
            "kind": k,
            "window_s": wi,
            "chunks": 0,
            "value": [None if v is None else v + off for v in live],
            "eligible": [1] * len(live),
            "cost_ms": [1.0] * len(live),
        }
        for k in RS.KINDS
        for wi in RS.WINDOWS
    ]
    u = {
        "unit": f"s{i}~{variant}",
        "id": f"s{i}",
        "variant": variant,
        "sex": sex,
        "crit_b": "fuse",
        "saved_a": R,
        "saved_b": R,
        "saved_w": R if w is None else w,
        "stream_w": {"runs": runs},
    }
    if not variant:
        u["stream_b"] = {"runs": runs}
    return u


def write(d, name, off, wobble):
    """Twenty speakers whose readings follow the saved take with an offset; the 10 s window wobbles by `wobble`."""
    p = os.path.join(d, name)
    with open(p, "w") as f:
        for i in range(20):
            sex = "FM"[i % 2]
            R = (0.1 if sex == "F" else -0.1) + 0.01 * i
            us = [
                unit(i, sex, R, [R + 0.005 * math.sin(k) for k in range(1000)], off=off)
            ]
            us += [
                unit(
                    i,
                    sex,
                    R,
                    [R + math.log(a)] * 1000,
                    f"warp{a:.2f}",
                    R + math.log(a),
                    off,
                )
                for a in (0.9, 0.95, 1.05, 1.10)
            ]
            us += [
                unit(i, sex, R, [R] * 1000, v, R, off) for v in ("f0x0.70", "f0x1.40")
            ]
            for r in us[0]["stream_b"]["runs"]:
                if r["window_s"] == 10.0:
                    r["value"] = [
                        v + wobble * math.sin(k / 40) for k, v in enumerate(r["value"])
                    ]
            f.write("".join(json.dumps(u) + "\n" for u in us))
    return p


class Score(unittest.TestCase):
    def test_constant_window_rule_and_confirm(self):
        quiet = lambda *a: None
        with tempfile.TemporaryDirectory() as d:
            paths = {
                "phone": [write(d, "p", 0.04, 0.1)],
                "clean": [write(d, "c", 0.04, 0.0)],
                "free": [write(d, "f", 0.04, 0.0)],
            }
            fz = RS.explore(paths, 3.0, out=quiet)
            self.assertAlmostEqual(fz["calibration_ln"]["APP@20"], 0.04, places=3)
            # 10 s passes on clean and free speech but not on phones, so the read-aloud window is 20 s
            self.assertEqual(
                fz["passes"],
                {
                    "phone": [20.0, 30.0],
                    "clean": [10.0, 20.0, 30.0],
                    "free": [10.0, 20.0, 30.0],
                },
            )
            self.assertEqual(fz["windows_s"], {"read": 20.0, "free": 10.0})
            log = []
            self.assertTrue(
                RS.confirm(fz, "phone", [write(d, "q", 0.04, 0.1)], out=log.append)
            )
            self.assertFalse(
                RS.confirm(fz, "phone", [write(d, "q", 0.08, 0.1)], out=log.append)
            )
            self.assertIn(
                "phone arm (confirm): FAIL (APP at 20 s, all nine criteria)", log[-1]
            )
            fz["windows_s"]["read"] = None
            self.assertRaises(
                AssertionError, RS.confirm, fz, "phone", paths["phone"], quiet
            )


class Guard(unittest.TestCase):
    def test_refusals(self):
        fz = {
            "model_sha256": "m",
            "windows_s": {"read": 20.0, "free": None},
            "trees": {"a": "1"},
        }
        R = lambda split="confirm", arm="phone", attempt="1", doc="", art=(), sha="m", frozen=fz, obj=None: len(
            RG.refusals(
                split,
                arm,
                attempt,
                "5",
                doc,
                list(art),
                sha,
                frozen,
                {"a": "1"} if obj is None else obj,
            )
        )
        self.assertEqual(R(), 0)
        self.assertEqual(R(split="explore", frozen=None), 0)
        self.assertEqual(R(split="explore"), 1)
        self.assertEqual(R(frozen=None), 1)
        self.assertEqual(R(arm="free"), 1)
        self.assertEqual(R(attempt="2"), 1)
        self.assertEqual(R(sha="n"), 1)
        self.assertEqual(R(obj={"a": "2"}), 1)
        art = [{"name": "live-reso2-score-confirm-phone", "workflow_run": {"id": 4}}]
        self.assertEqual((R(art=art), R(arm="clean", art=art)), (1, 0))
        doc = "x\nphone arm confirm run (scored once): 123\n"
        self.assertEqual((R(doc=doc), R(arm="clean", doc=doc)), (1, 0))
        self.assertEqual(R(frozen={**fz, "windows_s": {"read": None}}), 1)


if __name__ == "__main__":
    unittest.main()
