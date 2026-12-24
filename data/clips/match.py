#!/usr/bin/env python3
"""How much a possible clip part sounds like the voice's other recordings: cosine of its speaker embedding (ECAPA-TDNN,
speechbrain/spkrec-ecapa-voxceleb) to the mean of about 10 other utterances of the voice. No label is read (data/clips/README.md).

  match.py measure --corpus C --subset S --shard K --shards N --candidates candidates.json --work W --out OUT.json   on Actions (clip-match.yml)
  match.py merge OUT.json...                                                                                          writes match.json

The other utterances are the ones drawn for the map-outlier study (role `body` of data/validation/map_outliers/sample.tsv.gz). A voice needs at
least 4 of them; a part is never compared with itself. Map voices (dev folds) only."""

import argparse, collections, gzip, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "../..")


def wanted(corpus, candidates):
    """({(speaker, utterance)} to compare with, {(speaker, utterance)} to measure)."""
    body = set()
    with gzip.open(f"{ROOT}/data/validation/map_outliers/sample.tsv.gz", "rt") as f:
        next(f)
        for line in f:
            c, s, u, role = line.rstrip("\n").split("\t")
            if c == corpus and role == "body":
                body.add((s, u))
    parts = {(k.split("/")[1], u) for k, us in candidates.items() if k.startswith(corpus + "/") for u in us}
    speakers = {s for s, _ in parts}
    return {b for b in body if b[0] in speakers}, parts


def audio(a, want):
    """(speaker, utterance, FLAC bytes) of this shard."""
    sys.path.insert(0, f"{ROOT}/crates/pipeline/adapters")
    if a.corpus == "librispeech":
        import librispeech

        for r in librispeech.iter_hf(argparse.Namespace(subset=a.subset, shard=a.shard, shards=a.shards, work=a.work)):
            key = str(r["speaker_id"]), r["id"]
            if key in want:
                yield (*key, r["audio"]["bytes"])
    else:
        import time, zipfile, common, vctk

        for _ in range(10):  # the server answers with an error page under load
            try:
                src = vctk.Source("")
                break
            except zipfile.BadZipFile:
                time.sleep(90)
        mine = set(common.pick_speakers({s for s, _ in want}, a.shard, a.shards))
        for s, u in sorted(want):
            if s in mine:
                yield s, u, src.read(f"wav48_silence_trimmed/{s}/{u}_mic1.flac")


def similarity(vectors, body, parts):
    """{utterance: cosine to the mean of the voice's other utterances}. vectors: {(speaker, utterance): unit vector}."""
    import numpy as np

    by = collections.defaultdict(list)
    for s, u in sorted(body):
        if (s, u) in vectors:
            by[s].append(u)
    out = {}
    for s, u in sorted(parts):
        if (s, u) not in vectors:
            continue
        others = [vectors[(s, o)] for o in by[s] if o != u]
        if len(others) < 4:
            raise SystemExit(f"{s}: only {len(others)} other utterances")
        mean = np.sum(others, 0)
        out[u] = round(float(vectors[(s, u)] @ mean / np.linalg.norm(mean)), 3)
    return out


def measure(a):
    import io

    import numpy as np
    import soundfile as sf
    import torch
    from scipy.signal import resample_poly
    from speechbrain.inference.speaker import EncoderClassifier

    with open(a.candidates, encoding="utf-8") as f:
        body, parts = wanted(a.corpus, json.load(f))
    enc = EncoderClassifier.from_hparams(source="speechbrain/spkrec-ecapa-voxceleb", savedir=os.path.join(a.work, "ecapa"))
    vectors = {}
    for s, u, data in audio(a, body | parts):
        x, fs = sf.read(io.BytesIO(data), dtype="float32")
        x = resample_poly(x, 1, fs // 16000).astype("float32") if fs != 16000 else x
        v = enc.encode_batch(torch.from_numpy(x[: 16000 * 15])[None]).squeeze().numpy()
        vectors[(s, u)] = v / np.linalg.norm(v)
    out = similarity(vectors, body, parts)
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(out, f)
    print(len(vectors), "utterances;", len(out), "candidate parts")


def merge(a):
    parts = {}
    for p in a.files:
        with open(p, encoding="utf-8") as f:
            parts.update(json.load(f))
    out = {
        "schema": "vocalotl-clips-match/1",
        "about": "cosine of each part's speaker embedding to the mean of the voice's other utterances (match.py)",
        "parts": dict(sorted(parts.items())),
    }
    with open(os.path.join(HERE, "match.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, indent=0)
        f.write("\n")
    print(len(parts), "parts")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("measure")
    for k in ("corpus", "subset", "candidates", "work", "out"):
        m.add_argument("--" + k, required=True)
    m.add_argument("--shard", type=int, default=0)
    m.add_argument("--shards", type=int, default=1)
    m.set_defaults(f=measure)
    g = sub.add_parser("merge")
    g.add_argument("files", nargs="+")
    g.set_defaults(f=merge)
    args = ap.parse_args()
    args.f(args)
