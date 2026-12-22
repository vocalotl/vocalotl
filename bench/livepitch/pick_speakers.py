"""Speakers of the live pitch smoothing and voicing-gate research (docs/research/prereg-live-pitch-smoothing.md). Standard library only.
   python3 -I bench/livepitch/pick_speakers.py > bench/livepitch/speakers.json   (run from the repo root)
Dev speakers only: LibriSpeech dev-other, M3 dev folds 0-4 of data/splits/m3_speakers.json (never the locked 'test' fold, never
'excluded'), not disputed, and in no locked test list under bench/real/ (*test*.json). Speakers of the M3b fit list are allowed: it
is a dev list, and this research neither fits nor scores the M3 model. Per sex, ordered by
sha256("20261221:livepitch:<speaker>"): the first 4 explore (candidates and parameter search), the next 8 confirm (scored once)."""

import glob, hashlib, json, os

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
used = set()


def walk(x):
    if isinstance(x, dict):
        for k, v in x.items():
            used.add(str(k))
            walk(v)
    elif isinstance(x, list):
        for v in x:
            walk(v)
    elif isinstance(x, (str, int)):
        used.add(str(x))


for f in sorted(glob.glob(os.path.join(REPO, "bench/real/*test*.json"))):
    walk(json.load(open(f)))
spk = json.load(open(os.path.join(REPO, "data/splits/m3_speakers.json")))["speakers"]
out = {
    "rule": __doc__.split("\n", 2)[2].strip(),
    "subset": "dev-other",
    "explore": {},
    "confirm": {},
    "sex": {},
}
for sex in ("F", "M"):
    el = [
        r["speaker"]
        for r in spk
        if r["corpus"] == "librispeech"
        and r["subset"] == "dev-other"
        and r["label"] == sex
        and r["fold"] in (0, 1, 2, 3, 4)
        and not r.get("disputed")
        and r["speaker"] not in used
    ]
    el.sort(
        key=lambda s: hashlib.sha256(f"20261221:livepitch:{s}".encode()).hexdigest()
    )
    out["explore"][sex] = el[:4]
    out["confirm"][sex] = el[4:12]
    for s in el[:12]:
        out["sex"][s] = sex
print(json.dumps(out, indent=1))
