"""Training packs of the whole-vowel study (docs/research/prereg-live-vowels-3.md), in the layout crates/align/train/cv_data.py reads.
   w3_pack.py corpus other|ami K/N OUT      OUT/corpus/<spk>/<spk>-<nnn>.flac + .lab, OUT/sex.json: shard K of N
       other: LibriSpeech train-other-500 (CC BY 4.0), the `train_other.train` speakers of w3_speakers.json, at most CAP_S per speaker
       ami:   AMI Meeting Corpus, individual headset microphones (CC BY 4.0; Hugging Face edinburghcstr/ami, config ihm, train split)
   w3_pack.py finish LABELS.parquet OUT     drops clips without alignment, with an unknown word or under 1.5 s; writes OUT/labels.parquet
Prints counts only."""

import collections, hashlib, io, json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "../../crates/pipeline/adapters")]
FS = 16000
CAP_S = {"other": 600.0, "ami": 1500.0}
AMI = "https://huggingface.co/datasets/edinburghcstr/ami"
MIN_S = 1.5


def files(src):
    import common, librispeech as ls

    if src == "other":
        return ls.hf_files("train-other-500"), lambda p: f"{ls.HF}/resolve/main/{p}"
    r = common.open_url(
        "https://huggingface.co/api/datasets/edinburghcstr/ami/tree/main/ihm"
    )
    return (
        sorted(
            x["path"]
            for x in json.load(r)
            if "/train-" in x["path"] and x["path"].endswith(".parquet")
        ),
        lambda p: f"{AMI}/resolve/main/{p}",
    )


def corpus(src, shard, out):
    import common, pyarrow.parquet as pq, soundfile as sf, pf_prep as PR

    k, n = map(int, shard.split("/"))
    names, url = files(src)
    assert names, "no files"
    want = None
    if src == "other":
        d = json.load(open(f"{HERE}/w3_speakers.json"))["train_other"]["train"]
        want = {s: sx for sx in "FM" for s in d[sx]}
    tot, cnt, sex = collections.Counter(), collections.Counter(), {}
    os.makedirs(out, exist_ok=True)
    # AMI speakers sit in several files: the cap is shared out over the shards
    cap = CAP_S[src] if src == "other" else CAP_S[src] / n * 1.5
    for p in (
        names[k::n]
        if src == "ami"
        else names[k * len(names) // n : (k + 1) * len(names) // n]
    ):
        tmp = f"{out}/raw.parquet"
        with common.open_url(url(p)) as r, open(tmp, "wb") as f:
            while b := r.read(1 << 22):
                f.write(b)
        pf = pq.ParquetFile(tmp)
        for g in range(pf.metadata.num_row_groups):
            for r in pf.read_row_group(g).to_pylist():
                s = str(r["speaker_id"])
                if (want is not None and s not in want) or tot[s] >= cap:
                    continue
                x, fs = sf.read(
                    io.BytesIO(r["audio"]["bytes"]), dtype="float64", always_2d=True
                )
                x = PR.to16k(x, fs)
                if not MIN_S <= len(x) / FS <= 35:
                    continue
                sex[s] = want[s] if want else s[0]
                q = f"{src[0]}{k}{s}"
                os.makedirs(f"{out}/corpus/{q}", exist_ok=True)
                sf.write(
                    f"{out}/corpus/{q}/{q}-{cnt[s]:04d}.flac", x, FS, subtype="PCM_16"
                )
                open(
                    f"{out}/corpus/{q}/{q}-{cnt[s]:04d}.lab", "w", encoding="utf-8"
                ).write(PR.clean(r["text"]).lower() + "\n")
                cnt[s] += 1
                tot[s] += len(x) / FS
        pf.close()
        os.remove(tmp)
        print(
            "file done, speakers",
            len(tot),
            "hours %.1f" % (sum(tot.values()) / 3600),
            flush=True,
        )
    json.dump(
        {f"{src[0]}{k}{s}": v for s, v in sex.items()}, open(f"{out}/sex.json", "w")
    )


def finish(labels, out):
    import pandas as pd

    df = pd.read_parquet(labels)
    n0 = len(df)
    df = df[
        [("[UNK]" not in set(p)) and d >= MIN_S for p, d in zip(df.phones, df.duration)]
    ].reset_index(drop=True)
    sex = json.load(open(f"{out}/sex.json"))
    df["split"] = "train"
    df["sex"] = [sex[u.rsplit("-", 1)[0]] for u in df.identifier]
    df.to_parquet(f"{out}/labels.parquet", index=False)
    keep = set(df.identifier)
    for s in os.listdir(f"{out}/corpus"):
        for f in os.listdir(f"{out}/corpus/{s}"):
            if f.endswith(".lab") or f.rsplit(".", 1)[0] not in keep:
                os.remove(f"{out}/corpus/{s}/{f}")
    print(
        "pack: aligned",
        n0,
        "kept",
        len(df),
        "hours %.1f" % (df.duration.sum() / 3600),
        dict(collections.Counter(df.sex)),
    )


if __name__ == "__main__":
    corpus(*sys.argv[2:5]) if sys.argv[1] == "corpus" else finish(*sys.argv[2:4])
