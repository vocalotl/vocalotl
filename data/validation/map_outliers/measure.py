#!/usr/bin/env python3
"""Audio side of the map-outlier audit (docs/research/prereg-map-outliers.md). Map voices (dev folds) only.

measure.py fetch --corpus C --subset S --shard K --shards N --work W     sample.tsv.gz utterances of this shard -> W/manifest.tsv, W/wav
measure.py run --work W --dump W/dump.jsonl --out OUT.npz                trackers, Praat formants, band limit, ECAPA embeddings
measure.py clips --dir WEBM_DIR --out OUT.npz                            trackers and embeddings of the published clip files"""

import argparse, collections, concurrent.futures, gzip, json, math, os, subprocess, sys, time, zipfile

for k in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS"):
    os.environ.setdefault(k, "1")
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../scripts"))
sys.path.insert(0, os.path.join(HERE, "../../../crates/pipeline/adapters"))
import audio_lib as L
import vcommon as V

CEILINGS = list(range(4000, 7001, 250))
TRACKERS = ["pipeline", "praat", "reaper", "swift"]
LO, HI, STEP = 60.0, 500.0, 0.25  # histogram of F0 in quarter semitones
NBIN = int(math.ceil(12 * math.log2(HI / LO) / STEP)) + 1
CENSOR = 60.0 * 2 ** (1 / 12)


def sample(corpus):
    out = {}
    with gzip.open(os.path.join(HERE, "sample.tsv.gz"), "rt") as f:
        next(f)
        for l in f:
            c, s, u, role = l.rstrip("\n").split("\t")
            if c == corpus:
                out[(s, u)] = role
    splits = V.load_splits()
    assert all(V.is_dev(splits[(corpus, s)]) for s, _ in out)
    return out


def fetch(a):
    import common

    want = sample(a.corpus)
    man = common.Manifest(a.work)
    if a.corpus == "librispeech":
        import librispeech

        args = argparse.Namespace(
            subset=a.subset, shard=a.shard, shards=a.shards, work=a.work
        )
        for r in librispeech.iter_hf(args):
            k = (str(r["speaker_id"]), r["id"])
            if k in want:
                man.add("librispeech", *k, r["audio"]["bytes"], "flac", r["text"], {})
    else:
        import vctk

        for t in range(10):  # the server answers with an error page under load
            try:
                src = vctk.Source("")
                break
            except zipfile.BadZipFile:
                time.sleep(90)
        names = set(src.names)
        for spk in common.pick_speakers({s for s, _ in want}, a.shard, a.shards):
            for s, u in sorted(want):
                txt = f"txt/{spk}/{u}.txt"
                if s == spk and txt in names:
                    au = src.read(f"wav48_silence_trimmed/{spk}/{u}_mic1.flac")
                    man.add(
                        "vctk", spk, u, au, "flac", src.read(txt).decode().strip(), {}
                    )
    man.close()


def trackers(x16):
    """{name: (times, f0 Hz, 0 = unvoiced)}: three trackers of different families, all 60 to 500 Hz."""
    import parselmouth, pyreaper

    p = parselmouth.Sound(x16.astype("float64"), 16000).to_pitch_ac(
        time_step=0.01, pitch_floor=LO, pitch_ceiling=HI
    )
    out = {"praat": (p.xs(), np.nan_to_num(p.selected_array["frequency"]))}
    i16 = np.clip(x16 * 32767, -32768, 32767).astype(np.int16)
    try:
        _, _, t, f, _ = pyreaper.reaper(
            i16, 16000, minf0=LO, maxf0=HI, frame_period=0.01
        )
    except IndexError:  # REAPER found no voiced epoch: an empty track
        print("REAPER: empty track", flush=True)
        t, f = p.xs(), np.zeros(len(p.xs()))
    out["reaper"] = (np.asarray(t), np.where(np.asarray(f) > 0, f, 0.0))
    r = swift().detect(x16, 16000, LO, HI)
    out["swift"] = (r.timestamps, np.where(r.confidence >= 0.5, r.pitch_hz, 0.0))
    return out


_sw = None


def swift():
    global _sw
    if _sw is None:
        from swift_f0 import SwiftF0

        _sw = SwiftF0(threads=1, spin=False)
    return _sw


def hist(t, f, pauses):
    m = (f > CENSOR) & (f <= HI)
    for s, e in pauses:
        m &= ~((t >= s) & (t < e))
    b = (12 * np.log2(f[m] / LO) / STEP).astype(int)
    return np.bincount(b, minlength=NBIN)[:NBIN].astype(np.uint16)


def formants(x16, vowels):
    """[token, ceiling, F1..F4]: median over the middle half of each aligned vowel of at least 50 ms. Praat Burg, 25 ms window."""
    import parselmouth

    toks = [(l, s, e) for l, s, e in vowels if e - s >= 0.05]
    out = np.full((len(toks), len(CEILINGS), 4), np.nan, np.float32)
    if not toks:
        return [], out
    snd = parselmouth.Sound(x16.astype("float64"), 16000)
    for ci, c in enumerate(CEILINGS):
        fm = snd.to_formant_burg(
            time_step=0.005,
            max_number_of_formants=5.0,
            maximum_formant=float(c),
            window_length=0.025,
            pre_emphasis_from=50.0,
        )
        for ti, (_, s, e) in enumerate(toks):
            q = (e - s) / 4
            ts = np.arange(s + q, e - q + 1e-9, 0.005)
            for k in range(4):
                v = np.array([fm.get_value_at_time(k + 1, t) for t in ts])
                if np.isfinite(v).sum() * 2 >= len(v):
                    out[ti, ci, k] = np.nanmedian(v)
    return [t[0] for t in toks], out


def one(job):
    path, d = job
    import soundfile as sf
    from audio_shard import to16k

    x, fs = sf.read(path, dtype="float32")
    x = x.mean(1) if x.ndim > 1 else x
    x16 = to16k(x, fs)
    tr = trackers(x16)
    band = (
        L.band_limit(x, fs)["cutoff_hz"] if L.band_limit(x, fs)["band_limited"] else 0
    )
    pauses, agree = [], np.full((3, 3), np.nan)
    if d is not None:
        pauses = d["pauses"]
        f0 = np.array(d["f0"], float)
        tr["pipeline"] = (np.arange(len(f0)) * d["f0_hop"], f0)
        grid = np.arange(0, len(x16) / 16000, 0.01)
        near = {
            k: f[np.clip(np.searchsorted(t, grid), 0, len(t) - 1)]
            for k, (t, f) in tr.items()
            if len(t)
        }
        for i, k in enumerate(TRACKERS[1:]):
            if k not in near:
                continue
            m = (near["pipeline"] > CENSOR) & (near[k] > CENSOR)
            if m.sum() > 4:
                st = 12 * np.log2(near["pipeline"][m] / near[k][m])
                agree[i] = [m.sum(), np.mean(st < -10.5), np.mean(st > 10.5)]
    h = np.stack(
        [
            hist(*tr[k], pauses) if k in tr else np.zeros(NBIN, np.uint16)
            for k in TRACKERS
        ]
    )
    lab, fm = (
        formants(x16, d["vowels"])
        if d is not None
        else ([], np.zeros((0, len(CEILINGS), 4), np.float32))
    )
    return h, agree, band, lab, fm, x16[: 16000 * 15]


def encoder(work):
    import torch
    from speechbrain.inference.speaker import EncoderClassifier

    torch.set_num_threads(max(1, os.cpu_count() or 1))
    enc = EncoderClassifier.from_hparams(
        source="speechbrain/spkrec-ecapa-voxceleb",
        savedir=os.path.join(work, "ecapa"),
        run_opts={"device": "cpu"},
    )
    return lambda x: enc.encode_batch(torch.from_numpy(x)[None]).squeeze().numpy()


def measure(jobs, keys, out, work):
    enc = encoder(work)
    H, A, B, E, tl, tu, tf = [], [], [], [], [], [], []
    with concurrent.futures.ProcessPoolExecutor(os.cpu_count()) as ex:
        for i, (h, ag, band, lab, fm, x) in enumerate(ex.map(one, jobs, chunksize=4)):
            H.append(h), A.append(ag), B.append(band), E.append(enc(x))
            tl += lab
            tu += [i] * len(lab)
            tf.append(fm)
    np.savez_compressed(
        out,
        keys=np.array(keys),
        hist=np.array(H),
        agree=np.array(A, np.float32),
        band=np.array(B, np.float32),
        emb=np.array(E, np.float32),
        tok_label=np.array(tl),
        tok_utt=np.array(tu, np.int32),
        tok_f=np.concatenate(tf) if tf else np.zeros((0, len(CEILINGS), 4)),
    )
    print(len(keys), "files,", len(tl), "vowel tokens")


def run(a):
    dump = {}
    for l in open(a.dump):
        d = json.loads(l)
        if d.get("status") == "ok":
            dump[(d["speaker"], d["utt"])] = d
    jobs, keys, roles = [], [], {}
    for l in open(os.path.join(a.work, "manifest.tsv"), encoding="utf-8"):
        c, s, u, wav = l.rstrip("\n").split("\t")[:4]
        roles = roles or sample(c)
        jobs.append((os.path.join(a.work, wav), dump.get((s, u))))
        keys.append(f"{c}/{s}\t{u}\t{roles[(s, u)]}")
    print("aligned", len(dump), "of", len(jobs))
    measure(jobs, keys, a.out, a.work)


def clips(a):
    jobs, keys = [], []
    want = set(
        json.load(open(os.path.join(V.REPO, "data/heard/map_heard.v1.json")))["key"]
    )
    os.makedirs(a.work, exist_ok=True)
    for k in sorted(want):
        src, dst = (
            os.path.join(a.dir, k.replace("/", "-") + ".webm"),
            os.path.join(a.work, k.replace("/", "-") + ".wav"),
        )
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", src, "-ac", "1", "-ar", "16000", dst],
            check=True,
        )
        jobs.append((dst, None))
        keys.append(f"{k}\tclipfile\tclipfile")
    measure(jobs, keys, a.out, a.work)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["fetch", "run", "clips"])
    for k in ("corpus", "subset", "work", "dump", "out", "dir"):
        ap.add_argument("--" + k, default="")
    ap.add_argument("--shard", type=int, default=0)
    ap.add_argument("--shards", type=int, default=1)
    a = ap.parse_args()
    {"fetch": fetch, "run": run, "clips": clips}[a.cmd](a)
