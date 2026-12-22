"""Pools the shards of a round-2 run (docs/research/prereg-live-tracking-round2.md) and writes the truth subsets that are scored.
usage: python3 -I pool2.py PARTS_DIR ROUND2.json SET OUT_DIR
OUT_DIR/live.tsv (all shards), truth_decision.json (explore: every take; confirm: LibriTTS + SAA English L1, the registered decision set),
truth_vctk.json, truth_libritts.json, truth_saa_l1.json, truth_saa_l2.json (per source, descriptive; empty sources are not written)."""

import glob, gzip, json, os, sys


def main():
    parts, r2, sel, out = sys.argv[1:5]
    r2 = json.load(open(r2))
    os.makedirs(out, exist_ok=True)
    t = {}
    for f in sorted(glob.glob(f"{parts}/*/truth.json")):
        t.update(json.load(open(f)))
    with open(f"{out}/live.tsv", "w") as o:
        for f in sorted(glob.glob(f"{parts}/*/live.tsv.gz")):
            o.write(gzip.open(f, "rt").read())
    l2 = set(r2["saa"]["confirm_l2"])
    src = lambda k: (
        "vctk"
        if k.split("|")[1] in ("stella", "rainbow", "rainbow_rest")
        else "libritts"
        if k.split("|")[1] == "libritts"
        else "saa_l2"
        if k.split("|")[0] in l2
        else "saa_l1"
    )
    subsets = {}
    for k, v in t.items():
        subsets.setdefault(src(k), {})[k] = v
    for s, d in subsets.items():
        json.dump(d, open(f"{out}/truth_{s}.json", "w"))
    dec = {
        k: v
        for k, v in t.items()
        if sel == "explore" or src(k) in ("libritts", "saa_l1")
    }
    json.dump(dec, open(f"{out}/truth_decision.json", "w"))
    print(
        "takes",
        len(t),
        {s: len(d) for s, d in sorted(subsets.items())},
        "decision",
        len(dec),
    )


if __name__ == "__main__":
    main()
