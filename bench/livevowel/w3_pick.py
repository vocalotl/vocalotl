"""Speakers of the whole-vowel study (docs/research/prereg-live-vowels-3.md). Standard library only; run from the repo root.
   python3 -I bench/livevowel/w3_pick.py public > bench/livevowel/w3_speakers.json     LibriSpeech, EdAcc, Saarbruecken lists (reads corpus tables online)
   python3 -I bench/livevowel/w3_pick.py cv --table ... (the arguments of rt_pick.py)   the private Common Voice confirm list
Every order is sha256("20261222:w3:<speaker>"); nobody in a locked list (bench/real/lists.py) or a JSON list under bench/ is a confirm speaker.
- clean: explore = stage A's 20 explore speakers (train-clean-100, held out of every training); confirm = 30 + 30 of train-clean-360, M3 dev folds, not
  touched or disputed, in no live study (rt_clean_pick.py `used_ids`, and clean_speakers2.json).
- free: explore = the 20 EdAcc explore speakers of the earlier studies; confirm = every labelled EdAcc speaker those studies did not list.
- held: explore = the first 10 + 10 explore speakers of bench/held; confirm = the 20 + 20 that follow its 200 in its own order, same eligibility.
- train_other: LibriSpeech train-other-500 speakers for training, M3 dev folds, in no list; the first 60 + 60 of the order are left out and
  kept for later studies (`reserved`).
- phone confirm (cv): 30 + 30 Common Voice dev speakers by the pool rule of bench/livevq/phone_pick.py with a session of at least 40 clips, in no
  earlier live study's private list and not in the dev session list."""

import collections, glob, hashlib, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [
    HERE,
    os.path.join(HERE, "../held"),
    os.path.join(HERE, "../real"),
    os.path.join(HERE, "../livevq"),
]


def order(s):
    return hashlib.sha256(f"20261222:w3:{s}".encode()).hexdigest()


def libri(speakers, used, subset, sex):
    el = [
        r["speaker"]
        for r in speakers
        if r["corpus"] == "librispeech"
        and r["subset"] == subset
        and r["label"] == sex
        and str(r["fold"]) in ("0", "1", "2", "3", "4")
        and not r.get("touched")
        and not r.get("disputed")
        and r["speaker"] not in used
    ]
    return sorted(el, key=order)


def public():
    import lists, pick_speakers as H, rt_clean_pick as R, svd

    sp = json.load(open("data/splits/m3_speakers.json"))["speakers"]
    used = R.used_ids() | set(
        re.findall(r"\b\d+\b", open(f"{HERE}/clean_speakers2.json").read())
    )
    a = json.load(open(f"{HERE}/speakers.json"))["A"]["explore"]
    out = {"rule": __doc__.split("\n", 4)[4].strip()}
    out["clean"] = {
        "explore": a,
        "confirm": {sx: libri(sp, used, "train-clean-360", sx)[:30] for sx in "FM"},
    }
    oth = {sx: libri(sp, used, "train-other-500", sx) for sx in "FM"}
    out["train_other"] = {
        "reserved": {sx: v[:60] for sx, v in oth.items()},
        "train": {sx: v[60:] for sx, v in oth.items()},
    }
    # EdAcc
    import pyarrow as pa, pyarrow.parquet as pq, pf_free_pick as F, pf_prep as PR

    gender = {}
    names = sorted(
        x["path"]
        for x in json.load(
            F.common.open_url(
                f"https://huggingface.co/api/datasets/edinburghcstr/edacc/tree/{PR.EDACC_REV}/data"
            )
        )
        if x["path"].endswith(".parquet")
    )
    for p in names:
        t = pq.ParquetFile(
            pa.PythonFile(
                F.common.RangeFile(f"{F.EDACC}/resolve/{PR.EDACC_REV}/{p}"), mode="r"
            )
        ).read(columns=["speaker", "gender"])
        gender.update(zip(t.column(0).to_pylist(), t.column(1).to_pylist()))
    old = json.load(open(f"{HERE}/free_speakers.json"))
    seen = set(old["sex"])
    out["free"] = {
        "explore": old["explore"],
        "confirm": {
            sx: sorted(
                (s for s, g in gender.items() if g == w and s not in seen), key=order
            )
            for sx, w in (("F", "female"), ("M", "male"))
        },
    }
    # held vowels: the eligibility of bench/held/pick_speakers.py, after its 200
    rows, z = svd.metadata(), svd.open_zip()
    have = set(z.namelist())
    sess = {n.split("/")[0] for n in have}
    path = {
        r["SprecherID"] for r in rows if r["AufnahmeTyp"] == "p" or r["Pathologien"]
    }
    by = collections.defaultdict(list)
    for r in rows:
        if (
            r["AufnahmeTyp"] == "n"
            and not r["Pathologien"]
            and r["AufnahmeID"] in sess
            and r["SprecherID"] not in path
        ):
            by[r["SprecherID"]].append(r)
    h = json.load(open(f"{HERE}/../held/speakers.json"))
    cand = {"F": [], "M": []}
    base = {n.split("/")[-1] for n in have}
    for s, rs in by.items():
        r = min(rs, key=lambda r: (r["AufnahmeDatum"], int(r["AufnahmeID"])))
        if (
            18 <= H.age(r) <= 65
            and s not in h["sex"]
            and all(f"{r['AufnahmeID']}-{k}.nsp" in base for k in H.NEED)
        ):
            cand["F" if r["Geschlecht"] == "w" else "M"].append((s, r["AufnahmeID"]))
    key = lambda c: hashlib.sha256(f"20261221:held:{c[0]}".encode()).hexdigest()
    pair = lambda s: [s, h["session"][s]]
    out["held"] = {
        "explore": {sx: [pair(s) for s in h["explore"][sx][:10]] for sx in "FM"},
        "confirm": {
            sx: [list(c) for c in sorted(cand[sx], key=key)[:20]] for sx in "FM"
        },
    }
    bad = lists.locked_ids()
    for sx in "FM":
        for v in (
            out["clean"]["confirm"][sx],
            out["train_other"]["train"][sx],
            out["train_other"]["reserved"][sx],
            out["free"]["confirm"][sx],
        ):
            assert not set(v) & bad
    print(json.dumps(out, indent=1))


def cv(argv):
    import phone_pick as P, rt_pick as R

    def pick(splits, table, dev, locked, excluded):
        rows, _ = P.pick(
            splits, table, dev, locked, excluded, per_sex=10**9, min_clips=40
        )
        out, counts = [], {}
        for sx in ("F", "M"):
            el = sorted(
                (r for r in rows if r[3] == sx and r[4] == 1), key=lambda r: order(r[0])
            )
            counts[f"{sx}/pool"] = len(el)
            out += [r + ("confirm",) for r in el[:30]]
        return sorted(out), counts

    R.pick = pick
    R.main(argv)


if __name__ == "__main__":
    public() if sys.argv[1] == "public" else cv(sys.argv[2:])
