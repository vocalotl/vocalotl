"""Speakers of part A (octave reference) of docs/research/prereg-live-octave-ref-breath-floor.md.
   python3 -I bench/livepitch/pick_speakers3.py > bench/livepitch/speakers3.json   (run from the repo root; standard library only)
Fresh dev speakers: LibriSpeech train-clean-360 and train-other-500, pooled (no eligible dev-other speaker is left, and only 7 F + 7 M of
train-clean-360 are in no list), M3 dev folds 0-4 of data/splits/m3_speakers.json
(never the locked 'test' fold, never 'excluded'), not touched or disputed, and not named in any JSON file anywhere under bench/ (every
speaker list of every study, every locked test list under bench/real/, every result file) or data/validation/exclusions*.json: any
number in those files counts as a speaker id (conservative). Per sex, ordered by sha256("20261222:liveoctref:<speaker>"): the first 6
explore (part A candidate choice), the next 12 confirm (part A, scored once), the next 12 confirmC (part C, scored once)."""

import glob, hashlib, json, os, re

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
files = sorted(glob.glob(os.path.join(REPO, "bench/**/*.json"), recursive=True))
files += sorted(glob.glob(os.path.join(REPO, "data/validation/exclusions*.json")))
files = [f for f in files if not f.endswith("bench/livepitch/speakers3.json")]
used = set()
for f in files:
    used |= set(re.findall(r"\b(\d+)\b", open(f, encoding="utf-8").read()))
spk = json.load(open(os.path.join(REPO, "data/splits/m3_speakers.json")))["speakers"]
out = {
    "rule": __doc__.split("\n", 2)[2].strip(),
    "subsets": {},
    "excludedFiles": len(files),
    "explore": {},
    "confirm": {},
    "confirmC": {},
    "sex": {},
}
for sex in ("F", "M"):
    el = [
        r["speaker"]
        for r in spk
        if r["corpus"] == "librispeech"
        and r["subset"] in ("train-clean-360", "train-other-500")
        and r["label"] == sex
        and r["fold"] in (0, 1, 2, 3, 4)
        and not r.get("touched")
        and not r.get("disputed")
        and r["speaker"] not in used
    ]
    el.sort(
        key=lambda s: hashlib.sha256(f"20261222:liveoctref:{s}".encode()).hexdigest()
    )
    out["eligible_" + sex] = len(el)
    out["explore"][sex] = el[:6]
    out["confirm"][sex] = el[6:18]
    out["confirmC"][sex] = el[18:30]
    sub = {r["speaker"]: r["subset"] for r in spk if r["corpus"] == "librispeech"}
    for s in el[:30]:
        out["sex"][s] = sex
        out["subsets"][s] = sub[s]
# check: no chosen speaker is named in any of the files above
for f in files:
    assert not set(out["sex"]) & set(
        re.findall(r"\b(\d+)\b", open(f, encoding="utf-8").read())
    ), f
print(json.dumps(out, indent=1))
