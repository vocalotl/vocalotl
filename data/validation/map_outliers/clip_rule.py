#!/usr/bin/env python3
"""Proposed clip rule (docs/research/map-outliers.md): the rules of data/clips/select.py, but a run of utterances must also sound like the plotted
position. Among the allowed runs (clean, acceptable SNR, one chapter, at most 15 s) of at least MIN_S, those whose own pipeline pitch is within TOL_ST
semitones and resonance within TOL_LN of the voice's pooled values; of these the longest, then the higher SNR. If none is that close, the closest.
The same for every voice; no label is read. Writes a proposal only: data/clips/ is not touched.

  clip_rule.py LS.utterances.v3.jsonl.gz VCTK.utterances.v3.jsonl.gz proposal.json"""

import collections, gzip, importlib.util, json, math, os, re, statistics, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../scripts"))
import vcommon as V

spec = importlib.util.spec_from_file_location(
    "clip_select", os.path.join(V.REPO, "data/clips/select.py")
)
C = importlib.util.module_from_spec(spec)
spec.loader.exec_module(C)
TOL_ST, TOL_LN, MIN_S = 1.0, 0.03, 8.0


def wmedian(xs):
    """Weighted median of [(value, weight)]."""
    xs = sorted(x for x in xs if x[1] > 0)
    half, acc = sum(w for _, w in xs) / 2, 0
    for x, w in xs:
        acc += w
        if acc >= half:
            return x
    return None


def pooled(run):
    """(semitones re 100 Hz, ln s) of a run: pitch medians weighted by voiced frames, ln s by vowel tokens; None if either is missing."""
    p = wmedian([(u["st"], u["nf"]) for u in run if u["st"] is not None])
    s = [(u["lns"], u["ntok"]) for u in run if u["lns"] is not None and u["ntok"]]
    return (
        None
        if p is None or not s
        else (p, sum(a * b for a, b in s) / sum(b for _, b in s))
    )


def runs(utts, rainbow):
    pool = [u for u in utts if u["group"] == "a"] if rainbow else utts
    groups = collections.defaultdict(list)
    for u in C.acceptable(pool or utts):
        groups[u["group"]].append(u)
    for g in groups.values():
        g.sort(key=lambda u: u["idx"])
        for a in range(len(g)):
            for b in range(a, len(g)):
                w = g[a : b + 1]
                if w[-1]["idx"] - w[0]["idx"] != b - a or C.total_s(w) > C.TARGET_S:
                    break
                yield w


def choose(utts, target, rainbow=False):
    """(run, close enough?) for one voice; target = its pooled (semitones, ln s)."""
    scored = [
        (abs(p[0] - target[0]) / TOL_ST, abs(p[1] - target[1]) / TOL_LN, w)
        for w in runs(utts, rainbow)
        if (p := pooled(w))
    ]
    if not scored:
        return None, False
    scored = [x for x in scored if C.total_s(x[2]) >= MIN_S] or scored
    snr = lambda w: sum(u["snr"] for u in w) / len(w)
    near = [x for x in scored if max(x[0], x[1]) <= 1]
    if near:
        return min(
            near,
            key=lambda x: (-math.floor(C.total_s(x[2])), -snr(x[2]), x[2][0]["utt"]),
        )[2], True
    return min(scored, key=lambda x: (max(x[0], x[1]), x[2][0]["utt"]))[2], False


def main(ls, vctk, out):
    want = json.load(open(os.path.join(V.REPO, "data/heard/map_heard.v1.json")))["key"]
    target = {}
    for c in ("librispeech", "vctk"):
        for s, r in V.speaker_table(c, "v3").items():
            if f"{c}/{s}" in set(want):
                target[f"{c}/{s}"] = (
                    r["cues"]["f0g_median_st_re100"],
                    math.log(r["cues"]["scale"]),
                )
    spk = re.compile(rb'"speaker":"([^"]+)"')
    utts = collections.defaultdict(list)
    for c, path in (("librispeech", ls), ("vctk", vctk)):
        for l in gzip.open(path, "rb"):
            key = f"{c}/{spk.search(l).group(1).decode()}"
            if key not in target:
                continue  # locked folds and excluded voices are skipped unparsed
            r = json.loads(l)
            ok = C.clean(r)
            if not ok:
                continue
            q, u = r["cues"], r["utt"]
            i = int(u.split("_")[1]) if c == "vctk" else int(u.split("-")[2])
            g = (
                u.split("-")[1]
                if c == "librispeech"
                else "a"
                if i in C.RAINBOW
                else "b"
                if i < 6
                else "c"
            )
            utts[key].append(
                dict(
                    utt=u,
                    group=g,
                    idx=i,
                    snr=ok[0],
                    dur=ok[1],
                    st=q["f0g_median_st_re100"],
                    nf=q["f0g_uncensored_frames"] or 0,
                    lns=math.log(q["scale"]) if q["scale"] else None,
                    ntok=r["quality"]["n_vowel_tokens"],
                )
            )
    old = json.load(open(os.path.join(V.REPO, "data/clips/selection.v2.json")))["clips"]
    clips, same, far = {}, 0, 0
    for k in want:
        w, near = choose(utts[k], target[k], k.startswith("vctk"))
        clips[k] = {
            "parts": [u["utt"] for u in w],
            "dur_s": round(C.total_s(w), 2),
            "near": near,
        }
        same += clips[k]["parts"] == old[k]["parts"]
        far += not near
    json.dump(clips, open(out, "w"), indent=0)
    print(
        len(clips),
        "voices;",
        same,
        "keep their clip;",
        far,
        "have no clip within tolerance; median length",
        statistics.median(x["dur_s"] for x in clips.values()),
    )


if __name__ == "__main__":
    main(*sys.argv[1:4])
