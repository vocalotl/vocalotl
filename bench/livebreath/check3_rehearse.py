"""Synthetic rehearsal input for `vocalotl-livevq --breath-check3` (docs/research/prereg-live-breath-noise-real.md): two fake speakers
cut from the Rainbow Passage of app/tests/fixtures/fixture.wav (a public-domain synthetic voice), and two synthetic noises. No Common
Voice or DEMAND audio. Needs numpy and soundfile.
   python3 -I bench/livebreath/check3_rehearse.py OUT
Writes OUT/manifest.tsv, OUT/wav/*.wav (per speaker 6 take-A copies and 3 take-B copies of the passage, 0.5 s of -62 dBFS white noise
at both ends; the second speaker at half level) and OUT/noise/{WHITE,BROWN}.f32 (60 s at 16 kHz)."""

import os, sys
import numpy as np
import soundfile as sf

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
FS = 16000


def main(out):
    x, fs = sf.read(
        os.path.join(REPO, "app/tests/fixtures/fixture.wav"), dtype="float64"
    )
    assert fs == FS
    passage = x[
        13 * FS : len(x) - 2 * FS
    ]  # layout of make_fixture.py: 13 s before the passage, 2 s after
    text = " ".join(
        open(os.path.join(REPO, "crates/align/data/rainbow.txt"), encoding="utf-8")
        .read()
        .split()
    )
    rng = np.random.default_rng(7)
    os.makedirs(os.path.join(out, "wav"), exist_ok=True)
    os.makedirs(os.path.join(out, "noise"), exist_ok=True)
    rows = []
    for k, (sp, gain, sex) in enumerate(
        (("fake0000000000a1", 1.0, "F"), ("fake0000000000b2", 0.5, "M"))
    ):
        for j in range(9):
            pad = rng.standard_normal(FS // 2) * 10 ** (-62 / 20)
            y = np.concatenate([pad, gain * passage, pad])
            rel = f"wav/{sp}_{j:02d}.wav"
            sf.write(os.path.join(out, rel), y, FS, subtype="PCM_16")
            rows.append(("cv", sp, f"{j:02d}", rel, text, f"sex={sex}"))
    with open(os.path.join(out, "manifest.tsv"), "w", encoding="utf-8") as f:
        f.write("".join("\t".join(r) + "\n" for r in rows))
    w = rng.standard_normal(60 * FS) * 0.05
    b = np.cumsum(rng.standard_normal(60 * FS))
    b = b - np.convolve(b, np.ones(801) / 801, mode="same")
    b *= 0.05 / b.std()
    for name, v in (("WHITE", w), ("BROWN", b)):
        v.astype("<f4").tofile(os.path.join(out, "noise", f"{name}.f32"))
    print(f"{len(rows)} clips")


if __name__ == "__main__":
    main(sys.argv[1])
