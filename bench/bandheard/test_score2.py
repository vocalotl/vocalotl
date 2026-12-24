"""python3 bench/bandheard/test_score2.py: the part 2 scorer on made-up takes, and the noise on made-up sound."""

import json, os, random, subprocess, sys, tempfile, unittest

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import score as S  # noqa: E402
import score2 as T  # noqa: E402


def rows(shift, n=640):
    """shift(variant or length, arm, label) moves the position."""
    rng, lab, out = random.Random(1), S.labels(), []
    who = [k for k in lab if k[0] == "librispeech"]
    pick = [k for g in "FM" for k in [s for s in who if lab[s] == g][: n // 2]]
    for i, key in enumerate(pick):
        sign = 1 if lab[key] == "F" else -1
        at0 = sign * rng.uniform(0.5, 1.2)

        def row(length, variant, what, snr, vowels, why):
            arms = {}
            for a in S.ARMS:
                at = (
                    at0 + (shift(what, a, lab[key]) if what else 0) + rng.gauss(0, 0.05)
                )
                arms[a] = {"at": at, "lo": at - 0.4, "hi": at + 0.4}
            out.append(
                {
                    "corpus": "libri",
                    "speaker": key[1],
                    "length": length,
                    "variant": variant,
                    "fatal": None,
                    "band": {"status": "pass", "edge": None},
                    "excluded": {"scale": why} if why else {},
                    "snr": snr,
                    "vowels": vowels,
                    "values": {c: 1.0 for c in S.BANDS},
                    "atPitch": at0,
                    "atVowels": at0 - sign * (1 if i % 5 == 0 else 0.1),
                    "arms": arms,
                }
            )

        for length in S.LENGTHS:
            row(length, "full", None, 32.0, 34, None)
            for k in T.KINDS:
                for db in T.LEVELS:
                    row(length, f"{k} {db}", f"{k} {db}", db - 0.4, 34, "noise")
        row("8s", "full", "8s", 32.0, 14, "few-vowels")
        row("5s", "full", "5s", 32.0, 6, "few-vowels")
    return out


def run(data):
    with tempfile.TemporaryDirectory() as d:
        with open(f"{d}/in.jsonl", "w") as f:
            f.writelines(json.dumps(r) + "\n" for r in data)
        subprocess.run(
            [
                sys.executable,
                f"{HERE}/score2.py",
                f"{d}/o.md",
                f"{d}/o.json",
                f"{d}/in.jsonl",
            ],
            check=True,
        )
        with open(f"{d}/o.json") as f:
            return json.load(f)


class Part2(unittest.TestCase):
    def test_nothing_moves(self):
        out = run(rows(lambda v, a, g: 0))
        for c in ("noise", "few"):
            self.assertEqual(out[c]["first"], "all")
            self.assertEqual(out[c]["without_resonance"], "no s, resonance")

    def test_each_class_is_decided_alone(self):
        out = run(rows(lambda v, a, g: 0.6 if v == "5s" else 0))
        self.assertEqual(
            (out["noise"]["first"], out["few"]["first"]), ("all", "no estimate")
        )

    def test_one_kind_of_noise_is_enough_to_fail(self):
        out = run(
            rows(
                lambda v, a, g: -0.4
                if v == "pink 12" and "s" in a.split(", ")[0]
                else 0
            )
        )
        self.assertNotIn(out["noise"]["first"], ("no s",))
        out = run(
            rows(lambda v, a, g: -0.4 if v == "pink 12" and a in ("all", "no s") else 0)
        )
        self.assertEqual(out["noise"]["first"], "no s, resonance")

    def test_too_few_people_is_not_a_finding(self):
        self.assertIn(
            "not settled", run(rows(lambda v, a, g: 0, n=240))["noise"]["first"]
        )

    def test_a_noisy_reference_is_not_used(self):
        data = rows(lambda v, a, g: 0)
        for r in data:
            if r["variant"] == "full":
                r["snr"] = 19.0
        self.assertEqual(T.people(data)["noise"], {"long": [], "short": []})


class Noise(unittest.TestCase):
    def test_level_and_shape(self):
        import noisy as N

        rate = 48000
        t = np.arange(rate * 6) / rate
        x = (0.1 * np.sin(2 * np.pi * 200 * t) * (np.sin(np.pi * t) > 0)).astype(
            np.float32
        )
        out = N.variants(x, rate, {"id": "a_long", "speaker": "a"})
        self.assertEqual(len(out), 1 + len(T.KINDS) * len(T.LEVELS))
        for k in T.KINDS:
            v = [out[f"{k} {db}"] - x for db in T.LEVELS]
            p = [10 * np.log10(np.mean(y.astype(np.float64) ** 2)) for y in v]
            self.assertAlmostEqual(p[0] - p[1], 3, delta=0.05)
            self.assertAlmostEqual(10 * np.log10(0.1**2 / 2) - p[0], 12, delta=0.6)
        self.assertEqual(
            list(N.variants(x, rate, {"id": "a_5s", "speaker": "a"})), ["full"]
        )


if __name__ == "__main__":
    unittest.main()
