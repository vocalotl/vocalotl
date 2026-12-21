"""Takes of the live weight and breathiness phone check (docs/research/prereg-live-vq-phone.md) from the Common Voice adapter output.
   python3 -I bench/livevq/phone_prep.py LIST.txt CV_WORK OUT
CV_WORK: `crates/pipeline/adapters/commonvoice.py --sessions --speaker-list LIST.txt --session-clips 20 --session-slack 0` output
(manifest.tsv, wav/ at the clips' own rate). LIST.txt: bench/livevq/phone_pick.py output (speaker, subset, session, sex, pool).
Per listed speaker: the clips of its listed session in clip-number order, resampled to 16 kHz: take A = the first N_A, take B = the
next ones (up to N_CLIPS in all); WORLD copies (bench/livevq/copies.py) of the first N_WORLD clips of B. A speaker with fewer than
N_A + MIN_B clips is skipped and counted. Writes OUT/manifest.tsv in the vocalotl-livevq order (base unit A then B, then the copies
as units `<speaker>~<variant>` in VARIANTS order) and OUT/wav/. Prints counts only: Common Voice ids stay in the private job."""

import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
N_CLIPS, N_A, MIN_B, N_WORLD = 20, 6, 8, 8
NUM = re.compile(r"_(\d+)$")


def read_list(path):
    out = {}
    for l in open(path, encoding="utf-8"):
        f = l.rstrip("\n").split("\t")
        if len(f) >= 4:
            out[f[0]] = {"session": int(f[2]), "sex": f[3]}
    return out


def session_clips(rows, want):
    """rows: adapter manifest rows (lists of 6 fields). -> {speaker: [row, ...]} of the listed session, in clip-number order."""
    by = {}
    for r in rows:
        s = r[1]
        if s not in want:
            continue
        meta = dict(kv.split("=", 1) for kv in r[5].split(";") if "=" in kv)
        if int(meta.get("session", -1)) != want[s]["session"]:
            continue
        m = NUM.search(r[2])
        if not m:
            raise SystemExit("clip name without a number")
        by.setdefault(s, []).append((int(m.group(1)), r))
    return {s: [r for _, r in sorted(v)] for s, v in by.items()}


def main():
    import numpy as np, soundfile as sf
    from scipy.signal import resample_poly

    sys.path.insert(0, HERE)
    from copies import copies, VARIANTS, FS

    want = read_list(sys.argv[1])
    work, out = sys.argv[2], sys.argv[3]
    rows = [
        l.rstrip("\n").split("\t")
        for l in open(os.path.join(work, "manifest.tsv"), encoding="utf-8")
        if l.strip()
    ]
    os.makedirs(os.path.join(out, "wav"), exist_ok=True)
    counts = {"in_this_dataset": 0, "skipped_few_clips": 0, "speakers": 0, "clips": 0}
    base, world = [], []
    for s, rs in sorted(session_clips(rows, want).items()):
        counts["in_this_dataset"] += 1
        rs = rs[:N_CLIPS]
        if len(rs) < N_A + MIN_B:
            counts["skipped_few_clips"] += 1
            continue
        counts["speakers"] += 1
        meta = f"sex={want[s]['sex']}"
        for j, r in enumerate(rs):
            x, fs = sf.read(os.path.join(work, r[3]), dtype="float64", always_2d=True)
            x = x.mean(1)
            if fs != FS:
                g = np.gcd(fs, FS)
                x = resample_poly(x, FS // g, fs // g)
            rel = f"wav/{s}_{j:02d}.wav"
            sf.write(os.path.join(out, rel), np.clip(x, -1, 1), FS, subtype="PCM_16")
            base.append(("commonvoice", s, f"{j:02d}", rel, r[4], meta))
            counts["clips"] += 1
            if N_A <= j < N_A + N_WORLD:
                for var, y in copies(x).items():
                    vrel = f"wav/{s}~{var}_{j:02d}.wav"
                    sf.write(os.path.join(out, vrel), y, FS, subtype="PCM_16")
                    world.append(("world", f"{s}~{var}", f"{j:02d}", vrel, r[4], meta))
    world.sort(
        key=lambda r: (r[1].split("~")[0], VARIANTS.index(r[1].split("~")[1]), r[2])
    )
    with open(os.path.join(out, "manifest.tsv"), "w", encoding="utf-8") as f:
        for r in base + world:
            f.write("\t".join(r) + "\n")
    print(json.dumps(counts, sort_keys=True))


if __name__ == "__main__":
    main()
