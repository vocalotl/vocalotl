"""Audio of the held-/IY/ research, one shard of N: python3 bench/held/fetch.py bench/held/speakers.json WORK SHARD/N
Reads the listed sessions of the Saarbruecken Voice Database (CC BY 4.0) in place (svd.py: HTTP range reads of healthy.zip; zip CRCs
checked on extraction). Per speaker the sustained vowels i_n, i_l, i_h (/i/ at normal, low, high pitch), a_n and u_n (/a/, /u/ at normal
pitch), converted from NSP to 16 kHz 16-bit WAV, plus WORLD copies of all five as units `<spk>~warp0.90` ... `~f0x1.40` (CheapTrick
envelope warped by alpha with F0 kept; F0 scaled with the envelope kept; as bench/real/m3b_fetch.py `world_copies`, F0 search
60-1000 Hz because held /i/ at high pitch passes 500 Hz). Writes WORK/manifest.tsv (unit, sex, part, wav) and WORK/wav/.
No audio leaves the runner."""

import json, os, sys
from math import gcd

import numpy as np
import pyworld as pw
import soundfile as sf
from scipy.signal import resample_poly

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import svd  # noqa: E402

PARTS = ("i_n", "i_l", "i_h", "a_n", "u_n")
WARPS = (0.90, 0.95, 1.05, 1.10)
F0X = (0.70, 1.40)
FS = 16000


def world(x, fs):
    f0, t = pw.dio(x, fs, f0_floor=60, f0_ceil=1000)
    f0 = pw.stonemask(x, f0, t, fs)
    sp = pw.cheaptrick(x, f0, t, fs)
    ap = pw.d4c(x, f0, t, fs)
    nb = sp.shape[1]
    fr = np.arange(nb) / (nb - 1) * fs / 2
    out = {}
    for a in WARPS:
        spw = np.array([np.interp(fr / a, fr, row) for row in sp])
        out[f"warp{a:.2f}"] = pw.synthesize(f0, spw, ap, fs)[: len(x)]
    for r in F0X:
        out[f"f0x{r:.2f}"] = pw.synthesize(f0 * r, sp, ap, fs)[: len(x)]
    return out


def main():
    lst = json.load(open(sys.argv[1]))
    work = sys.argv[2]
    k, n = map(int, sys.argv[3].split("/"))
    os.makedirs(f"{work}/wav", exist_ok=True)
    allspk = sorted(lst["sex"], key=int)
    mine = [s for i, s in enumerate(allspk) if i % n == k]
    z = svd.open_zip()
    base, copies = [], []
    for s in mine:
        sess, sex = lst["session"][s], lst["sex"][s]
        for p in PARTS:
            rate, raw = svd.nsp(z.read(f"{sess}/vowels/{sess}-{p}.nsp"))
            x = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
            g = gcd(rate, FS)
            x = resample_poly(x, FS // g, rate // g)
            rel = f"wav/{s}_{p}.wav"
            sf.write(os.path.join(work, rel), np.clip(x, -1, 1), FS, subtype="PCM_16")
            base.append((s, sex, p, rel))
            for var, y in world(x, FS).items():
                rel = f"wav/{s}~{var}_{p}.wav"
                sf.write(
                    os.path.join(work, rel), np.clip(y, -1, 1), FS, subtype="PCM_16"
                )
                copies.append((f"{s}~{var}", sex, p, rel))
        print("speaker", s, sess, sex, flush=True)
    copies.sort()
    with open(f"{work}/manifest.tsv", "w") as f:
        for r in base + copies:
            f.write("\t".join(r) + "\n")
    print(len(base), "files,", len(copies), "copies")


if __name__ == "__main__":
    main()
