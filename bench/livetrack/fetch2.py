"""Audio of round 2 of the live passage tracking research (docs/research/prereg-live-tracking-round2.md); no audio leaves WORK.
usage: python3 -I fetch2.py libritts ROUND2.json SET WORK [SHARD NSHARDS]   (SET: explore | confirm; units of round2.json["libritts"])
       python3 -I fetch2.py saa ROUND2.json SET WORK [SHARD NSHARDS]        (SET: explore | confirm | confirm_l2)
LibriTTS: the Hugging Face parquet copy mythicinfinity/libritts (CC BY 4.0; 24 kHz), only the row groups holding wanted utterances.
SAA: the OSF FLAC copy (osf.io/e2j5y, CC BY-NC-SA 4.0), files found by hashed id (crates/pipeline/adapters/saa.py).
Writes WORK/wav/<key>.wav (16 kHz mono 16-bit) and WORK/units.json (the shard's units: speaker, sentence texts, wav keys).
Shard: units (LibriTTS) or speakers (SAA) in sorted order, index mod NSHARDS."""

import json, os, subprocess, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "..", "crates/pipeline/adapters"))
from fetch_vctk import RangeFile, get  # noqa: E402
import pyarrow.parquet as pq  # noqa: E402

LT_REPO = "https://huggingface.co/datasets/mythicinfinity/libritts"
SUBSETS = {
    "dev-clean": "dev.clean",
    "dev-other": "dev.other",
    "test-clean": "test.clean",
    "test-other": "test.other",
}


def to_wav(data, out):
    subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-y",
            "-i",
            "pipe:0",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-c:a",
            "pcm_s16le",
            out,
        ],
        input=data,
        check=True,
    )


def shard(keys, a):
    k, n = (int(a[0]), int(a[1])) if len(a) == 2 else (0, 1)
    return [x for i, x in enumerate(sorted(keys)) if i % n == k]


def libritts(r2, sel, work, sh):
    lt = r2["libritts"]
    units = {u: lt["units"][u] for u in shard(lt[sel], sh)}
    need = {}
    for u, v in units.items():
        for i in v["utts"]:
            need.setdefault(v["subset"], set()).add(i)
    left = {i for s in need.values() for i in s}
    for sub, ids in sorted(need.items()):
        tree = json.loads(
            get(
                f"https://huggingface.co/api/datasets/mythicinfinity/libritts/tree/main/data/{SUBSETS[sub]}"
            )
        )
        for f in sorted(tree, key=lambda x: x["path"]):
            if not f["path"].endswith(".parquet") or not (ids & left):
                continue
            pf = pq.ParquetFile(
                RangeFile(f"{LT_REPO}/resolve/main/{f['path']}", f["size"])
            )
            for g in range(pf.metadata.num_row_groups):
                gi = pf.read_row_group(g, columns=["id"]).to_pydict()["id"]
                rows = [k for k, i in enumerate(gi) if i in ids and i in left]
                if not rows:
                    continue
                tb = pf.read_row_group(g, columns=["id", "audio"]).to_pydict()
                for k in rows:
                    to_wav(tb["audio"][k]["bytes"], f"{work}/wav/{tb['id'][k]}.wav")
                    left.discard(tb["id"][k])
                print(f["path"][-40:], g, len(rows), "left", len(left), flush=True)
    out = {
        u: dict(
            speaker=v["speaker"],
            text="libritts",
            sex=v["sex"],
            sents=v["texts"],
            keys=v["utts"],
        )
        for u, v in units.items()
        if not set(v["utts"]) & left
    }
    print("libritts units", len(out), "of", len(units), "missing utterances", len(left))
    return out


def saa(r2, sel, work, sh):
    import saa as adapter  # crates/pipeline/adapters/saa.py

    sa = r2["saa"]
    want = shard(sa[sel], sh)
    urls = {}
    for n, _, u in adapter.osf_listing():
        if n.lower().endswith(".flac"):
            urls[adapter.hash_id(n[:-5].lower())] = u
    out = {}
    for i in want:
        if i not in urls:
            print("no audio:", i)
            continue
        for k in range(6):
            try:
                data = adapter.common.open_url(urls[i]).read()
                break
            except Exception as e:  # noqa: BLE001
                if k == 5:
                    raise
                print("retry", e, flush=True)
                time.sleep(5 + 10 * k)
        to_wav(data, f"{work}/wav/saa_{i}.wav")
        out[i] = dict(
            speaker=i,
            text="stella_saa",
            sex=sa["sex"][i],
            sents=sa["text"],
            keys=[f"saa_{i}"],
        )
        time.sleep(0.5)  # OSF throttles fast clients
    print("saa readings", len(out), "of", len(want))
    return out


def main():
    kind, r2, sel, work = sys.argv[1:5]
    os.makedirs(f"{work}/wav", exist_ok=True)
    r2 = json.load(open(r2))
    units = (libritts if kind == "libritts" else saa)(r2, sel, work, sys.argv[5:7])
    json.dump(units, open(f"{work}/units_{kind}.json", "w"), indent=0, sort_keys=True)


if __name__ == "__main__":
    main()
