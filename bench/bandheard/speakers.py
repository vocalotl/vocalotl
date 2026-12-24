"""Speakers of the narrow-band Heard as study (docs/research/prereg-band-heard.md). Reads no audio.

    python3 -I bench/bandheard/speakers.py > bench/bandheard/speakers.json

Development folds (0-4) of data/splits/m3_speakers.json, never named in a locked list (bench/real/lists.py), not in
data/validation/exclusions.json. VCTK: all of bench/recfx/speakers.json. LibriSpeech: every such speaker of dev-clean, dev-other,
test-clean and test-other, and 40 per label of train-clean-360 in the order of sha256("20261223:bandheard:<speaker>").
"more" (Amendment 1): the next 120 female and 60 male speakers of train-clean-360 in the same order.
"part2": the female speakers of train-clean-360 that are left, all of them."""

import hashlib, json, os, sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
sys.path.insert(0, os.path.join(ROOT, "bench", "real"))
import lists  # noqa: E402

SMALL = ("dev-clean", "dev-other", "test-clean", "test-other")
BIG, PER_LABEL = "train-clean-360", 40
MORE = {"F": 120, "M": 60}


def load(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return json.load(f)


def main():
    lock = lists.locked_ids()
    out = load("data/validation/exclusions.json")["speakers"]
    ok = {}
    for s in load("data/splits/m3_speakers.json")["speakers"]:
        key = f"{s['corpus']}/{s['speaker']}"
        if (
            str(s["fold"]) in "01234"
            and str(s["speaker"]) not in lock
            and key not in out
            and s["label"] in ("F", "M")
        ):
            ok[key] = s
    vctk = load("bench/recfx/speakers.json")["vctk"]
    res = {
        "vctk": {
            s: ok[f"vctk/{s}"]["label"]
            for s in sorted(vctk["explore"] + vctk["confirm"])
            if f"vctk/{s}" in ok
        },
        "librispeech": {},
        "more": {},
        "part2": {},
    }
    lib = [s for s in ok.values() if s["corpus"] == "librispeech"]
    order = lambda s: hashlib.sha256(
        f"20261223:bandheard:{s['speaker']}".encode()
    ).hexdigest()
    pick = [s for s in lib if s["subset"] in SMALL]
    for label in "FM":
        big = [s for s in lib if s["subset"] == BIG and s["label"] == label]
        big.sort(key=order)
        pick += big[:PER_LABEL]
        for s in big[PER_LABEL : PER_LABEL + MORE[label]]:
            res["more"][s["speaker"]] = label
        if label == "F":
            for s in big[PER_LABEL + MORE[label] :]:
                res["part2"][s["speaker"]] = label
    for s in sorted(pick, key=lambda s: (s["subset"], int(s["speaker"]))):
        res["librispeech"].setdefault(s["subset"], {})[s["speaker"]] = s["label"]
    print(json.dumps(res, indent=1, sort_keys=True))


if __name__ == "__main__":
    main()
