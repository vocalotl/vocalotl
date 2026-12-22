"""Clean and band-limited versions of the rejection-rate takes for the band-limit study (docs/research/prereg-band-limit.md).

    python3 -I variants.py TAKES_DIR OUT     # TAKES_DIR: bench/rejection/takes.py output (manifest.jsonl, wav/)

Per take (rate R, mono 16-bit):
- clean16: the take at 16 kHz (ffmpeg's resampler when R != 16 kHz; the rejection study's 16 kHz takes are used as they are).
- tel16:   telephone band: clean16 to 8 kHz (ffmpeg), a 300-3400 Hz band-pass (`fir`), back to 16 kHz (ffmpeg).
- lp4_16:  a narrowband link (8 kHz sampling, as Bluetooth CVSD or a phone call): clean16 to 8 kHz and back to 16 kHz.
- lp5_16:  clean16 low-passed at 5 kHz (`fir`).
- clean48, lp7_48 and link16_48 (only when R >= 32 kHz): the take at its own rate; low-passed at 7 kHz (`fir`; an edge inside
  the app's 5-8 kHz note range); a wideband link (16 kHz sampling, as Bluetooth mSBC): to 16 kHz and back to R (its edge is
  about 8 kHz, the top of the note range). Named 48 for the usual rate; the rate is in the manifest.
Writes OUT/wav/<id>.<variant>.wav and OUT/manifest.jsonl ({"id", "group", "speaker", "variant", "rate", "wav"}). No audio enters
the checkout; for Common Voice the output stays inside the private job."""

import json, os, subprocess, sys, wave

import numpy as np

TAPS = (
    255
)  # at 16 kHz; scaled with the rate so the transition stays about 0.35 kHz wide


def read_wav(p):
    with wave.open(p) as w:
        assert w.getnchannels() == 1 and w.getsampwidth() == 2, p
        return (
            w.getframerate(),
            np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float32)
            / 32768.0,
        )


def write_wav(p, x, rate):
    with wave.open(p, "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes((np.clip(x, -1, 1) * 32767).round().astype("<i2").tobytes())


def resample(x, a, b):
    """ffmpeg's default resampler (as the rejection study's takes), float in and out."""
    if a == b:
        return x
    r = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-f",
            "f32le",
            "-ar",
            str(a),
            "-ac",
            "1",
            "-i",
            "pipe:0",
            "-ar",
            str(b),
            "-f",
            "f32le",
            "pipe:1",
        ],
        input=x.astype("<f4").tobytes(),
        capture_output=True,
        check=True,
    )
    return np.frombuffer(r.stdout, "<f4").astype(np.float32)


def fir(x, rate, lo, hi):
    """Linear-phase windowed-sinc band-pass (lo = 0: low-pass), Blackman window (stopband about 74 dB), delay removed."""
    n = 2 * round(TAPS * rate / 16000 / 2) + 1
    m = np.arange(n) - (n - 1) / 2
    h = 2 * hi / rate * np.sinc(2 * hi / rate * m)
    if lo > 0:
        h -= 2 * lo / rate * np.sinc(2 * lo / rate * m)
    h *= np.blackman(n)
    y = np.convolve(x.astype(np.float64), h)[(n - 1) // 2 :][: len(x)]
    return y.astype(np.float32)


def variants(x, rate):
    c16 = resample(x, rate, 16000)
    n8 = resample(c16, 16000, 8000)
    out = {
        "clean16": (c16, 16000),
        "tel16": (resample(fir(n8, 8000, 300, 3400), 8000, 16000), 16000),
        "lp4_16": (resample(n8, 8000, 16000), 16000),
        "lp5_16": (fir(c16, 16000, 0, 5000), 16000),
    }
    if rate >= 32000:
        out["clean48"] = (x, rate)
        out["lp7_48"] = (fir(x, rate, 0, 7000), rate)
        out["link16_48"] = (
            resample(resample(x, rate, 16000), 16000, rate)[: len(x)],
            rate,
        )
    return out


def main():
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(os.path.join(out, "wav"), exist_ok=True)
    counts = {}
    with open(os.path.join(out, "manifest.jsonl"), "a") as mf:
        for line in open(os.path.join(src, "manifest.jsonl")):
            t = json.loads(line)
            rate, x = read_wav(t["wav"])
            for v, (y, r) in variants(x, rate).items():
                p = os.path.abspath(os.path.join(out, "wav", f"{t['id']}.{v}.wav"))
                write_wav(p, y, r)
                mf.write(
                    json.dumps(
                        {
                            "id": t["id"],
                            "group": t["group"],
                            "speaker": t["speaker"],
                            "variant": v,
                            "rate": r,
                            "wav": p,
                        }
                    )
                    + "\n"
                )
                counts[v] = counts.get(v, 0) + 1
    print(json.dumps(counts, sort_keys=True))


if __name__ == "__main__":
    main()
