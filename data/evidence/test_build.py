#!/usr/bin/env python3
"""data/evidence/build.py: the committed file is current, and no sum over what it publishes leaves a group of 1 to 9.
python3 -I data/evidence/test_build.py"""
import json
import os
import sys
import unittest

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
