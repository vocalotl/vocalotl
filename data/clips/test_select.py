"""Tests of the clip rule (data/clips/select.py) and of the committed selection. Run: python3 -I data/clips/test_select.py"""

import importlib.util, json, os, unittest

HERE = os.path.dirname(os.path.abspath(__file__))


def load(name):
    spec = importlib.util.spec_from_file_location("clips_" + name, os.path.join(HERE, name + ".py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


S, M = load("select"), load("match")
DOT = 5.0


def u(n, dur=4.0, snr=30.0, pitch=DOT, group="chapter", voiced_s=3.0, clean=True):
    return {"utt": f"{group}-{n:03d}", "group": group, "idx": n, "dur": dur, "snr": snr, "pitch": pitch, "voiced_s": voiced_s, "clean": clean}


def first(utts, dot=DOT):
    runs, _ = S.candidates(utts, dot)
    return [x["idx"] for x in runs[0][0]] if runs else None


class Run(unittest.TestCase):
    def test_consecutive_up_to_the_longest_length_gaps_included(self):
        self.assertEqual(first([u(i) for i in range(5)]), [0, 1, 2])  # 12.6 s; four would be 16.9 s
        self.assertEqual(first([u(0, 7.4), u(1, 7.4), u(5, 9)]), [5])  # 7.4 + 7.4 + 0.3 is over 15 s

    def test_not_over_a_missing_utterance_or_a_chapter(self):
        self.assertIsNone(first([u(0, 5), u(2, 5)]))
        self.assertIsNone(first([u(0, 5), u(1, 5, group="next")]))

    def test_at_least_the_shortest_length(self):
        self.assertIsNone(first([u(0, 7.9)]))
        self.assertEqual(first([u(0, 8.0)]), [0])

    def test_noisy_utterance_left_out_by_the_median(self):
        self.assertEqual(first([u(0, 5, 40), u(1, 5, 40), u(2, 4, 20)]), [0, 1])
        self.assertEqual(first([u(0), u(1), u(2), u(9, 9, 100)]), [0, 1, 2])  # one very high ratio does not push the others out

    def test_longest_then_higher_ratio(self):
        self.assertEqual(first([u(0, 9, 32), u(5, 12, 30)]), [5])
        self.assertEqual(first([u(0, 12.0, 30), u(5, 12.4, 31)]), [5])


class Pitch(unittest.TestCase):
    def test_within_the_limit_of_the_dot(self):
        self.assertEqual(first([u(0, 14, pitch=DOT + 1.1), u(5, 9, pitch=DOT - 0.9)]), [5])
        self.assertIsNone(first([u(0, 14, pitch=DOT + 1.1)]))

    def test_parts_weigh_by_voiced_time(self):
        self.assertEqual(first([u(0, 5, pitch=DOT + 4, voiced_s=1), u(1, 5, voiced_s=4)]), [0, 1])
        self.assertIsNone(first([u(0, 5, pitch=DOT + 4, voiced_s=4), u(1, 5, voiced_s=1)]))

    def test_lenient_only_when_there_is_nothing_else(self):
        hoarse, clipped = u(0, 14, voiced_s=0.5), u(5, 12, clean=False)
        self.assertEqual(S.candidates([hoarse, clipped, u(9, 9)], DOT)[1], False)
        self.assertEqual(first([hoarse, clipped, u(9, 9)]), [9])
        self.assertEqual((first([hoarse, clipped]), S.candidates([hoarse, clipped], DOT)[1]), ([0], True))


class Vctk(unittest.TestCase):
    def test_rainbow_first_and_from_its_start(self):
        rainbow = [u(i, 3, 25, group="rainbow") for i in range(6, 12)]
        self.assertEqual(first(rainbow + [u(i, 4.9, 45, group="other") for i in range(30, 33)]), [6, 7, 8, 9])

    def test_other_sentences_when_the_passage_has_no_run(self):
        self.assertEqual(first([u(6, 3, group="rainbow"), u(30, 5, group="other"), u(31, 5, group="other")]), [30, 31])


class SameVoice(unittest.TestCase):
    def test_next_best_run_whose_parts_all_match(self):
        runs, _ = S.candidates([u(0, 5), u(1, 5), u(5, 9)], DOT)
        match = {"chapter-000": 0.7, "chapter-001": 0.4, "chapter-005": 0.6}
        run, _, passed_over = S.choose(runs, match)
        self.assertEqual(([x["idx"] for x in run], passed_over), ([5], 1))
        self.assertIsNone(S.choose(runs, dict.fromkeys(match, 0.4))[0])

    def test_stops_at_a_part_that_was_not_measured(self):
        runs, _ = S.candidates([u(0, 9)], DOT)
        self.assertRaises(KeyError, S.choose, runs, {})


class Utterance(unittest.TestCase):
    def row(self, utt="1-2-0003", **q):
        return {"utt": utt, "status": "ok", "quality": {"snr_db": 30.0, "clip_frac": 0, "duration_s": 4.0, **q}, "cues": {}}

    def test_clean(self):
        self.assertEqual(S.clean(self.row()), (30.0, 4.0))
        self.assertIsNone(S.clean(self.row(clip_frac=0.0005)))
        self.assertIsNone(S.clean(self.row(snr_db=None)))
        self.assertIsNone(S.clean({**self.row(), "status": "failed"}))
        self.assertFalse(S.utterance("librispeech", self.row(clip_frac=0.0005))["clean"])
        self.assertIsNone(S.utterance("librispeech", self.row(clip_frac=0.01)))

    def test_groups(self):
        self.assertEqual(S.utterance("librispeech", self.row())["group"], "2")
        groups = [S.utterance("vctk", self.row(f"p225_{n:03d}"))["group"] for n in (5, 6, 24, 25)]
        self.assertEqual(groups, ["stella", "rainbow", "rainbow", "other"])


class Selection(unittest.TestCase):
    """The committed selection.json against the voices of the map."""

    @classmethod
    def setUpClass(cls):
        cls.dots = S.map_voices()
        with open(os.path.join(HERE, "selection.json"), encoding="utf-8") as f:
            cls.clips = json.load(f)["clips"]
        with open(os.path.join(HERE, "match.json"), encoding="utf-8") as f:
            cls.match = json.load(f)["parts"]

    def test_every_map_voice_has_a_clip_and_no_other(self):
        self.assertEqual(set(self.clips), set(self.dots))

    def test_parts_are_the_voices_own_and_in_order(self):
        used = [p for c in self.clips.values() for p in c["parts"]]
        self.assertEqual(len(used), len(set(used)))
        for key, c in self.clips.items():
            corpus, speaker = key.split("/")
            split = "-" if corpus == "librispeech" else "_"
            self.assertTrue(all(p.split(split)[0] == speaker for p in c["parts"]), key)
            first = int(c["parts"][0].split(split)[-1])
            self.assertEqual([int(p.split(split)[-1]) for p in c["parts"]], list(range(first, first + len(c["parts"]))), key)

    def test_length_pitch_and_voice(self):
        for key, c in self.clips.items():
            self.assertTrue(S.LEAST_S <= c["dur_s"] <= S.TARGET_S, key)
            self.assertLessEqual(abs(c["pitch_st"] - self.dots[key]), S.PITCH_ST + 0.001, key)
            self.assertTrue(all(self.match[p] >= S.SAME_VOICE for p in c["parts"]), key)


class Match(unittest.TestCase):
    def test_a_part_is_not_compared_with_itself(self):
        import importlib.util as iu

        if not iu.find_spec("numpy"):
            self.skipTest("numpy")
        import numpy as np

        v = {("s", f"o{i}"): np.array([1.0, 0.0]) for i in range(4)} | {("s", "x"): np.array([0.0, 1.0])}
        body = {k for k in v}
        self.assertEqual(M.similarity(v, body, {("s", "x")}), {"x": 0.0})


if __name__ == "__main__":
    unittest.main()
