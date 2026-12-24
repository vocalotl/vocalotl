"""python3 bench/bandheard/test_score.py: the scorer on made-up takes, and the filters on made-up sound."""

import copy, json, os, random, subprocess, sys, tempfile, unittest

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import score as S  # noqa: E402

SPEAKERS = [k for k in S.labels() if k[0] == "librispeech"]


def rows(shift, n=600, mixed_shift=None):
    """n people, both lengths; shift(variant, arm, label) moves the position; every fifth person is a mixed voice."""
    rng, lab, out = random.Random(1), S.labels(), []
    pick = [k for g in "FM" for k in [s for s in SPEAKERS if lab[s] == g][: n // 2]]
    for i, key in enumerate(pick):
        sign = 1 if lab[key] == "F" else -1
        at0 = sign * rng.uniform(0.5, 1.2)
        for length in S.LENGTHS:
            for v in S.VARIANTS:
                arms = {}
                for a in S.ARMS:
                    d = 0 if v == S.FULL and a == "all" else shift(v, a, lab[key])
                    if mixed_shift and i % 5 == 0 and a == "pitch only":
                        d = mixed_shift
                    at = at0 + d + rng.gauss(0, 0.05)
                    arms[a] = {"at": at, "lo": at - 0.4, "hi": at + 0.4}
                under5 = v in ("3.4 phone", "3.9 link", "4.7 steep")
                out.append(
                    {
                        "corpus": "libri",
                        "speaker": key[1],
                        "length": length,
                        "variant": v,
                        "fatal": None,
                        "band": {"status": "suspect", "edge": 3500}
                        if under5
                        else {"status": "pass", "edge": None},
                        "values": {c: 1.0 for c in S.BANDS},
                        "atPitch": at0,
                        "atVowels": at0 - sign * (1 if i % 5 == 0 else 0.1),
                        "arms": arms,
                    }
                )
    return out


def run(data):
    with tempfile.TemporaryDirectory() as d:
        p = os.path.join(d, "in.jsonl")
        with open(p, "w") as f:
            f.writelines(json.dumps(r) + "\n" for r in data)
        subprocess.run(
            [
                sys.executable,
                os.path.join(HERE, "score.py"),
                f"{d}/o.md",
                f"{d}/o.json",
                p,
            ],
            check=True,
        )
        with open(f"{d}/o.md") as a, open(f"{d}/o.json") as b:
            return a.read(), json.load(b)


class Scoring(unittest.TestCase):
    def test_nothing_moves(self):
        md, out = run(rows(lambda v, a, g: 0))
        self.assertEqual(out["rule"], {"under 5": ["all", []], "5 to 8": ["all", []]})
        self.assertTrue(all(out["passes"].values()))

    def test_a_push_to_one_side_fails_and_a_smaller_arm_is_chosen(self):
        push = lambda v, a, g: -0.9 if v in S.UNDER5 and a in ("all", "no s") else 0
        _, out = run(rows(push))
        self.assertEqual(out["rule"]["under 5"][0], "no s, resonance")
        self.assertEqual(out["rule"]["5 to 8"][0], "all")

    def test_a_push_in_one_group_only_fails(self):
        _, out = run(rows(lambda v, a, g: 0.2 if g == "M" and v == "7 steep" else 0))
        self.assertIsNone(out["rule"]["5 to 8"][0])

    def test_pitch_alone_fails_on_mixed_voices(self):
        bad = lambda v, a, g: -0.9 if v in S.UNDER5 and a != "pitch only" else 0
        _, out = run(rows(bad, mixed_shift=0.7))
        self.assertIsNone(out["rule"]["under 5"][0])

    def test_a_failing_measurement_is_left_out(self):
        data = rows(lambda v, a, g: 0)
        for r in data:
            if r["variant"] == "5.5 steep":
                r["values"]["ln_speak"] = 0.7
        _, out = run(data)
        self.assertEqual(out["rule"]["5 to 8"], ["no s", ["ln_speak"]])

    def test_few_private_people_are_not_told(self):
        data = rows(lambda v, a, g: 0)
        few = {r["speaker"] for r in data[: 22 * 4]}
        for r in data:
            if r["speaker"] in few and r["variant"] == "3.4 phone":
                r["arms"]["all"] = {"at": -r["arms"]["all"]["at"], "lo": -9, "hi": 9}
        kept, _ = S.people(data, S.labels())
        ps = [p for k, p in kept.items() if k[2] == "long"]
        cell = lambda: S.of([S.group_cell(ps, "3.4 phone", lambda _: "all")], "cross")
        plain = cell()
        self.assertNotIn("to", plain)
        # the same people, now private together with half of the others
        turned = [p for p in ps if p["3.4 phone"]["arms"]["all"]["lo"] == -9]
        for p in [*turned[:4], *[p for p in ps if p not in turned][::2]]:
            p["private"] = True
        lo, hi = cell().rstrip(" %").split(" to ")
        for n in range(10):  # whoever knows the public ones cannot tell how many
            public = len(turned) - 4
            self.assertLessEqual(float(lo) - 0.5, 100 * (public + n) / len(ps))
            self.assertGreaterEqual(float(hi) + 0.5, 100 * (public + n) / len(ps))

    def test_a_criterion_never_tells_of_under_ten_people(self):
        # a failed share always means at least ten people
        for n in (500, 731):
            self.assertGreaterEqual(int(n * S.CROSS_ALL), S.SMALL)
        c = {
            "n": 100,
            "outside": 0,
            "cross": 0,
            "covered": 0,
            "lost": 0,
            "push": (0, 0, 0),
            "inside_low": 1,
        }
        self.assertFalse(S.judge({"F": c, "M": copy.copy(c)})["judged"])
        bad = {**c, "push": (0.5, 0.4, 0.6)}
        self.assertTrue(S.judge({"F": bad, "M": c})["judged"])


class Filters(unittest.TestCase):
    def test_edges(self):
        import versions as V

        rate = 48000
        x = np.random.default_rng(1).normal(0, 0.1, rate * 10).astype(np.float32)
        level = lambda y, f: 10 * np.log10(
            np.mean(
                np.abs(np.fft.rfft(y))[int((f - 100) * 10) : int((f + 100) * 10)] ** 2
            )
        )
        out = V.variants(x, rate)
        self.assertEqual(list(out), S.VARIANTS)
        for v, y in out.items():
            self.assertEqual(len(y), len(x), v)
            drop = lambda f: level(x, f) - level(y, f)
            self.assertLess(abs(drop(1500)), 1.5, v)
            if v.endswith("gentle"):
                edge = float(v.split()[0]) * 1000
                self.assertAlmostEqual(drop(edge), 3, delta=0.7)
                self.assertAlmostEqual(drop(2 * edge), 24, delta=1)
            elif v != S.FULL:
                edge = float(v.split()[0]) * 1000
                self.assertGreater(drop(edge + 600), 20, v)
        a, b = out["8 bluetooth"][rate:-rate], x[rate:-rate]
        low = V.fir(b, rate, 0, 6500), V.fir(a, rate, 0, 6500)
        self.assertGreater(np.corrcoef(*low)[0, 1], 0.95)


if __name__ == "__main__":
    unittest.main()
