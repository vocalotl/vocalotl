#!/usr/bin/env python3
"""The committed map files against their rules. Run: python3 -I data/reference/test_build.py"""

import json
import math
import os
import sys
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))

import build  # noqa: E402
import measures  # noqa: E402

VOICES = build.load(build.VOICES)
ROWS = build.map_voices(list(build.dev_rows()))
# the dev voices whose "s" peak sits on the edge of the band (data/measures.py cue_blanks)
BLANKED = sorted(
    k
    for k, names in measures.cue_blanks().items()
    if "s_peak_hz_median" in names and k in {r["_key"] for r in ROWS}
)


class Voices(unittest.TestCase):
    def test_every_blanked_s_voice_is_empty_and_no_other(self):
        self.assertEqual(len(BLANKED), 15)
        keys = [r["_key"] for r in ROWS]
        for key in BLANKED:
            with self.subTest(voice=key):
                i = keys.index(key)
                self.assertIsNone(VOICES["values"]["ln_speak"][i])
                self.assertIsNotNone(
                    ROWS[i]["cues"]["s_peak_hz_median"]
                )  # the table has one; the map file does not
        empty = [
            keys[i] for i, v in enumerate(VOICES["values"]["ln_speak"]) if v is None
        ]
        self.assertEqual(sorted(empty), BLANKED)

    def test_seven_measurements_one_row_a_voice(self):
        self.assertEqual(sorted(VOICES["values"]), sorted(measures.CUES))
        for name, column in VOICES["values"].items():
            self.assertEqual(len(column), VOICES["n"], name)
        self.assertEqual([r["_label"] for r in ROWS], VOICES["label"])

    def test_no_speaker_key_but_in_clip_names(self):
        self.assertEqual(
            sorted(VOICES),
            [
                "clip",
                "corpus",
                "dur",
                "heard",
                "label",
                "labels",
                "n",
                "schema",
                "source",
                "values",
            ],
        )


class DevVoicesOnly(unittest.TestCase):
    def test_the_dev_folds_and_no_speaker_key(self):
        split = build.load(build.SPLIT)["speakers"]
        dev = [s for s in split if s["fold"] not in ("test", "excluded")]
        self.assertGreater(sum(s["fold"] == "test" for s in split), 300)
        self.assertLessEqual(VOICES["n"], len(dev))
        self.assertGreater(VOICES["n"], len(dev) - 5)
        self.assertNotIn("speaker", VOICES)


class Pitch(unittest.TestCase):
    def test_the_gated_median_of_every_voice_never_the_ungated_one(self):
        cues = [r["cues"] for r in ROWS]
        # the two columns differ by over a semitone for some voices, so the comparison below tells them apart
        self.assertTrue(
            any(
                abs(12 * math.log2(c["f0g_median_hz"] / c["f0_median_hz"])) > 1
                for c in cues
            )
        )
        for c, shown in zip(cues, VOICES["values"]["f0_med"]):
            self.assertAlmostEqual(shown, c["f0g_median_hz"], delta=0.0051)


class Heard(unittest.TestCase):
    def test_stops_when_a_voice_or_a_value_changes(self):
        build.heard_of(ROWS)
        for other in (
            ROWS[1:],
            [
                {
                    **ROWS[0],
                    "cues": {
                        **ROWS[0]["cues"],
                        "scale": ROWS[0]["cues"]["scale"] + 0.001,
                    },
                },
                *ROWS[1:],
            ],
            [{**ROWS[0], "_blanks": frozenset({"s_peak_hz_median"})}, *ROWS[1:]],
        ):
            with self.assertRaises(build.Stale):
                build.heard_of(other)


def changed(path, change):
    """`build.load` with one file changed by `change`, for as long as the patch holds."""
    real = build.load

    def load(p):
        data = real(p)
        if p == path:
            change(data)
        return data

    return mock.patch.object(build, "load", load)


class GoodFactor(unittest.TestCase):
    def test_another_factor_makes_the_heard_results_stale(self):
        with mock.patch.object(build, "good_factor", lambda: 1.1):
            with self.assertRaises(build.Stale):
                build.heard_of(ROWS)


class HeardColumns(unittest.TestCase):
    def test_a_column_that_is_not_what_it_says_is_refused(self):
        def at(column, value):
            return lambda d: d[column].__setitem__(0, value)

        for what, change in (
            ("short", lambda d: d["q3"].pop()),
            ("long", lambda d: d["at"].append(0.0)),
            ("less is 0 or 1", at("less", 2)),
            ("not a number", at("at", float("nan"))),
            ("text", at("lo", "1")),
            ("far off the scale", at("hi", 99.0)),
            ("lo over q1", at("lo", 2.0)),
            ("q1 over q3", at("q1", 1.95)),
            ("q3 over hi", at("q3", 2.5)),
            ("a range with a hole", at("q1", None)),
            ("a place for a less certain voice", at("less", 1)),
        ):
            with self.subTest(what), changed(build.HEARD, change):
                with self.assertRaises(build.Stale):
                    build.heard_of(ROWS)

    def test_no_clips_is_refused(self):
        with changed(build.CLIPS, lambda d: d["clips"].clear()):
            with self.assertRaises(build.Stale):
                build.build()


class Corrections(unittest.TestCase):
    def test_remove_and_replace(self):
        key = ROWS[0]["_key"]
        rows = list(build.dev_rows())
        gone = build.map_voices(rows, {key: {"reason": "r", "remove": True}})
        self.assertEqual([r["_key"] for r in gone], [r["_key"] for r in ROWS[1:]])
        changed = build.map_voices(
            rows, {key: {"reason": "r", "values": {"f0_sd": None, "f0_p90": 1.5}}}
        )
        v = build.voice_values(changed[0])
        self.assertIsNone(build.shown("f0_sd", v["f0_sd"]))
        self.assertEqual(v["f0_p90"], 1.5)

    def test_strict(self):
        for bad in (
            {"a/1": {"remove": True}},
            {"a/1": {"reason": "r"}},
            {"a/1": {"reason": "r", "remove": False}},
            {"a/1": {"reason": "r", "values": {"f0": 1}}},
            {"a/1": {"reason": "r", "values": {"f0_sd": "1"}}},
        ):
            with self.assertRaises(ValueError, msg=bad):
                build.corrections({"about": "", "voices": bad})
        self.assertEqual(build.corrections(), {})


class Shapes(unittest.TestCase):
    def test_no_curve_or_median_of_under_ten_voices(self):
        labels = ["F"] * 9 + ["M"] * 30
        out = build.curves(
            labels,
            ("f0_med", [200.0 + i for i in range(9)] + [100.0 + i for i in range(30)]),
        )
        self.assertIsNone(out["F"])
        self.assertIsNone(out["median"]["F"])
        self.assertEqual(out["all"], out["M"])
        self.assertEqual(out["median"]["M"], 114.5)

    def test_two_groups_on_one_height_scale(self):
        for name, curve in build.load(build.SHAPES)["measurements"].items():
            self.assertEqual(len(curve["all"]), build.CURVE_POINTS, name)
            self.assertEqual(max(curve["F"] + curve["M"]), 1, name)
            self.assertEqual(max(curve["all"]), 1, name)


class Presets(unittest.TestCase):
    def test_middle_80_to_the_nearest_5_hz(self):
        constants = build.load(build.CONSTANTS)
        self.assertEqual(
            constants["range_factors"],
            {
                "heard": {
                    "good": 1.0,
                    "band_5_to_7_khz": 1.05,
                    "noise_15_to_20_db": 1.05,
                    "vowels_10_to_19": 1.3,
                },
                "measurements": {"vdisp": 1.1},
            },
        )
        self.assertEqual(
            constants["pitch_presets_hz"],
            {"masc": [95, 145], "andro": [145, 175], "fem": [175, 230]},
        )
        self.assertEqual(
            constants["resonance_presets_scale"],
            {"masc": [0.87, 0.98], "andro": [0.98, 1.03], "fem": [1.03, 1.15]},
        )


if __name__ == "__main__":
    unittest.main()
