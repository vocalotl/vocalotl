"""Evidence category per check and measure (the mapping of docs/research/prereg-recording-problems.md) and agreement with
docs/design/bad-recordings.md (commit a9280bd). python3 -I checks.py SCORE.md.json"""

import json, math, sys

MEAS = ["pitch", "upper", "res", "weight", "breath"]
SHORT = {
    "pitch": "pitch",
    "upper": "upper",
    "res": "resonance",
    "weight": "weight",
    "breath": "breathiness",
}
ALL = dict.fromkeys(MEAS)
# check -> (mildest flagged cell key, escalation condition keys in order, bad-recordings.md outcome per measure)
CHECKS = [
    (
        "Too quiet (< -60 dBFS)",
        "quiet_65",
        ["quiet_65", "quiet_70"],
        {m: "fatal" for m in MEAS},
    ),
    (
        "Clipping (> 0.05%)",
        "clip_0.002",
        ["clip_0.002", "clip_0.01", "clip_0.03"],
        {m: "caveat" for m in MEAS},
    ),
    (
        "Sound cut off (gate)",
        "gate_25",
        ["gate_25", "gate_20", "gate_15"],
        {m: "caveat" for m in MEAS},
    ),
    ("Noise-reduction fade", "fade_30", ["fade_30"], {m: "caveat" for m in MEAS}),
    (
        "Automatic gain",
        "agc_6",
        ["agc_6", "agc_12", "agc_20"],
        {
            "pitch": "note",
            "upper": "note",
            "res": "note",
            "weight": "caveat",
            "breath": "caveat",
        },
    ),
    (
        "Browser processing on",
        "webrtc_ns2_agc",
        ["webrtc_ns2_agc", "webrtc_ns4"],
        {m: "caveat" for m in MEAS},
    ),
    (
        "Voice Isolation (stand-in)",
        "vi_100",
        ["vi_100", "vi_100_pf", "vi_100_snr15"],
        {m: "fatal" for m in MEAS},
    ),
    (
        "Band limit (< 8 kHz)",
        "band_7000",
        ["band_7000", "band_5500", "band_4000", "band_3400", "band_3400_hp"],
        {
            "pitch": "note",
            "upper": "note",
            "res": "caveat",
            "weight": "caveat",
            "breath": "caveat",
        },
    ),
    ("No SNR (no pauses)", "nopause", ["nopause"], {m: "caveat" for m in MEAS}),
    (
        "Vowels used < 20",
        "tokbin < 20",
        ["tokbin < 20"],
        {
            "pitch": "note",
            "upper": "note",
            "res": "caveat",
            "weight": "note",
            "breath": "note",
        },
    ),
    ("SNR 15-20 dB", "snrbin 15-20", ["snrbin 15-20"], {m: "note" for m in MEAS}),
    (
        "SNR < 15 dB",
        "snrbin 10-15",
        ["snrbin 10-15", "snrbin < 10"],
        {m: "fatal" for m in MEAS},
    ),
]
RANK = {"note": 0, "caveat": 1, "fatal": 2}


def label(k):
    for a, b in (
        ("quiet_70", "-70 dBFS"),
        ("band_3400_hp", "300-3400 Hz"),
        ("band_3400", "3.4 kHz"),
        ("band_4000", "4 kHz"),
        ("band_5500", "5.5 kHz"),
        ("snrbin < 10", "SNR < 10"),
        ("clip_0.03", "3%"),
        ("clip_0.01", "1%"),
    ):
        if k == a:
            return b
    return k


def main():
    cells = json.load(open(sys.argv[1]))["cells"]
    out = [
        "| Check | "
        + " | ".join(SHORT[m] for m in MEAS)
        + " | bad-recordings.md | Agrees for | Evidence milder for | Evidence stricter for |",
        "|---" * (len(MEAS) + 5) + "|",
    ]
    for name, key, esc, doc in CHECKS:
        row, agree, milder, stricter = [], [], [], []
        for m in MEAS:
            c = cells.get(f"{key}|{m}")
            if not c or c["n"] == 0:
                row.append(
                    f"not measured ({c['lost']}/{c['n_ref']} lost)" if c else "-"
                )
                agree.append(SHORT[m] + " (n/a)")
                continue
            cat = c["cat"]
            s = f"{cat} ({c['p95']:.2f})"
            first = next(
                (e for e in esc if cells.get(f"{e}|{m}", {}).get("cat") == "fatal"),
                None,
            )
            if first and first != key:
                s += f"; fatal from {label(first)}"
            row.append(s)
            (
                agree
                if cat == doc[m]
                else milder
                if RANK[cat] < RANK[doc[m]]
                else stricter
            ).append(SHORT[m])
        docs = sorted(set(doc.values()), key=lambda x: -RANK[x])
        dtxt = (
            doc[MEAS[0]]
            if len(docs) == 1
            else "; ".join(
                f"{d}: " + ", ".join(SHORT[m] for m in MEAS if doc[m] == d)
                for d in docs
            )
        )
        j = lambda v: ", ".join(v) or "-"
        out.append(
            f"| {name} | "
            + " | ".join(row)
            + f" | {dtxt} | {j(agree)} | {j(milder)} | {j(stricter)} |"
        )
    print("\n".join(out))


if __name__ == "__main__":
    main()
