"""Audio of round 2 of the live pitch research (docs/research/prereg-live-pitch-smoothing-2.md):
   python3 bench/livepitch/fetch2.py bench/livepitch/speakers2.json WORK explore|confirm
Speech: LibriSpeech train-clean-360 / train-other-500 (CC BY 4.0) from the Hugging Face parquet copy of openslr/librispeech_asr (the same
audio; crates/pipeline/adapters/librispeech.py), read by HTTP range: only the row groups that hold a listed speaker. Per speaker of the set:
the first chapter (sorted) with at least N_UTT utterances, its first N_UTT utterances (sorted by id), joined with SILENCE_S of digital silence
(and SILENCE_S before the first) into one session WAV (16 kHz, mono): WORK/speech/<set>/<spk>.wav. As round 1 (bench/livepitch/fetch.py).
Noise: DEMAND (CC BY 4.0, zenodo record 1227121), channel 16 (round 1: channel 1); each zip is downloaded, read and deleted.
SCAFE (no 16 kHz zip; never used in round 1) from the 48 kHz zip, resampled to 16 kHz (scipy resample_poly 1/3); always confirm. The other
16 environments ordered by sha256("20261221:livepitch2:<ENV>"): the first 6 explore, the rest confirm (a new split; round 1 split by
category). WORK/noise/<set>/<ENV>.wav holds seconds 120 to the end (round 1's noise-only segment was 30-90 s). Nothing is written inside
the checkout."""
import hashlib, io, json, os, sys, zipfile
import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../crates/pipeline/adapters"))
import common  # noqa: E402
import librispeech as ls  # noqa: E402

N_UTT = 4
SILENCE_S = 0.6
RATE = 16000
DEMAND = "https://zenodo.org/records/1227121/files/{}_{}k.zip?download=1"
ENVS16 = ["DKITCHEN", "DLIVING", "DWASHING", "NFIELD", "NPARK", "NRIVER", "OHALLWAY", "OMEETING", "OOFFICE", "PCAFETER", "PRESTO",
          "PSTATION", "SPSQUARE", "STRAFFIC", "TBUS", "TCAR", "TMETRO"]
_order = sorted(ENVS16, key=lambda e: hashlib.sha256(f"20261221:livepitch2:{e}".encode()).hexdigest())
NOISE_SPLIT = {"explore": _order[:6], "confirm": _order[6:] + ["SCAFE"]}
SEG_FROM_S = 120


def speech(lst, st, work):
    want = {s: lst["subsets"][s] for sex in ("F", "M") for s in lst[st][sex]}
    got = {}
    for sub in sorted(set(want.values())):
        ids = {int(s) for s, v in want.items() if v == sub}
        for path in ls.hf_files(sub):
            pf = ls.hf_open(path)
            if not set(pf.read(columns=["speaker_id"]).column(0).to_pylist()) & ids:
                continue
            for g in range(pf.metadata.num_row_groups):
                if not set(pf.read_row_group(g, columns=["speaker_id"]).column(0).to_pylist()) & ids:
                    continue
                for r in pf.read_row_group(g, columns=["speaker_id", "chapter_id", "id", "audio"]).to_pylist():
                    if r["speaker_id"] in ids:
                        got.setdefault(str(r["speaker_id"]), {}).setdefault(str(r["chapter_id"]), {})[r["id"]] = r["audio"]["bytes"]
            print("file", path, flush=True)
    os.makedirs(f"{work}/speech/{st}", exist_ok=True)
    for spk in sorted(want):
        chs = sorted(c for c, u in got.get(spk, {}).items() if len(u) >= N_UTT)
        if not chs:
            print("no chapter", spk, flush=True)
            continue
        ch = chs[0]
        parts = [np.zeros(int(SILENCE_S * RATE), np.float32)]
        for u in sorted(got[spk][ch])[:N_UTT]:
            x, fs = sf.read(io.BytesIO(got[spk][ch][u]), dtype="float32")
            assert fs == RATE
            parts += [x, np.zeros(int(SILENCE_S * RATE), np.float32)]
        sf.write(f"{work}/speech/{st}/{spk}.wav", np.concatenate(parts), RATE, subtype="PCM_16")
        print("speech", st, spk, ch, flush=True)


def noise(st, work):
    from scipy.signal import resample_poly

    os.makedirs(f"{work}/noise/{st}", exist_ok=True)
    for e in NOISE_SPLIT[st]:
        k = 48 if e == "SCAFE" else 16
        tmp = f"{work}/noise/{e}.zip"
        with common.open_url(DEMAND.format(e, k)) as r, open(tmp, "wb") as f:
            while b := r.read(1 << 22):
                f.write(b)
        with zipfile.ZipFile(tmp) as z:
            name = [n for n in z.namelist() if n.endswith("ch16.wav")][0]
            x, fs = sf.read(io.BytesIO(z.read(name)), dtype="float32")
        os.remove(tmp)
        assert fs == k * 1000
        if k == 48:
            x = resample_poly(x, 1, 3).astype(np.float32)
        x = x[SEG_FROM_S * RATE :]
        sf.write(f"{work}/noise/{st}/{e}.wav", x, RATE, subtype="PCM_16")
        print("noise", st, e, round(len(x) / RATE, 1), flush=True)


if __name__ == "__main__":
    lst = json.load(open(sys.argv[1]))
    work, st = sys.argv[2], sys.argv[3]
    assert st in ("explore", "confirm")
    what = sys.argv[4] if len(sys.argv) > 4 else "all"
    if what in ("all", "noise"):
        noise(st, work)
    if what in ("all", "speech"):
        speech(lst, st, work)
