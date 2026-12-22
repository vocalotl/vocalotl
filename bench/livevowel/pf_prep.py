"""Takes and WORLD copies of the live resonance phone and free-speech check (docs/research/prereg-live-vowels-phone-free.md).
   python3 -I bench/livevowel/pf_prep.py cv LIST.txt CV_WORK OUT
       CV_WORK: `crates/pipeline/adapters/commonvoice.py --sessions --speaker-list LIST.txt --session-clips 20 --session-slack 0` output;
       LIST.txt: bench/livevowel/pf_pick.py output of one split. Per speaker the clips of the listed session in clip-number order (at most
       20), 16 kHz: take A = the first 6, take B = the rest (at least 8, else skipped and counted); WORLD copies of the first 8 clips of B.
   python3 -I bench/livevowel/pf_prep.py edacc bench/livevowel/free_speakers.json SPLIT OUT SHARD/N
       EdAcc (CC BY-SA 4.0, Hugging Face edinburghcstr/edacc; only the parquet row groups holding the shard's speakers are read). Per speaker
       its segments in recording order (the number in the segment's file name), without IGNORE_TIME_SEGMENT_IN_SCORING segments and
       segments under 1 s, 16 kHz, joined with 0.2 s of silence into pseudo-utterances of at least 8 s (texts joined); the first 12:
       take A = the first 4, take B = the other 8 (fewer than 12: skipped and counted); WORLD copies of the first 4 of B.
WORLD copies (bench/real/m3b_fetch.py `world_copies`, as stage B): envelope x0.90, 0.95, 1.05, 1.10 with F0 kept; F0 x0.70, x1.40.
Writes OUT/manifest.tsv in the vocalotl-livevowel order (base units, then the copies as units `<speaker>~<variant>`) and OUT/wav/. Prints
counts only."""

import io, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
FS = 16000
CV_CLIPS, CV_A, CV_MIN_B, CV_WORLD = 20, 6, 8, 8
ED_UTTS, ED_A, ED_WORLD, ED_MIN_S, ED_SEG_MIN_S, ED_GAP_S = 12, 4, 4, 8.0, 1.0, 0.2
EDACC = "https://huggingface.co/datasets/edinburghcstr/edacc"
# the dataset commit (last modified 2024-02-22); pinned 2026-12-22 after the scored runs, which read `main`
EDACC_REV = "d9ae7bd344f0562b766ec93ee5ce8f2f9568ce66"
SEGNUM = re.compile(r"-(\d+)\.wav$")


def clean(s):
    return str(s).replace("\t", " ").replace("\n", " ").replace(";", ",").replace("=", ":").strip()


def to16k(x, fs):
    import numpy as np
    from scipy.signal import resample_poly

    x = np.asarray(x, dtype=np.float64)
    if x.ndim > 1:
        x = x.mean(1)
    if fs != FS:
        g = np.gcd(int(fs), FS)
        x = resample_poly(x, FS // g, int(fs) // g)
    return np.clip(x, -1, 1)


def pseudo_utts(segs):
    """segs: [(n, text, x16k)] in recording order -> [(text, x)] of at least ED_MIN_S each, segments joined with ED_GAP_S of silence."""
    import numpy as np

    out, cur, txt = [], [], []
    gap = np.zeros(int(ED_GAP_S * FS))
    for _, t, x in segs:
        if len(x) < ED_SEG_MIN_S * FS or "IGNORE_TIME_SEGMENT_IN_SCORING" in t:
            continue
        if cur:
            cur.append(gap)
        cur.append(x)
        txt.append(t)
        if sum(len(c) for c in cur) >= ED_MIN_S * FS:
            out.append((" ".join(txt), np.concatenate(cur)))
            cur, txt = [], []
    return out


def write(out, rows, world, counts):
    world.sort(key=lambda r: (r[1], r[2]))
    with open(os.path.join(out, "manifest.tsv"), "w", encoding="utf-8") as f:
        for r in rows + world:
            f.write("\t".join(r) + "\n")
    print(json.dumps(counts, sort_keys=True))


def cv(lst, work, out):
    import soundfile as sf

    sys.path.insert(0, os.path.join(HERE, "../livevq"))
    sys.path.insert(0, os.path.join(HERE, "../real"))
    from phone_prep import read_list, session_clips
    from m3b_fetch import world_copies

    want = read_list(lst)
    rows = [l.rstrip("\n").split("\t") for l in open(os.path.join(work, "manifest.tsv"), encoding="utf-8") if l.strip()]
    os.makedirs(os.path.join(out, "wav"), exist_ok=True)
    counts = {"in_this_dataset": 0, "skipped_few_clips": 0, "speakers": 0, "clips": 0}
    base, world = [], []
    for s, rs in sorted(session_clips(rows, want).items()):
        counts["in_this_dataset"] += 1
        rs = rs[:CV_CLIPS]
        if len(rs) < CV_A + CV_MIN_B:
            counts["skipped_few_clips"] += 1
            continue
        counts["speakers"] += 1
        sex = want[s]["sex"]
        for j, r in enumerate(rs):
            x, fs = sf.read(os.path.join(work, r[3]), dtype="float64", always_2d=True)
            rel = f"wav/{s}_{j:02d}.wav"
            sf.write(os.path.join(out, rel), to16k(x, fs), FS, subtype="PCM_16")
            text = clean(r[4])
            base.append(("commonvoice", s, f"{j:02d}", rel, text, f"sex={sex}"))
            counts["clips"] += 1
            if CV_A <= j < CV_A + CV_WORLD:
                world_copies(os.path.join(out, rel), s, f"{j:02d}", out, world, sex, "cv", text)
    write(out, base, world, counts)


def edacc_segments(mine):
    """{speaker: [(segment number, text, 16 kHz audio)]} of the EdAcc speakers in `mine`."""
    import soundfile as sf, pyarrow as pa, pyarrow.parquet as pq

    sys.path.insert(0, os.path.join(HERE, "../../crates/pipeline/adapters"))
    import common

    names = sorted(x["path"] for x in json.load(common.open_url(f"https://huggingface.co/api/datasets/edinburghcstr/edacc/tree/{EDACC_REV}/data"))
                   if x["path"].endswith(".parquet"))
    segs = {s: [] for s in mine}
    for p in names:
        f = pq.ParquetFile(pa.PythonFile(common.RangeFile(f"{EDACC}/resolve/{EDACC_REV}/{p}"), mode="r"))
        for g in range(f.metadata.num_row_groups):
            if not set(f.read_row_group(g, columns=["speaker"]).column(0).to_pylist()) & mine:
                continue
            t = f.read_row_group(g, columns=["speaker", "text", "audio"])
            for s, tx, a in zip(t.column("speaker").to_pylist(), t.column("text").to_pylist(), t.column("audio").to_pylist()):
                if s in mine:
                    x, fs = sf.read(io.BytesIO(a["bytes"]), dtype="float64", always_2d=True)
                    segs[s].append((int(SEGNUM.search(a["path"]).group(1)), clean(tx), to16k(x, fs)))
        print("file", p, flush=True)
    return segs


def edacc(lst, split, out, shard):
    import soundfile as sf

    sys.path.insert(0, os.path.join(HERE, "../real"))
    from m3b_fetch import world_copies

    d = json.load(open(lst))
    k, n = map(int, shard.split("/"))
    listed = sorted(s for sx in ("F", "M") for s in d[split][sx])
    mine = {s for i, s in enumerate(listed) if i % n == k}
    sex = {s: d["sex"][s] for s in mine}
    segs = edacc_segments(mine)
    os.makedirs(os.path.join(out, "wav"), exist_ok=True)
    counts = {"speakers_listed": len(mine), "skipped_short": 0, "speakers": 0}
    base, world = [], []
    for s in sorted(mine):
        us = pseudo_utts(sorted(segs[s], key=lambda r: r[0]))
        if len(us) < ED_UTTS:
            counts["skipped_short"] += 1
            continue
        counts["speakers"] += 1
        for j, (text, x) in enumerate(us[:ED_UTTS]):
            rel = f"wav/{s}_{j:02d}.wav"
            sf.write(os.path.join(out, rel), x, FS, subtype="PCM_16")
            base.append(("edacc", s, f"{j:02d}", rel, text, f"sex={sex[s]}"))
            if ED_A <= j < ED_A + ED_WORLD:
                world_copies(os.path.join(out, rel), s, f"{j:02d}", out, world, sex[s], "edacc", text)
    write(out, base, world, counts)


if __name__ == "__main__":
    if sys.argv[1] == "cv":
        cv(*sys.argv[2:5])
    elif sys.argv[1] == "edacc":
        edacc(*sys.argv[2:6])
    else:
        raise SystemExit("mode: cv or edacc")
