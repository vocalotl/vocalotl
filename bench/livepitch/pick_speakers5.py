"""Speakers of round 5 of the live pitch line (docs/research/prereg-live-pitch-round5.md).
   python3 -I bench/livepitch/pick_speakers5.py > bench/livepitch/speakers5.json   (run from the repo root; standard library only)
Fresh dev speakers, as round 4 (pick_speakers4.py): LibriSpeech train-clean-360 and train-other-500, pooled, M3 dev folds 0-4 of
data/splits/m3_speakers.json (never the locked 'test' fold, never 'excluded'), not touched or disputed, not named in any JSON file
anywhere under bench/ (every speaker list of every study, including rounds 1-4's bench/livepitch/speakers*.json, every locked list
under bench/real/, every result file) or data/validation/exclusions*.json (any number in those files counts as a speaker id), and not
in bench/real/lists.py's locked ids. Per sex, ordered by sha256("20261222:livepitch5:<speaker>"): the first 5 explore, the next 10
confirm."""

import glob, hashlib, json, os, re, sys

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
sys.path.insert(0, os.path.join(REPO, "bench/real"))
import lists  # noqa: E402

files = sorted(glob.glob(os.path.join(REPO, "bench/**/*.json"), recursive=True))
files += sorted(glob.glob(os.path.join(REPO, "data/validation/exclusions*.json")))
files = [f for f in files if not f.endswith("bench/livepitch/speakers5.json")]
used = set()
for f in files:
    used |= set(re.findall(r"\b(\d+)\b", open(f, encoding="utf-8").read()))
used |= lists.locked_ids()
spk = json.load(open(os.path.join(REPO, "data/splits/m3_speakers.json")))["speakers"]
out = {
    "rule": __doc__.split("\n", 2)[2].strip(),
    "subsets": {},
    "excludedFiles": len(files),
    "explore": {},
    "confirm": {},
    "sex": {},
}
sub = {r["speaker"]: r["subset"] for r in spk if r["corpus"] == "librispeech"}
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
        key=lambda s: hashlib.sha256(f"20261222:livepitch5:{s}".encode()).hexdigest()
    )
    out["eligible_" + sex] = len(el)
    assert len(el) >= 15, (sex, len(el))
    out["explore"][sex] = el[:5]
    out["confirm"][sex] = el[5:15]
    for s in el[:15]:
        out["sex"][s] = sex
        out["subsets"][s] = sub[s]
# check: no chosen speaker is named in any of the files above or in a locked list
for f in files:
    assert not set(out["sex"]) & set(
        re.findall(r"\b(\d+)\b", open(f, encoding="utf-8").read())
    ), f
assert not set(out["sex"]) & lists.locked_ids()
print(json.dumps(out, indent=1))
