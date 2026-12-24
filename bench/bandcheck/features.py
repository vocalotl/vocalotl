"""What the band check may look at (docs/research/prereg-band-check.md): levels in 23 bands over short frames of the 16 kHz signal,
the rate everything in the app is measured at. No text, no word times, no pause needed.

features(x16) -> {"p": {percent: [dB]}, "quiet": [dB], "loud": [dB], "hiss": [dB], "n": {...}}
- p: percentiles over the speech frames, band by band
- quiet: mean power of the quietest tenth of all frames (room and microphone)
- loud: mean power of the 30 % of speech frames with the most energy from 300 to 1000 Hz (vowels)
- hiss: mean power of the 10 % of speech frames with the most energy from 1.5 to 3 kHz against 300 to 1000 Hz (s, sh, f, bursts).
  Both groups are picked below 3 kHz, so a cut above that does not change who is in them."""

import numpy as np

FS, N, HOP = 16000, 512, 256
EDGES = [60, 100, 150, 200, 250, 300, 400, 500, *range(1000, 8001, 500)]
PERCENT = (10, 25, 50, 75, 90, 95, 98)


def db(p):
    return 10 * np.log10(np.maximum(p, 1e-12))


def bands(x):
    """Power per frame and band."""
    n = 1 + (len(x) - N) // HOP
    f = (
        np.lib.stride_tricks.sliding_window_view(x, N)[::HOP][:n]
        * np.hanning(N + 1)[:N]
    )
    p = np.abs(np.fft.rfft(f, axis=1)) ** 2 / N
    hz = np.fft.rfftfreq(N, 1 / FS)
    return np.stack(
        [p[:, (hz >= a) & (hz < b)].mean(axis=1) for a, b in zip(EDGES, EDGES[1:])],
        axis=1,
    )


def features(x):
    p = bands(np.asarray(x, np.float64))
    at = lambda lo, hi: p[:, [lo <= a < hi for a in EDGES[:-1]]].sum(axis=1)
    level = db(at(100, 4000))
    lo, hi = np.percentile(level, [5, 95])
    speech = level >= lo + 0.3 * (hi - lo)
    q = p[np.argsort(level, kind="stable")[: max(3, len(p) // 10)]]
    s = p[speech]
    body, upper = db(at(300, 1000))[speech], db(at(1500, 3000))[speech]
    top = lambda key, share: s[
        np.argsort(-key, kind="stable")[: max(3, int(len(s) * share))]
    ]
    r = lambda v: [round(float(a), 1) for a in v]
    return {
        "p": {
            str(k): r(v) for k, v in zip(PERCENT, np.percentile(db(s), PERCENT, axis=0))
        },
        "quiet": r(db(q.mean(axis=0))),
        "loud": r(db(top(body, 0.3).mean(axis=0))),
        "hiss": r(db(top(upper - body, 0.1).mean(axis=0))),
        "n": {"frames": len(p), "speech": int(speech.sum())},
    }
