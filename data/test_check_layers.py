#!/usr/bin/env python3
"""Each rule of data/check_layers.py on a planted example of its bug: python3 -I data/test_check_layers.py"""

import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import check_layers  # noqa: E402

SINGLES, SETS = check_layers.limits(
    json.loads(check_layers.read("data/measures.json")),
    json.loads(check_layers.read("data/app/constants.json")),
    check_layers.read("crates/dsp/src/checks.rs"),
)
ENTRIES = {"app", "cues", "measures.json", "reference"}


def paths(path, text):
    return [t for _, _, t in check_layers.raw_paths({path: text}, ENTRIES)]


def copies(text, path="app/src/components/Live.svelte"):
    return {
        (line, v)
        for _, line, v, _ in check_layers.typed_copies({path: text}, SINGLES, SETS)
    }


def presets():
    return ", ".join(str(v) for v in SETS["pitch preset"])


class RawData(unittest.TestCase):
    def test_a_raw_table_named_by_the_app(self):
        for text in (
            "copy('data/cues/vctk.speakers.v3.jsonl', 'x');",
            "import t from '../../../data/reference/heard.json';",
            "read(`data/cues/${corpus}.jsonl`)",
            "read('bench/m3/frozen_params.json')",
        ):
            with self.subTest(text):
                self.assertEqual(len(paths("app/scripts/prepare-data.mjs", text)), 1)

    def test_layer_4_and_the_served_folder_are_not_raw(self):
        text = """copy('data/app/voices.json'); read('../../../data/measures.json')
        fetch('data/voices.json'); read('bench/m3/m3_model.json'); // from 'data/cues/x'"""
        self.assertEqual(paths("app/src/lib/x.ts", text), [])


class RawFields(unittest.TestCase):
    def test_a_hand_made_pick(self):
        names = check_layers.raw_names()
        self.assertIn("f0_median_st_re100", names)
        for path, text in (
            ("app/scripts/prepare-data.mjs", "const f0 = r.cues.f0_median_st_re100;"),
            ("bench/new_study.py", 'f0 = row["cues"]["f0g_median_hz"]'),
        ):
            with self.subTest(path):
                self.assertEqual(
                    len(list(check_layers.field_picks({path: text}, names))), 1
                )

    def test_comments_and_the_crates_may_name_them(self):
        names = check_layers.raw_names()
        files = {
            "app/src/lib/x.ts": "// f2_norm_median\n/* f0_sd_st */",
            "bench/x.py": "# s_peak_hz_median",
            "crates/dsp/x.py": "f0_sd_st = 1",
        }
        self.assertEqual(list(check_layers.field_picks(files, names)), [])


class TypedCopies(unittest.TestCase):
    def test_a_typed_preset_list_and_preset_text(self):
        self.assertTrue(copies("const TICKS = [%s];" % presets()))
        low, high = SETS["pitch preset"][:2]
        self.assertTrue(copies("<p>Masculine, %d–%d Hz</p>" % (low, high)))
        self.assertTrue(copies("const p = {\n  lo: %d,\n  hi: %d,\n};" % (low, high)))
        low, high = SETS["resonance preset in percent"][:2]
        self.assertTrue(copies("<p>%d to %d %%</p>" % (low, high)))

    def test_a_noise_limit_and_a_check_limit(self):
        self.assertIn((1, "3.8"), copies("<p>more than 3.8 st</p>"))
        self.assertIn((1, "-60"), copies("const quiet = -60;"))
        self.assertIn((1, "-60"), copies("<p>below \u221260 dBFS</p>"))

    def test_what_is_not_a_copy(self):
        low = SETS["pitch preset"][0]
        for text in (
            "<p>95%% range</p>\n<p>145</p>\n\n\n\n<p>%d</p>" % low,
            "<style>\n a { margin: 3.8px; }\n</style>",
            "// 3.8 st\n<!-- %s -->" % presets(),
            "transform='rotate(-90)'; const share = 0.5; const n = 20;",
        ):
            with self.subTest(text):
                self.assertEqual(copies(text), set())
        self.assertEqual(copies("x = 3.8", "app/src/lib/x.test.ts"), set())


class Exceptions(unittest.TestCase):
    def test_an_exception_with_nothing_left_to_except_is_reported(self):
        wrong = check_layers.check({})
        self.assertEqual(
            len(wrong),
            sum(
                map(len, (check_layers.PATHS, check_layers.PICKS, check_layers.COPIES))
            ),
        )


if __name__ == "__main__":
    unittest.main()
