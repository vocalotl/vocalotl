#!/usr/bin/env python3
"""Pitch against Praat with the gated pitch the app uses (docs/research/prereg-pitch-vs-praat-2.md). Dev-fold map voices only; aggregates only.

  pitch_vs_praat.py ART_DIR LS.utterances.v3.jsonl.gz VCTK.utterances.v3.jsonl.gz OUT.json

ART_DIR: the utt_stats.jsonl files (any names, *.jsonl) of the val-<corpus>-* artifacts of validate.yml run 48992569409."""

import collections, glob, json, os, re, sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vcommon as V


def summary(d):
    d = np.asarray(d, float)
    if len(d) < 10:
        return None
    lo, q1, med, q3, hi = np.percentile(d, [2.5, 25, 50, 75, 97.5])
    r = lambda x: round(float(x), 3)

    def share(lim):  # null when fewer than 10 voices lie outside (no count under 10 in public files)
        out = int(np.sum(abs(d) > lim))
        return r(1 - out / len(d)) if out >= 10 else None

    return {"n": len(d), "median": r(med), "mid50": [r(q1), r(q3)], "mid95": [r(lo), r(hi)],
            "within_1_st": share(1), "within_2_st": share(2)}


def main(art, ls, vctk, out):
    voices = set(json.load(open(os.path.join(V.REPO, "data/heard/map_heard.v1.json")))["key"])
    splits = V.load_splits()
    praat = {}  # (corpus, utt) -> (speaker key, first-method Hz, Praat Hz)
    for f in sorted(glob.glob(os.path.join(art, "**", "*.jsonl"), recursive=True)):
        for r in V.iter_jsonl(f):
            k = f"{r['corpus']}/{r['speaker']}"
            if r.get("f0_praat") and k in voices and V.is_dev(splits[(r["corpus"], r["speaker"])]):
                praat[(r["corpus"], r["utt"])] = (k, r["f0_ours"]["median_hz"], r["f0_praat"]["median_hz"])
    new, utt_re = {}, re.compile(rb'"utt":"([^"]+)"')
    for c, path in (("librispeech", ls), ("vctk", vctk)):
        import gzip

        for l in gzip.open(path, "rb"):
            u = utt_re.search(l)
            if u and (c, u.group(1).decode()) in praat:
                new[(c, u.group(1).decode())] = (json.loads(l).get("cues") or {}).get("f0g_median_hz")
    per = collections.defaultdict(list)
    for k, (spk, old, pr) in praat.items():
        if old and pr and new.get(k):
            per[spk].append((old, new[k], pr))
    rows = []
    for spk, v in per.items():
        o, n, p = np.mean(v, 0)
        c, s = spk.split("/")
        rows.append((c, splits[(c, s)]["label"], 12 * np.log2(o / p), 12 * np.log2(n / p)))
    res = {"schema": "vocalotl-pitch-vs-praat/1", "date": "2026-12-23", "unit": "semitones, ours minus Praat, one value per voice",
           "utterances": sum(map(len, per.values())), "praat": "stored values of validate.yml run 48992569409", "ours_new": "f0g_median_hz, cues-v3"}
    for name, i in (("first_method", 2), ("current_method", 3)):
        res[name] = {
            cn: {l: summary([r[i] for r in rows if r[0] in cs and r[1] in l.replace("all", "FM")]) for l in ("F", "M", "all")}
            for cn, cs in (("both", ("librispeech", "vctk")), ("librispeech", ("librispeech",)), ("vctk", ("vctk",)))
        }
    json.dump(res, open(out, "w"), indent=1)
    print(json.dumps(res, indent=1))


if __name__ == "__main__":
    main(*sys.argv[1:5])
