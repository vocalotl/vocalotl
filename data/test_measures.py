#!/usr/bin/env python3
"""data/measures.json against what it describes: the frozen feature code, the studies its noise limits come from, and the
other places a least-evidence rule is written. No test-fold value is read (bench/m3/data.py load_rows drops those rows)."""
import json
import math
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
sys.path[:0] = [HERE, os.path.join(REPO, "bench")]

import measures  # noqa: E402
from m3 import data, features  # noqa: E402


def read(*path):
    with open(os.path.join(REPO, *path), encoding="utf-8") as f:
        return f.read()


CONFIG = json.loads(read("bench", "m3", "config.json"))


def same(a, b):
    return (math.isnan(a) and math.isnan(b)) or a == b


class AgainstTheFrozenFeatures(unittest.TestCase):
    def compare(self, rows, blanks):
        frame = features.build_features(rows, CONFIG)
        wrong, missing = [], {name: 0 for name in measures.CUES}
        for row, want in zip(rows, frame.to_dict("records")):
            key = "%s/%s" % (row["corpus"], row["speaker"])
            got = measures.values(row["cues"], blanks.get(key, frozenset()))
            for name in measures.CUES:
                missing[name] += math.isnan(got[name])
                if not same(got[name], float(want[name])):
                    wrong.append((name, got[name], want[name]))
        self.assertEqual(wrong[:5], [])
        return missing

    def test_every_map_voice(self):
        rows = data.load_rows("v3", corpora=("librispeech", "vctk"))
        self.assertGreaterEqual(len(rows), 1976)
        missing = self.compare(rows, measures.cue_blanks())
        self.assertGreater(missing["ln_speak"], 0, "no blanked voice among the rows")

    def test_each_reason_to_leave_a_value_out(self):
        full = {measures.MEASURES[n]["table"]: 1.5 for n in measures.CUES}
        full.update(f0g_uncensored_frames=200, f0g_median_hz=150.0, scale_ci95=[1.4, 1.6])
        cases = [full, {**full, "f0g_uncensored_frames": 199}, {**full, "scale": 0}, {**full, "s_peak_hz_median": None},
                 {**full, "vowel_dispersion": None, "f2_norm_median": float("nan")}]
        blanked = [frozenset()] * len(cases) + [frozenset(["s_cog_hz_median"])]
        cases.append(full)
        rows = [dict(corpus="x", speaker=str(i), _fold="0", _blanks=b, meta={"sex": "F"}, cues=c)
                for i, (c, b) in enumerate(zip(cases, blanked))]
        self.compare(rows, {"x/%d" % i: b for i, b in enumerate(blanked)})


class SourcesOfTheLimits(unittest.TestCase):
    def test_each_noise_limit_is_in_the_line_it_quotes(self):
        for name, m in measures.MEASURES.items():
            noise = m["noise"]
            with self.subTest(name):
                self.assertIn(noise["quote"], read(noise["document"]).splitlines())
                value = noise["value"]
                text = "%.1f" % value if noise["unit"] == "dB" else str(value)
                self.assertRegex(noise["quote"], r"(?<![\d.])%s(?![\d]|\.\d)" % re.escape(text))

    def test_the_least_evidence_is_what_the_measuring_code_and_the_studies_use(self):
        voiced = measures.MEASURES["f0_med"]["least"]["voiced_s"]
        self.assertEqual(voiced, CONFIG["min_uncensored_voiced_s"])
        self.assertEqual(voiced, json.loads(read("bench", "m3", "m3_model.json"))["f0_min_voiced_s"])
        self.assertEqual(measures.DEFINITIONS["f0_frame_s"], CONFIG["f0_frame_hop_s"])
        self.assertIn("MIN_VOICE_S: f64 = %.1f;" % voiced, read("crates", "dsp", "src", "checks.rs"))
        vdisp = measures.MEASURES["vdisp"]
        self.assertIn("if n < %d {" % vdisp["least"]["vowel_categories"], read("crates", "dsp", "src", "cues.rs"))
        limits = json.loads(read("bench", "cue_repeatability_limits.json"))
        self.assertEqual(vdisp["noise"]["tested_with"]["vowel_categories"], limits["min_vowel_categories"])
        self.assertEqual(measures.MEASURES["ln_speak"]["noise"]["tested_with"]["s_tokens"], limits["min_s_tokens"])


if __name__ == "__main__":
    unittest.main()
