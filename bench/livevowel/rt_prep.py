"""Takes and WORLD copies of the live resonance retraining study (docs/research/prereg-live-vowels-2.md). Long takes, so that a 30 s window
gives at least three readings that share no audio: take A = the first units, take B = the next units until B_TARGET_S of audio (a speaker
whose B stays under B_MIN_S is skipped and counted); WORLD copies (bench/real/m3b_fetch.py `world_copies`) of the first N_WORLD units of B.
   python3 -I bench/livevowel/rt_prep.py phone LIST.txt CV_WORK OUT        units: clips of the listed session in clip-number order (A = 6)
       CV_WORK: commonvoice.py --sessions --speaker-list LIST.txt --session-clips 60 --session-slack 0 output
   python3 -I bench/livevowel/rt_prep.py free free_speakers.json SPLIT OUT SHARD/N      units: EdAcc pseudo-utterances of pf_prep.py (A = 4)
   python3 -I bench/livevowel/rt_prep.py clean clean_speakers2.json SPLIT OUT SHARD/N   units: utterances in order of one LibriSpeech
       train-clean-360 chapter, the first in sha256("20261222:livereso2:<chapter>") order that is long enough (A = 4)
Writes OUT/manifest.tsv in the vocalotl-livevowel order and OUT/wav/. Prints counts only."""

import hashlib, io, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pf_prep as PR  # noqa: E402

FS = PR.FS
N_A = {"phone": 6, "free": 4, "clean": 4}
N_WORLD = {"phone": 12, "free": 7, "clean": 5}
B_TARGET_S, B_MIN_S = 130.0, 120.0


def takes(durations, n_a, n_world):
    """Durations (s) of a speaker's units in order -> number of units used (A and B), 0 when B is too short."""
    tot, n = 0.0, n_a
    while n < len(durations) and tot < B_TARGET_S:
        tot += durations[n]
        n += 1
    return n if tot >= B_MIN_S and n - n_a >= n_world else 0


class Out:
    def __init__(self, out, arm, corpus):
        sys.path.insert(0, os.path.join(HERE, "../real"))
        self.out, self.arm, self.corpus, self.base, self.world = out, arm, corpus, [], []
        self.counts = {"speakers": 0, "skipped_short": 0, "units": 0}
        os.makedirs(os.path.join(out, "wav"), exist_ok=True)

    def speaker(self, s, sex, units):
        """units: [(text, 16 kHz audio)] in order."""
        import soundfile as sf
        from m3b_fetch import world_copies

        na, nw = N_A[self.arm], N_WORLD[self.arm]
        n = takes([len(x) / FS for _, x in units], na, nw)
        if not n:
            self.counts["skipped_short"] += 1
            return
        self.counts["speakers"] += 1
        self.counts["units"] += n
        for j, (text, x) in enumerate(units[:n]):
            rel = f"wav/{s}_{j:02d}.wav"
            sf.write(os.path.join(self.out, rel), x, FS, subtype="PCM_16")
            self.base.append((self.corpus, s, f"{j:02d}", rel, text, f"sex={sex}"))
            if na <= j < na + nw:
                world_copies(os.path.join(self.out, rel), s, f"{j:02d}", self.out, self.world, sex, self.arm, text)

    def close(self):
        PR.write(self.out, self.base, self.world, self.counts)


def phone(lst, work, out):
    import soundfile as sf

    sys.path.insert(0, os.path.join(HERE, "../livevq"))
    from phone_prep import read_list, session_clips

    want = read_list(lst)
    rows = [l.rstrip("\n").split("\t") for l in open(os.path.join(work, "manifest.tsv"), encoding="utf-8") if l.strip()]
    o = Out(out, "phone", "commonvoice")
    for s, rs in sorted(session_clips(rows, want).items()):
        units = []
        for r in rs:
            x, fs = sf.read(os.path.join(work, r[3]), dtype="float64", always_2d=True)
            units.append((PR.clean(r[4]), PR.to16k(x, fs)))
        o.speaker(s, want[s]["sex"], units)
    o.close()


def shard_of(d, split, shard):
    k, n = map(int, shard.split("/"))
    return {s for i, s in enumerate(sorted(s for sx in ("F", "M") for s in d[split][sx])) if i % n == k}


def free(lst, split, out, shard):
    assert split == "explore", "the free arm has no confirm speakers in this study"
    d = json.load(open(lst))
    mine = shard_of(d, split, shard)
    segs = PR.edacc_segments(mine)
    o = Out(out, "free", "edacc")
    for s in sorted(mine):
        o.speaker(s, d["sex"][s], PR.pseudo_utts(sorted(segs[s], key=lambda r: r[0])))
    o.close()


def clean(lst, split, out, shard):
    import soundfile as sf

    sys.path.insert(0, os.path.join(HERE, "../../crates/pipeline/adapters"))
    import librispeech as ls

    d = json.load(open(lst))
    mine = shard_of(d, split, shard)
    utts = {s: {} for s in mine}
    for path in ls.hf_files("train-clean-360"):
        if not {str(v) for v in ls.hf_open(path).read(columns=["speaker_id"]).column(0).to_pylist()} & mine:
            continue
        pf, dest = ls.hf_download(path, os.path.join(out, "raw"))
        for g in range(pf.metadata.num_row_groups):
            for r in pf.read_row_group(g).to_pylist():
                if str(r["speaker_id"]) in mine:
                    utts[str(r["speaker_id"])].setdefault(str(r["chapter_id"]), {})[r["id"]] = (PR.clean(r["text"]), r["audio"]["bytes"])
        pf.close()
        os.remove(dest)
        print("file", flush=True)
    o = Out(out, "clean", "librispeech")
    for s in sorted(mine):
        units = []
        for ch in sorted(utts[s], key=lambda c: hashlib.sha256(f"20261222:livereso2:{c}".encode()).hexdigest()):
            units = []
            for u in sorted(utts[s][ch]):
                text, b = utts[s][ch][u]
                x, fs = sf.read(io.BytesIO(b), dtype="float64", always_2d=True)
                units.append((text, PR.to16k(x, fs)))
            if takes([len(x) / FS for _, x in units], N_A["clean"], N_WORLD["clean"]):
                break
        o.speaker(s, d["sex"][s], units)
    o.close()


if __name__ == "__main__":
    {"phone": phone, "free": free, "clean": clean}[sys.argv[1]](*sys.argv[2:])
