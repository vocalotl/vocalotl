"""Speakers of the second band check test (docs/research/prereg-band-check-2.md): none was used to choose the rule or in its first test.

    python3 -I speakers2.py libri > speakers2.json
    python3 -I speakers2.py cv TABLE OLD_LIST DROP_CLIENTS OUT.txt     # private job only; prints counts in tens

Development speakers with a label, in no locked list, not excluded, in the order of sha256("20261224:bandcheck2:<speaker>"), PER_LABEL
each. LibriSpeech: train-other-500. Common Voice: folds 0 to 3, one sitting of at least 12 clips."""

import collections, hashlib, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
sys.path[:0] = [
    os.path.join(ROOT, "bench", "real"),
    os.path.join(ROOT, "crates", "pipeline", "tools"),
]
PER_LABEL, PARTS, CLIPS = 250, 4, 12


def load(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return json.load(f)


def order(s):
    return hashlib.sha256(f"20261224:bandcheck2:{s['speaker']}".encode()).hexdigest()


def first(ok):
    return [
        s
        for g in "FM"
        for s in sorted((s for s in ok if s["label"] == g), key=order)[:PER_LABEL]
    ]


def libri():
    import lists

    lock = lists.locked_ids()
    out = load("data/validation/exclusions.json")["speakers"]
    old = load("bench/bandheard/speakers.json")
    used = {*old["more"], *old["part2"]}.union(*old["librispeech"].values())
    ok = [
        s
        for s in load("data/splits/m3_speakers.json")["speakers"]
        if s["corpus"] == "librispeech"
        and s["subset"] == "train-other-500"
        and str(s["fold"]) in "01234"
        and s["speaker"] not in used | set(lock)
        and f"librispeech/{s['speaker']}" not in out
    ]
    res = {f"fresh{k}": {} for k in range(PARTS)}
    for i, s in enumerate(first(ok)):
        res[f"fresh{i % PARTS}"][s["speaker"]] = s["label"]
    print(json.dumps(res, indent=1, sort_keys=True))


def cv(table, old, drop, out):
    import cv_session_lists as L

    t = L.read_table(table)
    no = {l.split()[0] for l in open(old) if l.strip()}
    no |= set(json.load(open(drop))["sids"])
    no |= {
        k.split("/", 1)[-1]
        for k in load("data/validation/exclusions_commonvoice.json")["speakers"]
    }
    no |= set(load("bench/real/m3b_test_list_v3_commonvoice.json")["sex"])
    ok = []
    for s in load("data/splits/m3_speakers_commonvoice.json")["speakers"]:
        if (
            str(s["fold"]) not in L.DEV_FOLDS
            or s["speaker"] in no
            or s["label"] not in ("F", "M")
        ):
            continue
        own = [
            v
            for d, v in t.get(s["speaker"], {}).items()
            if d.endswith("-" + s["subset"])
        ]
        if len(own) == 1 and max(own[0]) >= CLIPS:
            ok.append(s)
    pick = first(ok)
    with open(out, "w") as f:
        f.writelines(sorted(f"{s['speaker']}\t{s['subset']}\n" for s in pick))
    n = lambda l: dict(collections.Counter(s["label"] for s in l))
    tens = lambda c: {k: v // 10 * 10 for k, v in sorted(c.items())}
    print("eligible", tens(n(ok)), "picked", tens(n(pick)))


if __name__ == "__main__":
    libri() if sys.argv[1] == "libri" else cv(*sys.argv[2:6])
