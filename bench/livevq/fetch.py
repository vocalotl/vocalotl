"""Audio of the live weight and breathiness research, one shard of N: python3 bench/livevq/fetch.py bench/livevq/speakers.json WORK SHARD/N
LibriSpeech train-clean-360 (CC BY 4.0) from the Hugging Face parquet copy (openslr/librispeech_asr; only the files that hold the shard's
speakers; crates/pipeline/adapters/librispeech.py), as the live resonance research (bench/live/fetch.py). Keeps the shard's speakers
(listed speakers sorted, i % N == SHARD). Per speaker: one chapter with at least 12 utterances (seeded choice), 12 utterances of it
(seeded, then sorted by id): the first 4 are take A (the earlier check-in), the other 8 take B (the live session). WORLD copies of the
first 4 utterances of B as units `<spk>~<variant>` (bench/livevq/copies.py: id, h1m6 ... h1p6, apm6 ... app12, f0x0.70, f0x1.40).
Writes WORK/manifest.tsv (vocalotl-cues format, meta sex=..;chapter=..) and WORK/wav/. No audio leaves the runner."""

import json, os, random, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../real"))
sys.path.insert(0, os.path.join(HERE, "../../crates/pipeline/adapters"))
sys.path.insert(0, HERE)
from m3b_fetch import to_wav, clean  # noqa: E402
from copies import copies, VARIANTS, FS  # noqa: E402

SEED = 20261221
N_UTT, N_A, N_WORLD = 12, 4, 4


def main():
    import librispeech as ls
    import numpy as np, soundfile as sf

    lst = json.load(open(sys.argv[1]))
    work = sys.argv[2]
    k, n = map(int, sys.argv[3].split("/"))
    allspk = sorted(lst["sex"])
    mine = {s for i, s in enumerate(allspk) if i % n == k}
    os.makedirs(f"{work}/wav", exist_ok=True)
    raw = f"{work}/raw"
    os.makedirs(raw, exist_ok=True)
    trans = {}
    want = {int(s) for s in mine}
    for path in ls.hf_files("train-clean-360"):
        ids = set(ls.hf_open(path).read(columns=["speaker_id"]).column(0).to_pylist())
        if not ids & want:
            continue
        pf, dest = ls.hf_download(path, raw)
        for g in range(pf.metadata.num_row_groups):
            for row in pf.read_row_group(g).to_pylist():
                if row["speaker_id"] in want:
                    spk, ch = str(row["speaker_id"]), str(row["chapter_id"])
                    os.makedirs(f"{raw}/{spk}/{ch}", exist_ok=True)
                    with open(f"{raw}/{spk}/{ch}/{row['id']}.flac", "wb") as f:
                        f.write(row["audio"]["bytes"])
                    trans.setdefault(spk, {}).setdefault(ch, {})[row["id"]] = row[
                        "text"
                    ]
        pf.close()
        os.remove(dest)
        print("file", path, sorted(ids & want), flush=True)
    rows, world = [], []
    for s in sorted(mine):
        sex = lst["sex"][s]
        chs = sorted(c for c, u in trans.get(s, {}).items() if len(u) >= N_UTT)
        if not chs:
            print("no chapter", s, flush=True)
            continue
        ch = random.Random(f"{SEED}:{s}").choice(chs)
        ids = sorted(trans[s][ch])
        ids = sorted(random.Random(f"{SEED}:{s}:{ch}").sample(ids, N_UTT))
        for j, u in enumerate(ids):
            rel = f"wav/{clean(s)}_{clean(u)}.wav"
            if not to_wav(
                open(f"{raw}/{s}/{ch}/{u}.flac", "rb").read(),
                "flac",
                os.path.join(work, rel),
            ):
                print("ffmpeg failed", u, flush=True)
                continue
            text = clean(trans[s][ch][u])
            meta = f"sex={sex};chapter={ch}"
            rows.append(("librispeech", clean(s), clean(u), rel, text, meta))
            if N_A <= j < N_A + N_WORLD:
                x, fs = sf.read(os.path.join(work, rel), dtype="float64")
                assert fs == FS, fs
                for var, y in copies(x).items():
                    vrel = f"wav/{clean(s)}~{var}_{clean(u)}.wav"
                    sf.write(os.path.join(work, vrel), y, fs, subtype="PCM_16")
                    world.append(
                        ("world", f"{clean(s)}~{var}", clean(u), vrel, text, meta)
                    )
        print("speaker", s, ch, flush=True)
    # base speakers first (A then B in utterance order), then the copies grouped by unit in VARIANTS order
    world.sort(
        key=lambda r: (r[1].split("~")[0], VARIANTS.index(r[1].split("~")[1]), r[2])
    )
    with open(f"{work}/manifest.tsv", "w") as f:
        for r in rows + world:
            f.write("\t".join(r) + "\n")
    print(len(rows), "utterances,", len(world), "copies")


if __name__ == "__main__":
    main()
