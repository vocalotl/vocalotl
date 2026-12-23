"""Same voice under two Common Voice ids: the private confirm list of the whole-vowel study against its training and explore speakers.
   python3 -I bench/livevowel/w3_groups.py CONFIRM.txt TRAIN.txt [DROPPED.txt]
CONFIRM: lv3_speakers.txt; TRAIN: livereso2_speakers_v2.txt (its `train` rows trained the labeller, its `check` rows are the explore speakers; the
other rows were scored in an earlier live study). The groups are data/validation/groups_commonvoice.json (ECAPA cosine >= 0.758). Prints counts
only, never one under 10. Writes the confirm speakers who share a voice with any of them, one id per line, to DROPPED."""

import json, os, sys

VAL = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../data/validation")


def matches(confirm, others, groups):
    """Confirm speakers in a group with another id of `others`, or listed there themselves."""
    of = {s: k for k, g in enumerate(groups) for s in g}
    used = {of[s] for s in others if s in of}
    return {s for s in confirm if s in others or of.get(s, -1) in used}


def few(n):
    return "none" if n == 0 else "fewer than 10" if n < 10 else str(n)


def main(a):
    rows = [
        [l.rstrip("\n").split("\t") for l in open(p, encoding="utf-8")] for p in a[:2]
    ]
    bare = lambda s: s.split("/")[-1]
    confirm = {bare(f[0]) for f in rows[0] if f[5] == "confirm"}
    split = {}
    for f in rows[1]:
        split.setdefault(f[5], set()).add(bare(f[0]))
    d = json.load(open(f"{VAL}/groups_commonvoice.json"))
    groups = [[bare(s) for s in g] for g in d["groups"]]
    seen = json.load(open(f"{VAL}/results/cv_validation.json"))["dataset_of_speaker"]
    seen = {bare(s) for s in seen}
    print("confirm", len(confirm), "compared by voice:", few(len(confirm & seen)))
    drop = set()
    for k, v in sorted(split.items()):
        m = matches(confirm, v, groups)
        print(
            f"{k}: {few(len(v))}, compared {few(len(v & seen))}; same voice:",
            few(len(m)),
        )
        drop |= m if k in ("train", "check") else set()
    twins = {s for s in confirm if matches({s}, confirm - {s}, groups)}
    print("two confirm ids of one voice:", few(len(twins)))
    print("to drop:", few(len(drop)))
    if len(a) > 2:
        with open(a[2], "w") as f:
            f.writelines(sorted(s + "\n" for s in drop))


if __name__ == "__main__":
    main(sys.argv[1:])
