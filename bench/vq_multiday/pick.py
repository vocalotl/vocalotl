"""Speakers and chapters for the multi-day noise bands (docs/research/prereg-vq-multiday.md). Standard library only.

    python3 -I pick.py CHAPTERS.TXT SPLITS.json REPO_ROOT OUT.json

CHAPTERS.TXT: the OpenSLR LibriSpeech release file (raw-metadata.tar.gz or any subset tarball). Eligible speakers: LibriSpeech
train-clean-360 or train-other-500 speakers in M3 dev folds 0-4 of SPLITS (data/splits/m3_speakers.json; not "test", not
"excluded"), not named in any JSON list under bench/real/, in bench/live/speakers.json, bench/m3/test4_base_voices.json or
data/validation/exclusions.json (any quoted number in those files counts as a speaker id: conservative), with at least 2 chapters
in their subset. Chapters in ascending LibriVox chapter id. Reads no audio and no measured value."""

import glob, hashlib, json, os, re, sys

SUBSETS = ("train-clean-360", "train-other-500")


def chapters(path):
    out = []
    for l in open(path, encoding="utf-8"):
        if l.startswith(";"):
            continue
        p = [x.strip() for x in l.split("|")]
        if len(p) >= 6:
            out.append(
                {
                    "chapter": p[0],
                    "reader": p[1],
                    "minutes": float(p[2]),
                    "subset": p[3],
                    "project": p[4],
                }
            )
    return out


def excluded(root):
    files = sorted(glob.glob(os.path.join(root, "bench/real/*.json"))) + [
        os.path.join(root, f)
        for f in (
            "bench/live/speakers.json",
            "bench/m3/test4_base_voices.json",
            "data/validation/exclusions.json",
        )
    ]
    ids = set()
    for f in files:
        ids |= set(re.findall(r'"(\d+)"', open(f, encoding="utf-8").read()))
        ids |= set(re.findall(r"librispeech/(\d+)", open(f, encoding="utf-8").read()))
    return ids, [os.path.relpath(f, root) for f in files]


def pick(chs, splits, excl):
    el = {
        s["speaker"]: s
        for s in splits["speakers"]
        if s["corpus"] == "librispeech"
        and s["subset"] in SUBSETS
        and str(s["fold"]) not in ("test", "excluded")
        and s["speaker"] not in excl
    }
    by = {}
    for c in chs:
        s = el.get(c["reader"])
        if s and c["subset"] == s["subset"]:
            by.setdefault(c["reader"], []).append(c)
    out = {}
    for spk in sorted(by, key=int):
        cs = sorted(by[spk], key=lambda c: int(c["chapter"]))
        if len(cs) < 2:
            continue
        out[spk] = {
            "sex": el[spk]["label"],
            "subset": el[spk]["subset"],
            "chapters": [c["chapter"] for c in cs],
            "project": {c["chapter"]: c["project"] for c in cs},
        }
    return out


def main():
    chs_path, split_path, root, out = sys.argv[1:5]
    excl, files = excluded(root)
    spk = pick(chapters(chs_path), json.load(open(split_path)), excl)
    sha = lambda p: hashlib.sha256(open(p, "rb").read()).hexdigest()
    n = {}
    for s in spk.values():
        k = f"{s['subset']} {s['sex']} {'4+' if len(s['chapters']) >= 4 else len(s['chapters'])}"
        n[k] = n.get(k, 0) + 1
    json.dump(
        {
            "rule": __doc__.split("\n\n")[2].replace("\n", " "),
            "chapters_txt_sha256": sha(chs_path),
            "splits_sha256": sha(split_path),
            "excluded_from": files,
            "counts": dict(sorted(n.items())),
            "speakers": spk,
        },
        open(out, "w"),
        indent=0,
        sort_keys=False,
    )
    print(json.dumps(dict(sorted(n.items()))))


if __name__ == "__main__":
    main()
