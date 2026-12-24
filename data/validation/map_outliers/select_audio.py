#!/usr/bin/env python3
"""Audio sample of the map-outlier audit (docs/research/prereg-map-outliers.md): for every map voice the parts of its clip plus further utterances
drawn by a seeded hash, spread over chapters. Reads ids, status and durations only; no cue value and no label.

  select_audio.py LS.utterances.v3.jsonl.gz VCTK.utterances.v3.jsonl.gz sample.tsv.gz [proposal.json of clip_rule.py: its parts get the role newclip]
Finished study: the clips are the ones of the time, read from git, and clip_rule.py is in git too (957f304)."""

import collections, gzip, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../scripts"))
import vcommon as V

N = {"librispeech": 10, "vctk": 24}
DUR = {"librispeech": (4.0, 20.0), "vctk": (2.0, 20.0)}


def map_voices():
    """Keys of the voices on the app's map (app/scripts/prepare-data.mjs), in its order."""
    return json.load(open(os.path.join(V.REPO, "data/heard/map_heard.v1.json")))["key"]


def spread(items, n):
    """items: [(group, utt)]; n of them, one group after the other, each in hash order."""
    by = collections.defaultdict(list)
    for g, u in sorted(items, key=lambda x: V.hkey("mapoutliers", x[1])):
        by[g].append(u)
    order, out = sorted(by, key=lambda g: V.hkey("mapoutliers", g)), []
    while len(out) < n and any(by.values()):
        for g in order:
            if by[g] and len(out) < n:
                out.append(by[g].pop(0))
    return out


def main(ls, vctk, out, proposal=None):
    new = json.load(open(proposal)) if proposal else {}
    want = set(map_voices())
    splits = V.load_splits()
    assert all(V.is_dev(splits[tuple(k.split("/"))]) for k in want)
    clips = json.loads(
        subprocess.check_output(
            ["git", "-C", V.REPO, "show", "957f304:data/clips/selection.v2.json"]
        )
    )["clips"]
    spk_re = re.compile(rb'"speaker":"([^"]+)"')
    rows = []
    for corpus, path in (("librispeech", ls), ("vctk", vctk)):
        pool = collections.defaultdict(list)
        for l in gzip.open(path, "rb"):
            key = f"{corpus}/{spk_re.search(l).group(1).decode()}"
            if key not in want:
                continue  # locked folds and excluded voices are skipped unparsed
            r = json.loads(l)
            d = (r.get("quality") or {}).get("duration_s") or 0
            if r["status"] == "ok" and DUR[corpus][0] <= d <= DUR[corpus][1]:
                g = r["utt"].split("-")[1] if corpus == "librispeech" else "all"
                pool[key].append((g, r["utt"]))
        for key in sorted(k for k in want if k.startswith(corpus + "/")):
            parts = clips[key]["parts"]
            rest = spread([x for x in pool[key] if x[1] not in parts], N[corpus])
            rows += [(corpus, key.split("/")[1], u, "clip") for u in parts]
            rows += [(corpus, key.split("/")[1], u, "body") for u in rest]
            rows += [
                (corpus, key.split("/")[1], u, "newclip")
                for u in new.get(key, {"parts": []})["parts"]
                if u not in parts and u not in rest
            ]
    with gzip.GzipFile(out, "wb", mtime=0) as f:
        f.write(
            (
                "corpus\tspeaker\tutt\trole\n"
                + "".join("\t".join(r) + "\n" for r in rows)
            ).encode()
        )
    print(len(want), "voices", len(rows), "utterances")


if __name__ == "__main__":
    main(*sys.argv[1:5])
