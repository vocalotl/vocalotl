"""Simulated recording channels on LibriSpeech dev takes (docs/research/vq-device-diagnosis.md): every take is copied once per
condition through ffmpeg (filters and MP3 round trips), written as one vocalotl-cues manifest whose speaker ids are
`<take>~<condition>`.

    python3 -I sim.py IN_WORK OUT_WORK [--take a] [--conds clean,hp120,...]

IN_WORK: a manifest made by bench/vq_sameday/libri_halves.py (speaker ids `<spk>-a`, `<spk>-b`). Only the given take is used.
Prints counts only."""

import argparse, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

# name -> (ffmpeg audio filter or None, MP3 round trip (sample rate, bitrate) or None)
CONDITIONS = {
    "clean": (None, None),
    "mp3_64k": (None, (48000, "64k")),
    "mp3_32k": (None, (32000, "32k")),
    "hp80": ("highpass=f=80", None),
    "hp120": ("highpass=f=120", None),
    "hp160": ("highpass=f=160", None),
    "hp200": ("highpass=f=200", None),
    "hp300": ("highpass=f=300", None),
    "hp150x2": ("highpass=f=150,highpass=f=150", None),
    "treble+6": ("treble=g=6:f=2000", None),
    "treble-6": ("treble=g=-6:f=2000", None),
    "bass-6": ("bass=g=-6:f=300", None),
    "phone": ("highpass=f=150,treble=g=4:f=2500", (48000, "64k")),
}


def ffmpeg(args, data=None):
    r = subprocess.run(
        ["ffmpeg", "-v", "error", "-y"] + args, input=data, capture_output=True
    )
    if r.returncode:
        raise RuntimeError(r.stderr.decode(errors="replace")[-300:])
    return r.stdout


def render(src, dst, cond):
    filt, mp3 = CONDITIONS[cond]
    af = ["-af", filt] if filt else []
    if mp3 is None:
        ffmpeg(["-i", src] + af + ["-ac", "1", "-c:a", "pcm_s16le", dst])
        return
    rate, br = mp3
    enc = ffmpeg(
        ["-i", src]
        + af
        + [
            "-ac",
            "1",
            "-ar",
            str(rate),
            "-c:a",
            "libmp3lame",
            "-b:a",
            br,
            "-f",
            "mp3",
            "pipe:1",
        ]
    )
    ffmpeg(["-f", "mp3", "-i", "pipe:0", "-ac", "1", "-c:a", "pcm_s16le", dst], enc)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inp")
    ap.add_argument("out")
    ap.add_argument("--take", default="a")
    ap.add_argument("--conds", default=",".join(CONDITIONS))
    a = ap.parse_args()
    conds = a.conds.split(",")
    unknown = [c for c in conds if c not in CONDITIONS]
    if unknown:
        sys.exit(f"unknown conditions: {unknown}")
    os.makedirs(os.path.join(a.out, "wav"), exist_ok=True)
    lines = [
        l.rstrip("\n").split("\t")
        for l in open(os.path.join(a.inp, "manifest.tsv"), encoding="utf-8")
    ]
    lines = [f for f in lines if len(f) >= 5 and f[1].endswith("-" + a.take)]
    jobs, out = [], []
    for cond in conds:
        for f in lines:
            rel = os.path.join("wav", f"{cond}_{os.path.basename(f[3])}")
            jobs.append((os.path.join(a.inp, f[3]), os.path.join(a.out, rel), cond))
            meta = (f[5] + ";" if len(f) > 5 and f[5] else "") + f"cond={cond}"
            out.append(
                "\t".join([f[0], f"{f[1]}~{cond}", f[2], rel, f[4], meta]) + "\n"
            )
    with ThreadPoolExecutor(os.cpu_count() or 4) as ex:
        list(ex.map(lambda j: render(*j), jobs))
    with open(os.path.join(a.out, "manifest.tsv"), "w", encoding="utf-8") as fh:
        fh.writelines(out)
    print(
        f'{{"takes": {len({f[1] for f in lines})}, "conditions": {len(conds)}, "utterances": {len(out)}}}'
    )


if __name__ == "__main__":
    main()
