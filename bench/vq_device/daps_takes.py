"""Same speech on studio and consumer devices: DAPS (Mysore 2015, CC BY-NC 4.0; docs/research/vq-device-diagnosis.md). Each
device version of script 1 is the clean studio reading played through a loudspeaker and recorded on an iPhone 5S or an iPad Air
in a real room. The device files are aligned to the clean file by cross-correlation, then cut into the sentences of Segmented
DAPS (sentence times and text of the clean script 1), so every version is measured on the same sentences.

    python3 -I daps_takes.py DAPS_DIR SEGMENTED_DIR WORK [--versions clean,cleanraw,...]

Writes WORK/manifest.tsv (speaker ids `<speaker>~<version>`, meta sex and version) and 16 kHz WAVs; prints counts and the
alignment lags (seconds) only. Needs numpy and ffmpeg."""

import argparse, glob, json, os, re, subprocess, sys, wave
import numpy as np

FS = 16000
PAD = 0.15
# A DAPS version file: <speaker>_script1_<version>.wav, version in lower case letters, digits and "_" (clean, ipad_balcony1, ...).
# Segmented DAPS sentence files (<speaker>_script1_clean-00001.wav) do not match.
VERSION_FILE = re.compile(r"^([fm]\d+)_script1_([a-z0-9_]+)\.wav$")


def version_files(daps, seg=None):
    """{speaker: {version: path}} of the DAPS script-1 version files under daps; files under seg (Segmented DAPS, which may be
    unpacked inside daps) and names that are not version files are skipped; two files for one speaker and version are an error."""
    skip = os.path.realpath(seg) + os.sep if seg else None
    by = {}
    for f in sorted(
        glob.glob(os.path.join(daps, "**", "*_script1_*.wav"), recursive=True)
    ):
        if skip and os.path.realpath(f).startswith(skip):
            continue
        m = VERSION_FILE.match(os.path.basename(f))
        if not m:
            continue
        spk, ver = m.groups()
        if ver in by.setdefault(spk, {}):
            raise ValueError(f"two files for {spk} {ver}: {by[spk][ver]} and {f}")
        by[spk][ver] = f
    return by


def load(path):
    r = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            path,
            "-ac",
            "1",
            "-ar",
            str(FS),
            "-f",
            "f32le",
            "pipe:1",
        ],
        capture_output=True,
        check=True,
    )
    return np.frombuffer(r.stdout, dtype=np.float32).astype(np.float64)


def envelope(x, hop=16):
    n = len(x) // hop
    return np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(axis=1))


def lag_of(ref, dev, max_lag_s=5.0, hop=16):
    """Lag (s) of dev relative to ref (dev[t + lag] ~ ref[t]) from the cross-correlation of 1 ms log envelopes."""
    a, b = (np.log(envelope(v, hop) + 1e-6) for v in (ref, dev))
    a, b = a - a.mean(), b - b.mean()
    n = 1 << int(np.ceil(np.log2(len(a) + len(b))))
    c = np.fft.irfft(np.fft.rfft(b, n) * np.conj(np.fft.rfft(a, n)), n)
    m = int(max_lag_s * FS / hop)
    cand = np.concatenate([c[: m + 1], c[-m:]])
    lags = np.concatenate([np.arange(0, m + 1), np.arange(-m, 0)])
    coarse = lags[int(np.argmax(cand))] * hop
    # refine at the sample level on the raw signals around the coarse lag
    best, arg = -np.inf, coarse
    seg = ref[FS * 10 : FS * 40] if len(ref) > FS * 40 else ref
    off = FS * 10 if len(ref) > FS * 40 else 0
    for d in range(coarse - hop, coarse + hop + 1):
        s = off + d
        if s < 0 or s + len(seg) > len(dev):
            continue
        v = float(np.dot(seg, dev[s : s + len(seg)]))
        if v > best:
            best, arg = v, d
    return arg / FS


def write(path, x):
    y = np.clip(np.round(x * 32767), -32768, 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(FS)
        w.writeframes(y.tobytes())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("daps")
    ap.add_argument("seg")
    ap.add_argument("work")
    ap.add_argument("--versions", default="")
    a = ap.parse_args()
    os.makedirs(os.path.join(a.work, "wav"), exist_ok=True)
    by = version_files(a.daps, a.seg)
    versions = (
        a.versions.split(",")
        if a.versions
        else sorted({v for d in by.values() for v in d})
    )
    man = open(os.path.join(a.work, "manifest.tsv"), "w", encoding="utf-8")
    counts = {"speakers": 0, "takes": 0, "sentences": 0, "missing": []}
    lags = {}
    for spk in sorted(by):
        segf = os.path.join(a.seg, f"{spk}_script1_clean.json")
        sdir = os.path.join(a.seg, f"{spk}_script1_clean-sentences")
        if "clean" not in by[spk] or not os.path.isdir(sdir):
            counts["missing"].append(spk)
            continue
        sents = []
        for j in sorted(glob.glob(os.path.join(sdir, "*.json"))):
            d = json.load(open(j))
            text = " ".join(open(j[:-5] + ".txt", encoding="utf-8").read().split())
            sents.append(
                (
                    os.path.basename(j)[:-5],
                    d["context"]["t_begin"],
                    d["context"]["t_end"],
                    text,
                )
            )
        ref = load(by[spk]["clean"])
        counts["speakers"] += 1
        sex = "F" if spk.startswith("f") else "M"
        for ver in versions:
            if ver not in by[spk]:
                counts["missing"].append(f"{spk}:{ver}")
                continue
            dev = ref if ver == "clean" else load(by[spk][ver])
            lag = 0.0 if ver == "clean" else lag_of(ref, dev)
            lags.setdefault(ver, []).append(round(lag, 4))
            counts["takes"] += 1
            for name, tb, te, text in sents:
                s0, s1 = int((tb - PAD + lag) * FS), int((te + PAD + lag) * FS)
                if s0 < 0 or s1 > len(dev) or not text:
                    continue
                rel = os.path.join("wav", f"{spk}_{ver}_{name}.wav")
                write(os.path.join(a.work, rel), dev[s0:s1])
                man.write(
                    "\t".join(
                        [
                            "daps",
                            f"{spk}~{ver}",
                            f"{name}~{ver}",
                            rel,
                            text,
                            f"sex={sex};version={ver}",
                        ]
                    )
                    + "\n"
                )
                counts["sentences"] += 1
    man.close()
    counts["lags_s"] = {v: [min(l), max(l)] for v, l in lags.items()}
    print(json.dumps(counts))


if __name__ == "__main__":
    main()
