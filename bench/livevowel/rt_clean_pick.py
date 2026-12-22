"""LibriSpeech speakers of the clean check of the live resonance retraining study (docs/research/prereg-live-vowels-2.md). Standard library only.
   python3 -I bench/livevowel/rt_clean_pick.py > bench/livevowel/clean_speakers2.json   (from the repo root)
train-clean-360, M3 dev folds 0-4 (data/splits/m3_speakers.json), not touched or disputed, in no locked list (bench/real/lists.py) and in no
JSON of a live study (the folders STUDIES; the multi-day voice-quality study, which holds most of the pool, is not one). Per sex ordered by
sha256("20261222:livereso2:clean:<speaker>"): the first 10 explore, the next 30 confirm."""

import glob, hashlib, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.join(HERE, "../..")
sys.path.insert(0, os.path.join(REPO, "bench/real"))
import lists  # noqa: E402

STUDIES = ("live", "held", "livebreath", "livepitch", "livetrack", "livevowel", "livevq")
OUT = "clean_speakers2.json"


def used_ids():
    used = lists.locked_ids()
    for d in STUDIES:
        for f in glob.glob(os.path.join(REPO, "bench", d, "**/*.json"), recursive=True):
            if os.path.basename(f) != OUT:
                used |= set(re.findall(r"\b\d+\b", open(f, encoding="utf-8").read()))
    return used


def pick(speakers, used):
    out = {"rule": __doc__.split("\n", 2)[2].strip(), "explore": {}, "confirm": {}, "sex": {}, "pool": {}}
    for sx in ("F", "M"):
        el = [r["speaker"] for r in speakers if r["corpus"] == "librispeech" and r["subset"] == "train-clean-360" and r["label"] == sx
              and str(r["fold"]) in ("0", "1", "2", "3", "4") and not r.get("touched") and not r.get("disputed") and r["speaker"] not in used]
        el.sort(key=lambda s: hashlib.sha256(f"20261222:livereso2:clean:{s}".encode()).hexdigest())
        out["pool"][sx] = len(el)
        out["explore"][sx], out["confirm"][sx] = el[:10], el[10:40]
        for s in el[:40]:
            out["sex"][s] = sx
    return out


if __name__ == "__main__":
    print(json.dumps(pick(json.load(open(os.path.join(REPO, "data/splits/m3_speakers.json")))["speakers"], used_ids()), indent=1))
