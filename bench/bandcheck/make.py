"""Versions of the takes for the band check (docs/research/prereg-band-check.md), for bench/bandheard/run.sh.

    python3 -I make.py TAKES OUT SHARD SHARDS

Filters and codecs are those of bench/bandheard/versions.py. The voices ("soft s", "lisp", "few s", "dull voice") change only one
kind of sound, as a speaker would, never the whole signal, as a microphone does. The features of every version go to
$FEATURES/<take>.<version number>.json."""

import json, os, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [
    HERE,
    os.path.join(HERE, "..", "bandheard"),
    os.path.join(HERE, "..", "recfx"),
]
import features as F  # noqa: E402
import noisy as Z  # noqa: E402
import versions as V  # noqa: E402

CUT = ["3.4 phone", "3.9 link", "4.7 steep", "5.5 steep", "3.4 gentle", "3.9 gentle"]
CUT += ["4.7 gentle", "5.5 gentle", "3 soft", "4.5 soft", "3.9 gentle, hiss after"]
CUT += ["6 steep", "6.5 steep", "3.9 link, hiss after", "GSM", "Opus 12 kbps"]
CUT += ["3.9 gentle, noise suppressed", "3.9 gentle, automatic gain"]
LOW = ["300 steep", "300 gentle", "200 gentle"]
OPUS = ["-c:a", "libopus", "-b:a", "12k", "-application", "voip"]
VOICES = ["soft s", "lisp", "few s", "dull voice"]


def shaped(x, rate, gain):
    """gain(f) applied without delay, with a second of padding."""
    n = len(x) + rate
    h = gain(np.fft.rfftfreq(n, 1 / rate))
    return np.fft.irfft(np.fft.rfft(x, n) * h, n)[: len(x)].astype(np.float32)


def high_pass(x, rate, edge, order=4):
    return shaped(
        x, rate, lambda f: 1 / np.sqrt(1 + (edge / np.maximum(f, 1e-3)) ** (2 * order))
    )


def voice(x, rate, kind):
    """Changes the frames of s-like sounds (more energy above 3 kHz than below 1.5 kHz, not near the floor), or all others."""
    n = 2 * round(rate * 0.016)
    hop = n // 2
    w = np.sqrt(0.5 - 0.5 * np.cos(2 * np.pi * np.arange(n) / n))
    pad = np.concatenate([np.zeros(hop), x, np.zeros(n)])
    at = np.arange(0, len(pad) - n + 1, hop)
    S = np.fft.rfft(np.stack([pad[i : i + n] for i in at]) * w, axis=1)
    f, P = np.fft.rfftfreq(n, 1 / rate), np.abs(S) ** 2
    high, low = P[:, f >= 3000].sum(1), P[:, (f >= 100) & (f < 1500)].sum(1)
    s = (high > low) & (high + low > np.percentile(high + low, 95) * 1e-4)
    if kind == "few s":
        keep = np.repeat(~s, hop)[: len(x)]
        keep = np.pad(keep, (0, len(x) - len(keep)), constant_values=True)
        return x[keep]
    m = np.convolve(s.astype(float), [0.25, 0.5, 0.25], "same")[:, None]
    g = {
        "soft s": lambda: 1 - m + m * 10 ** (-12 / 20),
        "lisp": lambda: 1 - m + m * np.where(f >= 4000, 10 ** (-15 / 20), 1),
        "dull voice": lambda: m + (1 - m) / np.sqrt(1 + (f / 1500) ** 2),
    }[kind]()
    y, out = np.fft.irfft(S * g, n, axis=1) * w, np.zeros(len(pad))
    for i, v in zip(at, y):
        out[i : i + n] += v
    return out[hop : hop + len(x)].astype(np.float32)


def with_noise(x, rate, take, level):
    x16 = V.resample(x, rate, 16000)
    v = Z.noise("pink", x16, Z.rng_of(take["speaker"], take["id"], "pink")).astype(
        np.float32
    )
    v = V.fit(V.resample(v, 16000, rate), len(x))
    v *= np.sqrt(Z.D.speech_power(x16) / np.mean(v.astype(np.float64) ** 2))
    return (x + v * 10 ** (-level / 20)).astype(np.float32)


def through(x, rate, chain):
    """An ffmpeg audio filter at the take's rate."""
    pcm = ["-f", "f32le", "-ar", str(rate), "-ac", "1"]
    y = V.ffmpeg(x.astype("<f4").tobytes(), pcm, ["-af", chain, *pcm])
    return V.fit(np.frombuffer(y, "<f4").astype(np.float32), len(x))


def suppressed(x, rate, noise):
    """Noise suppression as in calls: every band falls by up to 20 dB while it holds only noise."""
    floor = np.clip(20 * np.log10(np.sqrt(np.mean(noise**2)) + 1e-9), -80, -20)
    return through(x, rate, f"afftdn=nr=20:nf={floor:.1f}:tn=1")


def automatic_gain(x, rate):
    """Quiet stretches are made up to 20 dB louder, within about a second."""
    return through(x, rate, "dynaudnorm=f=250:g=5:m=10")


def coded(x, rate, enc, fmt, own):
    """Through a low-bitrate phone codec at its own rate."""
    y = V.codec(V.resample(x, rate, own), own, enc, fmt)
    return V.fit(V.resample(y, own, rate), len(x))


def variants(x, rate, take):
    if take.get("as_is"):
        return {take["as_is"]: x}
    old = V.variants(x, rate)
    g39, noisy = old["3.9 gentle"], with_noise(x, rate, take, 18)
    out = {k: old[k] for k in ["full", *CUT] if k in old}
    out |= {
        "4.7 gentle": V.gentle(x, rate, 4700),
        "3 soft": V.gentle(x, rate, 3000, 2),
        "4.5 soft": V.gentle(x, rate, 4500, 2),
        "3.9 gentle, hiss after": with_noise(g39, rate, take, 25),
        "6 steep": V.fir(x, rate, 0, 6000),
        "6.5 steep": V.fir(x, rate, 0, 6500),
        "3.9 link, hiss after": with_noise(old["3.9 link"], rate, take, 25),
        "GSM": coded(x, rate, ["-c:a", "libgsm"], "gsm", 8000),
        "Opus 12 kbps": coded(x, rate, OPUS, "ogg", 16000),
        "3.9 gentle, noise suppressed": suppressed(
            V.gentle(noisy, rate, 3900), rate, noisy - x
        ),
        "3.9 gentle, automatic gain": automatic_gain(V.gentle(noisy, rate, 3900), rate),
        "300 steep": shaped(
            x, rate, lambda f: 1 / (1 + np.exp(np.clip((300 - f) / 6, -60, 60)))
        ),
        "300 gentle": high_pass(x, rate, 300),
        "200 gentle": high_pass(x, rate, 200),
        **{k: voice(x, rate, k) for k in VOICES},
        "noise 18": noisy,
        "noise suppressed": suppressed(noisy, rate, noisy - x),
        "automatic gain": automatic_gain(noisy, rate),
    }
    return out


def with_features(x, rate, take):
    out = variants(x, rate, take)
    os.makedirs(os.environ["FEATURES"], exist_ok=True)
    row = {v: F.features(V.resample(y, rate, 16000)) for v, y in out.items()}
    name = "%s.%s.json" % (take["id"], next(iter(out)).replace(" ", "_"))
    with open(os.path.join(os.environ["FEATURES"], name), "w") as f:
        key = {"corpus": take["group"], "speaker": take["speaker"]}
        json.dump({**key, "length": take["id"].split("_")[-1], "f": row}, f)
    return out


if __name__ == "__main__":
    V.main(with_features)
