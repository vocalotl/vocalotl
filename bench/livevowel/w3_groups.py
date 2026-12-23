"""Same voice under two Common Voice ids: the private confirm list of the whole-vowel study against its training and explore speakers.
   python3 -I bench/livevowel/w3_groups.py CONFIRM.txt TRAIN.txt PRIVATE_DIR
CONFIRM: lv3_speakers.txt; TRAIN: livereso2_speakers_v2.txt (its `train` rows trained the labeller, its `check` rows are the explore speakers; the
other rows were scored in an earlier live study). PRIVATE_DIR holds groups_commonvoice.json (ECAPA cosine >= 0.758) and cv_validation.json,
files of the private repository vocalotl/vocalotl-data that must never be in this one (data/validation/README.md). Prints counts
only, never one under 10. A confirm speaker who shares a voice with a training or explore speaker would have to be dropped before the freeze."""

import json, os, sys

PRIVATE = ("groups_commonvoice.json", "cv_validation.json")


def matches(confirm, others, groups):
    """Confirm speakers in a group with another id of `others`, or listed there themselves."""
    of = {s: k for k, g in enumerate(groups) for s in g}
    used = {of[s] for s in others if s in of}
    return {s for s in confirm if s in others or of.get(s, -1) in used}


def few(n):
    return "none" if n == 0 else "fewer than 10" if n < 10 else str(n)


def private(folder):
    """The two private files, or an error that names the missing one."""
    out = []
    for name in PRIVATE:
        p = os.path.join(folder, name)
        if not os.path.isfile(p):
            raise FileNotFoundError(f"{name} is private: fetch it from vocalotl-data")
        with open(p, encoding="utf-8") as f:
            out.append(json.load(f))
    return out


def main(a):
    if len(a) != 3:
        sys.exit(__doc__)
    d, v = private(a[2])
    rows = [
        [l.rstrip("\n").split("\t") for l in open(p, encoding="utf-8")] for p in a[:2]
    ]
    bare = lambda s: s.split("/")[-1]
    confirm = {bare(f[0]) for f in rows[0] if f[5] == "confirm"}
    split = {}
    for f in rows[1]:
        split.setdefault(f[5], set()).add(bare(f[0]))
    groups = [[bare(s) for s in g] for g in d["groups"]]
    seen = {bare(s) for s in v["dataset_of_speaker"]}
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


if __name__ == "__main__":
    main(sys.argv[1:])
