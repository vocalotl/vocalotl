"""WORLD copies of one utterance for the live weight and breathiness research (docs/research/prereg-live-vq.md).
   python3 -I bench/livevq/copies.py IN.wav OUTDIR   (writes OUTDIR/<variant>.wav; for a local check)
Analysis once (DIO + StoneMask F0, CheapTrick envelope, D4C aperiodicity; 16 kHz), then one synthesis per variant:
- `id`: no change (the reference of every response: WORLD resynthesis itself moves both measures).
- `h1m6`, `h1m3`, `h1p3`, `h1p6`: the envelope gains -6, -3, +3, +6 dB at and below 1.25 F0 of the frame, 0 dB from 1.75 F0, a raised
  cosine between (voiced frames only): the first harmonic moves by that much against the second (a weight change in H1-H2).
- `apm6`, `app6`, `app12`: the aperiodicity (D4C, as dB) moved by -6, +6, +12 dB, capped at 0 dB (less or more breath noise).
- `f0x0.70`, `f0x1.40`: F0 scaled with envelope and aperiodicity kept."""

import os, sys

import numpy as np

H1 = {"h1m6": -6.0, "h1m3": -3.0, "h1p3": 3.0, "h1p6": 6.0}
AP = {"apm6": -6.0, "app6": 6.0, "app12": 12.0}
F0X = {"f0x0.70": 0.70, "f0x1.40": 1.40}
VARIANTS = ["id", *H1, *AP, *F0X]
FS = 16000


def h1_gain(sp, f0, fs, db):
    """Power gain per (frame, bin): db at f <= 1.25 F0, 0 at f >= 1.75 F0, raised cosine between; unvoiced frames unchanged."""
    nb = sp.shape[1]
    fr = np.arange(nb) / (nb - 1) * fs / 2
    g = np.ones_like(sp)
    for i, f in enumerate(f0):
        if f <= 0:
            continue
        u = np.clip((fr / f - 1.25) / 0.5, 0.0, 1.0)  # 0 below 1.25 F0, 1 above 1.75 F0
        w = 0.5 * (1 + np.cos(np.pi * u))  # 1 -> 0
        g[i] = 10 ** (db * w / 10)
    return sp * g


def ap_shift(ap, db):
    a = 20 * np.log10(np.clip(ap, 1e-6, 1.0)) + db
    return 10 ** (np.minimum(a, 0.0) / 20)


def copies(x, fs=FS):
    """Dict variant -> signal (same length as x)."""
    import pyworld as pw

    x = np.ascontiguousarray(x, dtype=np.float64)
    f0, t = pw.dio(x, fs, f0_floor=60, f0_ceil=500)
    f0 = pw.stonemask(x, f0, t, fs)
    sp = pw.cheaptrick(x, f0, t, fs)
    ap = pw.d4c(x, f0, t, fs)
    out = {"id": pw.synthesize(f0, sp, ap, fs)}
    for k, d in H1.items():
        out[k] = pw.synthesize(f0, h1_gain(sp, f0, fs, d), ap, fs)
    for k, d in AP.items():
        out[k] = pw.synthesize(f0, sp, ap_shift(ap, d), fs)
    for k, r in F0X.items():
        out[k] = pw.synthesize(f0 * r, sp, ap, fs)
    return {k: np.clip(v[: len(x)], -1, 1) for k, v in out.items()}


def main():
    import soundfile as sf

    x, fs = sf.read(sys.argv[1], dtype="float64")
    assert fs == FS, fs
    os.makedirs(sys.argv[2], exist_ok=True)
    for k, y in copies(x if x.ndim == 1 else x.mean(1)).items():
        sf.write(os.path.join(sys.argv[2], f"{k}.wav"), y, fs, subtype="PCM_16")


if __name__ == "__main__":
    main()
