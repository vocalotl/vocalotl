"""Speakers of the free-speech arm of the live resonance phone and free-speech check (docs/research/prereg-live-vowels-phone-free.md).
   python3 -I bench/livevowel/pf_free_pick.py > bench/livevowel/free_speakers.json
EdAcc (Edinburgh International Accents of English Corpus, CC BY-SA 4.0; Hugging Face edinburghcstr/edacc, validation and test splits):
dyadic Zoom conversations, transcribed. Reads only the speaker and gender columns. Speakers with gender "female" or "male" (the corpus'
self-reported field), per sex ordered by sha256("20261222:livereso-free:<speaker>"): the first 10 explore, the next 30 confirm. No EdAcc
speaker was used by this project before (docs/research/datasets.md)."""

import hashlib, json, os, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../crates/pipeline/adapters"))
import common  # noqa: E402

EDACC = "https://huggingface.co/datasets/edinburghcstr/edacc"


def pick(gender):
    out = {"rule": __doc__.split("\n", 2)[2].strip(), "explore": {}, "confirm": {}, "sex": {}, "pool": {}}
    for sx, g in (("F", "female"), ("M", "male")):
        el = sorted((s for s, v in gender.items() if v == g), key=lambda s: hashlib.sha256(f"20261222:livereso-free:{s}".encode()).hexdigest())
        out["pool"][sx] = len(el)
        out["explore"][sx], out["confirm"][sx] = el[:10], el[10:40]
        for s in el[:40]:
            out["sex"][s] = sx
    out["pool"]["other_gender"] = sum(1 for v in gender.values() if v not in ("female", "male"))
    return out


def main():
    import pyarrow as pa, pyarrow.parquet as pq

    names = sorted(x["path"] for x in json.load(common.open_url("https://huggingface.co/api/datasets/edinburghcstr/edacc/tree/main/data"))
                   if x["path"].endswith(".parquet"))
    gender = {}
    for p in names:
        t = pq.ParquetFile(pa.PythonFile(common.RangeFile(f"{EDACC}/resolve/main/{p}"), mode="r")).read(columns=["speaker", "gender"])
        for s, g in zip(t.column(0).to_pylist(), t.column(1).to_pylist()):
            assert gender.setdefault(s, g) == g, s
    print(json.dumps(pick(gender), indent=1))


if __name__ == "__main__":
    main()
