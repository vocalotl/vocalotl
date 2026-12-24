"""How often background noise moves the median pitch by a semitone (docs/research/pitch-in-noise.md). Public takes only.

    python3 -I pitch_noise.py OUT.md ROWS.jsonl [ROWS.jsonl ...]        # rows of measure.mjs, versions of noisy.py and babble.py

A take counts if it has at least 20 dB without the added noise. Its noisy versions are sorted by the level the app measures."""

import json, os, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import score as S  # noqa: E402

KINDS = ["white", "pink", "talk", "cafeteria", "four voices", "one voice"]
RANGES = {
    "15 to 20 dB": (15, 20),
    "11 to 15 dB": (11, 15),
}  # under 11 dB the app saves no take
MOVED, LEAST = 1.0, 50


def cells(rows, label):
    """{(kind, range, sex): [(change of the median pitch in semitones, person)]}"""
    full = {
        (r["corpus"], r["speaker"], r["length"]): r
        for r in rows
        if r["variant"] == S.FULL and not r["fatal"] and (r["snr"] or 0) >= 20
    }
    out = {}
    for r in rows:
        kind = r["variant"].rsplit(" ", 1)[0]
        f = full.get((r["corpus"], r["speaker"], r["length"]))
        if r["corpus"] == "cv" or kind not in KINDS or not f or r["fatal"]:
            continue
        a, b = r["values"]["f0_med"], f["values"]["f0_med"]
        for name, (lo, hi) in RANGES.items():
            if None not in (a, b, r["snr"]) and lo <= r["snr"] < hi:
                g = label[(S.CORPUS[r["corpus"]], r["speaker"])]
                out.setdefault((kind, name, g), []).append((a - b, r["speaker"]))
    return out


def line(d):
    """Takes and people in tens, the share that moved by a semitone, and the change 95 % of the takes stay within."""
    n, k = len(d), sum(abs(x) >= MOVED for x, _ in d)
    people = len({s for _, s in d})
    if n < LEAST:
        return "too few | – | –"
    under = k < S.SMALL  # no count under 10 is printed, nor can it be worked out
    share = (
        f"under {np.ceil(100 * S.SMALL / n):.0f} %" if under else f"{100 * k / n:.0f} %"
    )
    p95 = np.percentile([abs(x) for x, _ in d], 95)
    return f"{n // 10 * 10} of {people // 10 * 10} people | {share} | {p95:.1f}"


def main():
    rows = [json.loads(l) for f in sys.argv[2:] for l in open(f) if l.strip()]
    c = cells(rows, S.labels())
    md = [
        "| Noise | Measured level | Sex | Takes | Median pitch off by 1 semitone or more | 95 % of takes within (semitones) |",
        "|" + "---|" * 6,
    ]
    for kind in KINDS:
        for name in RANGES:
            for g in "FM":
                if any(k[0] == kind for k in c):
                    sex = {"F": "female", "M": "male"}[g]
                    md.append(
                        f"| {kind} | {name} | {sex} | {line(c.get((kind, name, g), []))} |"
                    )
    with open(sys.argv[1], "w") as f:
        f.write("\n".join(md) + "\n")


if __name__ == "__main__":
    main()
