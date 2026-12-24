"""Part 2 (docs/research/prereg-band-heard-2.md): the takes with background noise, for run.sh.

    python3 -I noisy.py TAKES OUT SHARD SHARDS

Noise and its level are those of bench/recfx/degrade.py (power of the active speech frames over the power of the noise), at 16 kHz;
the noise is then brought to the take's rate and added. "talk" is the take's own long-term spectrum with random phases: a crowd far
away. The two briefest takes (few vowels) get no noise."""

import hashlib, os, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "recfx")]
import degrade as D  # noqa: E402
import versions as V  # noqa: E402

KINDS = ("white", "pink", "talk")
LEVELS = (12, 15, 18)


def rng_of(*key):
    h = hashlib.sha256(":".join(map(str, ("20261224", *key))).encode()).digest()
    return np.random.default_rng(int.from_bytes(h[:8], "big"))


def noise(kind, x16, rng):
    if kind != "talk":
        return D.noise(kind, len(x16), rng)
    f = np.abs(np.fft.rfft(x16))
    # the spectrum in steps of about 60 Hz, so that no single harmonic of the voice is left standing
    step = max(1, len(f) * 60 // 8000)
    f = np.sqrt(np.convolve(f**2, np.ones(step) / step, "same"))
    return np.fft.irfft(f * np.exp(2j * np.pi * rng.random(len(f))), len(x16))


def variants(x, rate, take):
    out = {"full": x}
    if take["id"].endswith(("_long", "_short")):
        x16 = V.resample(x, rate, 16000)
        for kind in KINDS:
            v = noise(kind, x16, rng_of(take["speaker"], take["id"], kind))
            v = V.fit(V.resample(v.astype(np.float32), 16000, rate), len(x))
            v *= np.sqrt(D.speech_power(x16) / np.mean(v.astype(np.float64) ** 2))
            for db in LEVELS:
                out[f"{kind} {db}"] = (x + v * 10 ** (-db / 20)).astype(np.float32)
    return out


if __name__ == "__main__":
    V.main(variants)
