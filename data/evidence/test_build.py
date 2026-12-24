#!/usr/bin/env python3
"""data/evidence/build.py: the committed file is current, and no sum over what it publishes leaves a group of 1 to 9.
python3 -I data/evidence/test_build.py"""
import json
import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import build  # noqa: E402


def walk(x):
    if isinstance(x, dict):
        for k, v in x.items():
            yield k, v
            yield from walk(v)
    elif isinstance(x, list):
        for v in x:
            yield from walk(v)


class Refused(unittest.TestCase):
    def leaks(self, plant):
        c = build.Counts()
        with self.assertRaises(build.Leak):
            plant(c)
            c.check()

    def passes(self, plant):
        c = build.Counts()
        plant(c)
        c.check()

    def test_a_count_under_10(self):
        self.leaks(lambda c: c.show("vctk", 4))
        self.leaks(lambda c: c.show("vctk", 9, tens=True))

    def test_a_whole_and_one_part(self):
        def plant(c):
            c.show("all", 1254)
            c.show("most", 1249)
            c.split("all", "most", "others")

        self.leaks(plant)

    def test_a_whole_and_several_parts(self):
        def plant(c):
            for group, n in (("all", 1254), ("a", 947), ("b", 303)):
                c.show(group, n)
            c.split("all", "a", "b", "vctk")

        self.leaks(plant)

    def test_rounded_down_the_rest_is_hidden(self):
        def plant(c):
            c.show("all", 1254)
            c.show("a", 947, tens=True)
            c.show("b", 303, tens=True)
            c.split("all", "a", "b", "vctk")

        self.passes(plant)

    def test_the_same_total_written_twice_counts_as_the_exact_one(self):
        def plant(c):
            c.show("all", 209, tens=True)
            c.show("all", 209)
            c.show("most", 201)
            c.split("all", "most")

        self.leaks(plant)

    def test_a_share_that_gives_the_people_away(self):
        def plant(c):
            c.show("band", 100)
            c.share("band", "0.965", "0.975")  # 97 %: 3 others

        self.leaks(plant)

    def test_a_share_that_only_says_fewer_than_10(self):
        def plant(c):
            c.show("band", 103, tens=True)
            c.share("band", "0.9000001", "1")

        self.passes(plant)

    def test_a_bare_number_is_not_written(self):
        with self.assertRaises(build.Leak):
            build.plain({"n": 4})


class Sources(unittest.TestCase):
    def test_a_design_document_is_refused(self):
        for path in (
            "docs/design/progress-drive-vq-review-1.md",
            "docs/design/design-system.md",
            "docs/research/../design/live.md",
        ):
            with self.assertRaises(build.Leak, msg=path):
                build.read(path)


def built(path, change):
    """The tree built with one source file changed by `change`."""
    real = build.read

    def read(p, *a):
        text = real(p, *a)
        if p != path:
            return text
        changed = change(text)
        assert changed != text, f"nothing changed in {p}"
        return changed

    with mock.patch.object(build, "read", read):
        return json.loads(build.build())


class Parsed(unittest.TestCase):
    def test_swapped_columns_are_refused(self):
        for path, was, swapped in (
            (build.LIVE_PITCH, "| Shipped | **P10 (frozen)** |", "| **P10 (frozen)** | Shipped |"),
            (build.LIVE_BREATH, "| | V60 | N2 | R |", "| | V60 | R | N2 |"),
            (build.RESO, "| slope | RMSE |", "| RMSE | slope |"),
            (build.VQ, r"| weight (H1\*-H2\*) | breathiness (CPPS) |", r"| breathiness (CPPS) | weight (H1\*-H2\*) |"),
            (build.OOF, "| other side | range reaches a middle band |", "| range reaches a middle band | other side |"),
            (build.SDC, "| SDC = 1.96 sd(d) [95% speaker-bootstrap CI] | mean d [CI] |", "| mean d [CI] | SDC |"),
            (build.COMPARED, "| | F | M |", "| | M | F |"),
            (build.T1, "mean_p observed", "observed mean_p"),
            (build.T1, "rho  95% CI               distinct sums", "distinct sums  95% CI               rho"),
            (build.T2, "mean_p observed", "observed mean_p"),
            (build.T3, "Brier [95% CI]         ECE [95% CI]", "ECE [95% CI]         Brier [95% CI]"),
        ):
            with self.subTest(path=path, was=was):
                with self.assertRaises(SystemExit):
                    built(path, lambda t: t.replace(was, swapped))

    def test_a_date_further_up_is_not_the_date_of_the_test(self):
        dates = json.loads(build.build())["dates"]
        for path in (build.OOF, build.SDC, build.RESO, build.VQ, build.PLAN, build.LIVE_PITCH, build.LIVE_BREATH, build.PRAAT):
            with self.subTest(path=path):
                if path == build.PRAAT:
                    change = lambda t: t.replace("{", '{\n  "note": {"date": "2026-12-02"},', 1)
                else:
                    change = lambda t: "Planned on 2026-12-02.\n" + t
                self.assertEqual(built(path, change)["dates"], dates)

    def test_a_number_that_is_none_is_refused(self):
        for x in (float("nan"), float("inf"), float("-inf")):
            with self.assertRaises(build.Leak):
                build.fixed(x, 1)
        for bad in ("NaN", "Infinity"):
            with self.subTest(bad), self.assertRaises(build.Leak):
                built(build.PRAAT, lambda t: t.replace('"date"', f'"extra": {bad},\n  "date"', 1))

    def test_a_share_comes_from_its_counts(self):
        tree = built(build.OOF, lambda t: t.replace("19.7% (389/1976)", "59.7% (389/1976)"))
        self.assertEqual(tree["heard"]["one_reading_near_middle_in_10"], "2")
        self.assertEqual(tree["heard"]["one_reading_voices"], 1976)

    def test_steady_noise_takes_the_worst_like_the_other(self):
        tree = built(build.LIVE_BREATH, lambda t: t.replace("7.8; 5.6; 0.3; 4.4 |", "7.8; 15.6; 0.3; 4.4 |"))
        self.assertEqual(tree["live"]["breath_steady_pct"], "84")

    def test_a_part_that_leaves_a_few_of_its_whole_is_refused(self):
        with self.assertRaises(build.Leak):
            built(build.T1, lambda t: t.replace("all annotated       299", "all annotated      1250"))

    def test_how_many_people_were_compared(self):
        self.assertEqual(json.loads(build.build())["weight"]["compared_people"], 330)


class Built(unittest.TestCase):
    def test_the_committed_file_is_current(self):
        build.main(["--check"])

    def test_false_alarms_are_the_results_bound(self):
        # the locked results say "under 5%", which is under 1 in 20
        changes = json.loads(build.build())["changes"]
        self.assertEqual(changes["false_alarm_under_one_in"], "20")
        self.assertNotIn("false_alarm_one_in", changes)

    def test_the_main_test_is_dated_by_the_commit_of_its_results(self):
        dates = json.loads(build.build())["dates"]
        self.assertEqual(dates["main_test_record"], {"commit": build.T1_FIRST[0], "committed_utc": "2026-12-16T18:12:30Z"})
        self.assertEqual(dates["main_test"], "16 December 2026")

    def test_what_is_not_published(self):
        text = build.build()
        tree = json.loads(text)
        self.assertNotIn("ptmv", text.lower())
        # EARS: the words "more than 9 in 10" and no figure of its own
        self.assertEqual(tree["heard"]["ears_match_over_in_10"], "9")
        self.assertEqual([k for k, _ in walk(tree) if "ears" in k], ["ears_match_over_in_10"])
        for key, value in walk(tree):
            if isinstance(value, int):
                self.assertGreaterEqual(value, 10, key)


if __name__ == "__main__":
    unittest.main()
