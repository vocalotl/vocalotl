"""Audio of round 5 of the live pitch line (docs/research/prereg-live-pitch-round5.md; as round 4's fetch4.py, new speakers and noise):
   python3 bench/livepitch/fetch5.py bench/livepitch/speakers5.json WORK explore|confirm
Speech: LibriSpeech train-clean-360 / train-other-500 (CC BY 4.0) from the Hugging Face parquet copy of openslr/librispeech_asr (the same
audio; crates/pipeline/adapters/librispeech.py), read by HTTP range: only the row groups that hold a listed speaker. Per speaker of the set:
the first chapter (sorted) with at least N_UTT utterances (else the chapter with the most, the first of equals), its first N_UTT utterances
(sorted by id), joined with SILENCE_S of digital silence (and SILENCE_S before the first) into one session WAV (16 kHz, mono).
Noise: DEMAND (CC BY 4.0, zenodo record 1227121), channel 6, never used before (rounds 1-4: 1, 16, 8 and 4, 12; the aligner's noise pool
and the breathiness studies: 1). SCAFE from the 48 kHz zip, resampled to 16 kHz; always confirm. The other 16 kHz environments ordered by
sha256("20261222:livepitch5:<ENV>"): the first 6 explore, the rest confirm. WORK/noise/<set>/<ENV>.wav holds seconds 200 to the end.
Nothing is written inside the checkout; the log holds counts only."""
import hashlib, io, json, os, sys, zipfile
import numpy as np
import soundfile as sf

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../crates/pipeline/adapters"))
import common  # noqa: E402
import librispeech as ls  # noqa: E402

N_UTT = 12
SILENCE_S = 0.6
RATE = 16000
DEMAND = "https://zenodo.org/records/1227121/files/{}_{}k.zip?download=1"
ENVS16 = ["DKITCHEN", "DLIVING", "DWASHING", "NFIELD", "NPARK", "NRIVER", "OHALLWAY", "OMEETING", "OOFFICE", "PCAFETER", "PRESTO",
          "PSTATION", "SPSQUARE", "STRAFFIC", "TBUS", "TCAR", "TMETRO"]
_order = sorted(ENVS16, key=lambda e: hashlib.sha256(f"20261222:livepitch5:{e}".encode()).hexdigest())
NOISE_SPLIT = {"explore": _order[:6], "confirm": _order[6:] + ["SCAFE"]}
CHANNEL = {"explore": "ch06", "confirm": "ch06"}
SEG_FROM_S = 200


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
    n = 0
    for spk in sorted(want):
        have = got[spk]
        ch = ([c for c in sorted(have) if len(have[c]) >= N_UTT] or [max(sorted(have), key=lambda c: len(have[c]))])[0]
        parts = [np.zeros(int(SILENCE_S * RATE), np.float32)]
        for u in sorted(have[ch])[:N_UTT]:
            x, fs = sf.read(io.BytesIO(have[ch][u]), dtype="float32")
            assert fs == RATE
            parts += [x, np.zeros(int(SILENCE_S * RATE), np.float32)]
        sf.write(f"{work}/speech/{st}/{spk}.wav", np.concatenate(parts), RATE, subtype="PCM_16")
        n += 1
    print("sessions", st, n, "of", len(want), flush=True)
    assert n == len(want)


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
            name = [n for n in z.namelist() if n.endswith(CHANNEL[st] + ".wav")][0]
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
