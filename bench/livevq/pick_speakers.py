"""Speakers of the live weight and breathiness research (docs/research/prereg-live-vq.md). Standard library only.
   python3 -I bench/livevq/pick_speakers.py > bench/livevq/speakers.json   (run from the repo root)
Fresh dev speakers: LibriSpeech train-clean-360, M3 dev folds 0-4 of data/splits/m3_speakers.json, not touched or disputed, and not named
in any JSON list under bench/real/ (the M3b fit, every locked test list), bench/live/speakers.json (live resonance),
bench/vq_multiday/speakers.json (multi-day bands), bench/m3/test4_base_voices.json or data/validation/exclusions.json (any number in
those files counts as a speaker id: conservative). Per sex, ordered by sha256("20261221:livevq:<speaker>"): the first 10 explore
(calibration constants), the next 30 confirm (scored once)."""

import glob, hashlib, json, os, re

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
files = sorted(glob.glob(os.path.join(REPO, "bench/real/*.json"))) + [
    os.path.join(REPO, f)
    for f in (
        "bench/live/speakers.json",
        "bench/vq_multiday/speakers.json",
        "bench/m3/test4_base_voices.json",
        "data/validation/exclusions.json",
    )
]
used = set()
for f in files:
    used |= set(re.findall(r"\b(\d+)\b", open(f, encoding="utf-8").read()))
spk = json.load(open(os.path.join(REPO, "data/splits/m3_speakers.json")))["speakers"]
out = {
    "rule": __doc__.split("\n", 2)[2].strip(),
    "subset": "train-clean-360",
    "explore": {},
    "confirm": {},
    "sex": {},
}
for sex in ("F", "M"):
    el = [
        r["speaker"]
        for r in spk
        if r["corpus"] == "librispeech"
        and r["subset"] == "train-clean-360"
        and r["label"] == sex
        and r["fold"] in (0, 1, 2, 3, 4)
        and not r.get("touched")
        and not r.get("disputed")
        and r["speaker"] not in used
    ]
    el.sort(key=lambda s: hashlib.sha256(f"20261221:livevq:{s}".encode()).hexdigest())
    out["explore"][sex] = el[:10]
    out["confirm"][sex] = el[10:40]
    for s in el[:40]:
        out["sex"][s] = sex
print(json.dumps(out, indent=1))
