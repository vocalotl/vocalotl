"""Speakers of the live passage tracking research (docs/research/prereg-live-passage-tracking.md). usage: python3 -I pick_speakers.py > speakers.json
VCTK 0.92 dev speakers (data/splits/m3_speakers.json, folds 0-4) that are in no locked list under bench/real/ (test_list.json, test_list_v2.json,
m3b_test_list_v3.json). Per sex, ordered by sha256("20261221:livetrack:<speaker>"): the first 8 explore (tuning), the rest confirm (scored once)."""

import hashlib, json, os

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
sp = json.load(open(f"{R}/data/splits/m3_speakers.json"))["speakers"]
vctk = {
    s["speaker"]: s["label"]
    for s in sp
    if s["corpus"] == "vctk" and s["fold"] not in ("test", "excluded")
}
locked = set()
for f in ("test_list.json", "test_list_v2.json", "m3b_test_list_v3.json"):
    locked |= set(json.load(open(f"{R}/bench/real/{f}")).get("vctk", {}))
free = sorted(s for s in vctk if s not in locked)
key = lambda s: hashlib.sha256(f"20261221:livetrack:{s}".encode()).hexdigest()
out = {
    "rule": __doc__.split("\n", 2)[2].strip(),
    "n_dev": len(vctk),
    "n_locked_excluded": len(set(vctk) & locked),
    "explore": [],
    "confirm": [],
    "sex": {},
}
for sex in ("F", "M"):
    ss = sorted((s for s in free if vctk[s] == sex), key=key)
    out["explore"] += ss[:8]
    out["confirm"] += ss[8:]
    out["sex"].update({s: sex for s in ss})
out["explore"].sort()
out["confirm"].sort()
print(json.dumps(out, indent=1))
