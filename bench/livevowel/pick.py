"""Speakers of the live vowel research (docs/research/prereg-live-vowels.md). Standard library only.
   python3 -I bench/livevowel/pick.py SPEAKERS.TXT > bench/livevowel/speakers.json   (run from the repo root)
SPEAKERS.TXT: LibriSpeech's speaker table (sha256 pinned below). Two sets, both checked against every id in any JSON under bench/
(every locked list under bench/real/, the M3b fit, earlier live, held-vowel and live-tracking lists) and against data/splits/m3_speakers.json:
- stage A (vowel labels): train-clean-100 speakers held out from the labeller's training. Per sex ordered by
  sha256("20261221:livevowel:A:<speaker>"): first 10 explore, next 10 confirm. The trainer reads this file and skips all 40.
- stage B (live resonance): LibriSpeech train-clean-360, M3 dev folds 0-4, not touched or disputed, in no list under bench/. Per sex ordered
  by sha256("20261221:livevowel:B:<speaker>"): first 10 explore (calibration, threshold), next 30 confirm (scored once)."""

import glob, hashlib, json, os, sys

REPO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../..")
SHA = "3350f093382f8baa1d589c9f5a5cee8ec3705e656f521d6eafbaa31a5fcd8f76"
raw = open(sys.argv[1], "rb").read()
assert hashlib.sha256(raw).hexdigest() == SHA, "SPEAKERS.TXT changed"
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


for f in sorted(glob.glob(os.path.join(REPO, "bench/**/*.json"), recursive=True)):
    if os.path.abspath(f).startswith(os.path.abspath(os.path.dirname(__file__))):
        continue
    walk(json.load(open(f)))
m3 = json.load(open(os.path.join(REPO, "data/splits/m3_speakers.json")))["speakers"]
in_m3 = {r["speaker"] for r in m3 if r["corpus"] == "librispeech"}
t100 = {}
for line in raw.decode().splitlines():
    if line.startswith(";") or "|" not in line:
        continue
    f = [v.strip() for v in line.split("|")]
    if f[2] == "train-clean-100":
        t100[f[0]] = f[1]
out = {
    "rule": __doc__.split("\n", 2)[2].strip(),
    "A": {"subset": "train-clean-100", "explore": {}, "confirm": {}},
    "B": {"subset": "train-clean-360", "explore": {}, "confirm": {}},
    "sex": {},
}
for sex in ("F", "M"):
    el = sorted(
        (s for s, x in t100.items() if x == sex and s not in used and s not in in_m3),
        key=lambda s: hashlib.sha256(f"20261221:livevowel:A:{s}".encode()).hexdigest(),
    )
    out["A"]["explore"][sex], out["A"]["confirm"][sex] = el[:10], el[10:20]
    for s in el[:20]:
        out["sex"][s] = sex
    el = [
        r["speaker"]
        for r in m3
        if r["corpus"] == "librispeech"
        and r["subset"] == "train-clean-360"
        and r["label"] == sex
        and r["fold"] in (0, 1, 2, 3, 4)
        and not r.get("touched")
        and not r.get("disputed")
        and r["speaker"] not in used
    ]
    el.sort(
        key=lambda s: hashlib.sha256(f"20261221:livevowel:B:{s}".encode()).hexdigest()
    )
    out["B"]["explore"][sex], out["B"]["confirm"][sex] = el[:10], el[10:40]
    for s in el[:40]:
        out["sex"][s] = sex
print(json.dumps(out, indent=1))
