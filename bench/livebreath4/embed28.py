#!/usr/bin/env python3
"""Speaker-embedding check of the round 4 draw: which ids are the same voice. One job; the embeddings never leave its memory.

  embed28.py OUT.json embed_explore.tar embed_confirm.tar embed_earlier.tar

The method and threshold of data/validation/scripts/cv_validate.py (the check of the 26.0 subsets): ECAPA-TDNN
(speechbrain/spkrec-ecapa-voxceleb), 4 clips per speaker by smallest sha256 of the clip name, cosine of the two speakers' means at least
0.758. This and decoding are the only processing confirm audio gets before the confirm run. OUT.json (private): the pairs of hashed ids.
Prints counts only; no cosine of a pair, no id."""

import collections, json, os, sys, tarfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../../data/validation/scripts"))
THRESHOLD = 0.758


def unit(v):
    return v / np.linalg.norm(v)


def same_voice(means, new):
    """[(a, b)] of ids with cosine >= THRESHOLD, at least one of them in `new`. means: {id: unit vector}."""
    ids = sorted(means)
    m = np.stack([means[s] for s in ids])
    c = m @ m.T
    return [
        [ids[i], ids[j]]
        for i, j in zip(*np.where(np.triu(c, 1) >= THRESHOLD))
        if ids[i] in new or ids[j] in new
    ]


def main(argv):
    import cv_validate as C
    import torch
    from speechbrain.inference.speaker import EncoderClassifier

    enc = EncoderClassifier.from_hparams(
        source="speechbrain/spkrec-ecapa-voxceleb",
        savedir="ecapa",
        run_opts={"device": "cpu"},
    )
    torch.set_num_threads(os.cpu_count() or 1)
    emb, new, bad = collections.defaultdict(list), set(), 0
    for path in argv[1:]:
        with tarfile.open(path) as tf:
            for m in tf:
                if not m.name.endswith(".mp3"):
                    continue
                sid = m.name.split("/")[0]
                x, fs = C.decode(tf.extractfile(m).read())
                if x is None or len(x) < fs:
                    bad += 1
                    continue
                x16 = torch.from_numpy(C.to16k(x, fs)[: 16000 * 15])[None]
                with torch.no_grad():
                    e = enc.encode_batch(x16).squeeze().numpy()
                emb[sid].append(unit(e))
                if "earlier" not in os.path.basename(path):
                    new.add(sid)
    means = {s: unit(np.mean(v, 0)) for s, v in emb.items()}
    pairs = same_voice(means, new)
    with open(argv[0], "w", encoding="utf-8") as f:
        json.dump({"threshold": THRESHOLD, "pairs": pairs}, f)
    few = sum(len(v) < 2 for v in emb.values())
    print("speakers:", len(means), "new:", len(new), "with one usable clip:", few)
    print("clips not usable:", bad, "same-voice pairs:", len(pairs))


if __name__ == "__main__":
    main(sys.argv[1:])
