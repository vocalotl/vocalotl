"""Takes with other people talking in the background (docs/research/pitch-in-noise.md), for run.sh.

    BABBLE=cafeteria.f32 python3 -I babble.py TAKES OUT SHARD SHARDS

"cafeteria": DEMAND PCAFETER at 16 kHz. "one voice", "four voices": other readers of the same batch of takes. Levels as in noisy.py:
the power of the active speech frames over the power of the background."""

import json, os, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "recfx")]
import noisy as Z  # noqa: E402

V = Z.V
KINDS = {"cafeteria": 0, "one voice": 1, "four voices": 4}
LEVELS = (12, 15, 18)


def loop(x, n, rng):
    """n samples of x from a random place on, round and round."""
    return np.resize(np.roll(x, -int(rng.integers(len(x)))), n)


def background(kind, n, rng, speaker, others, cafeteria):
    if not KINDS[kind]:
        return loop(cafeteria, n, rng)
    who = sorted(s for s in others if s != speaker)
    out = np.zeros(n)
    for s in rng.choice(who, KINDS[kind], replace=False):
        x = others[s]()
        out += loop(x, n, rng) / np.sqrt(Z.D.speech_power(x))
    return out


def make(others, cafeteria):
    def variants(x, rate, take):
        x16, out = V.resample(x, rate, 16000), {"full": x}
        for kind in KINDS:
            rng = Z.rng_of(take["speaker"], take["id"], kind)
            v = background(kind, len(x16), rng, take["speaker"], others, cafeteria)
            v = V.fit(V.resample(v.astype(np.float32), 16000, rate), len(x))
            v *= np.sqrt(Z.D.speech_power(x16) / np.mean(v.astype(np.float64) ** 2))
            for db in LEVELS:
                out[f"{kind} {db}"] = (x + v * 10 ** (-db / 20)).astype(np.float32)
        return out

    return variants


def readers(src):
    out = {}
    for t in map(json.loads, open(os.path.join(src, "manifest.jsonl"))):
        if t["id"].endswith("_long"):

            def read(p=t["wav"]):
                rate, x = V.read_wav(p)
                return V.resample(x, rate, 16000)

            out[t["speaker"]] = read
    return out


if __name__ == "__main__":
    cafe = np.fromfile(os.environ["BABBLE"], "<f4")
    V.main(make(readers(sys.argv[1]), cafe))
