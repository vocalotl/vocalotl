"""Narrow-band versions of the takes (docs/research/prereg-band-heard.md).

    python3 -I versions.py TAKES OUT SHARD SHARDS   # OUT/wav, OUT/manifest.jsonl for every SHARDS-th take

Every version is written at the take's own rate, as a browser delivers it. FIR filters and the resampler are those of
bench/bandlimit/variants.py. "Gentle" is the magnitude response of a 4th-order Butterworth low-pass (24 dB per octave, 3 dB down
at the edge), applied in the frequency domain without delay."""

import json, os, subprocess, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "bandlimit"))
from variants import fir, read_wav, resample, write_wav  # noqa: E402


def gentle(x, rate, edge, order=4):
    n = len(x) + rate  # a second of padding: no wrap-around
    f = np.fft.rfftfreq(n, 1 / rate)
    h = 1 / np.sqrt(1 + (f / edge) ** (2 * order))
    return np.fft.irfft(np.fft.rfft(x, n) * h, n)[: len(x)].astype(np.float32)


def fit(y, n):
    """Exactly n samples."""
    return np.pad(y, (0, max(0, n - len(y))))[:n]


def ffmpeg(data, before, after):
    return subprocess.run(
        ["ffmpeg", "-v", "error", *before, "-i", "pipe:0", *after, "pipe:1"],
        input=data,
        capture_output=True,
        check=True,
    ).stdout


def codec(x, rate, enc, fmt):
    """Through an ffmpeg encoder and back, at `rate`."""
    pcm = ["-f", "f32le", "-ar", str(rate), "-ac", "1"]
    coded = ffmpeg(x.astype("<f4").tobytes(), pcm, [*enc, "-f", fmt])
    raw = ["-f", fmt, "-ar", str(rate), "-ac", "1"] if fmt == "mulaw" else ["-f", fmt]
    return np.frombuffer(ffmpeg(coded, raw, pcm), "<f4").astype(np.float32)


def align(y, x):
    """Shift y by its codec delay (0 to 200 samples) against x."""
    k = min(len(x), 16000 * 8)
    lag = max(range(200), key=lambda d: float(np.dot(y[d : d + k - 200], x[: k - 200])))
    return y[lag:]


def variants(x, rate, take=None):
    n = len(x)
    c16 = resample(x, rate, 16000)
    c8 = resample(c16, 16000, 8000)
    back = lambda y, r: fit(resample(y, r, rate), n)
    phone = codec(fir(c8, 8000, 300, 3400), 8000, ["-c:a", "pcm_mulaw"], "mulaw")
    msbc = align(codec(c16, 16000, ["-c:a", "sbc", "-msbc", "1"], "sbc"), c16)
    return {
        "full": x,
        "3.4 phone": back(phone, 8000),
        "3.4 gentle": gentle(x, rate, 3400),
        "3.9 link": back(c8, 8000),
        "3.9 gentle": gentle(x, rate, 3900),
        "4.7 steep": fir(x, rate, 0, 4700),
        "5.5 steep": fir(x, rate, 0, 5500),
        "5.5 gentle": gentle(x, rate, 5500),
        "7 steep": fir(x, rate, 0, 7000),
        "7 gentle": gentle(x, rate, 7000),
        "8 bluetooth": back(msbc, 16000),
    }


def main(make=variants):
    src, out, k, n = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
    os.makedirs(os.path.join(out, "wav"), exist_ok=True)
    lines = [l for l in open(os.path.join(src, "manifest.jsonl")) if l.strip()][k::n]
    with open(os.path.join(out, "manifest.jsonl"), "w") as mf:
        for i, line in enumerate(lines):
            t = json.loads(line)
            rate, x = read_wav(t["wav"])
            for j, (v, y) in enumerate(make(x, rate, t).items()):
                p = os.path.abspath(os.path.join(out, "wav", f"{i}.{j}.wav"))
                write_wav(p, y, rate)
                mf.write(json.dumps({**t, "variant": v, "rate": rate, "wav": p}) + "\n")


if __name__ == "__main__":
    main()
