"""Audio of the live pitch research: python3 -I bench/livepitch/fetch.py bench/livepitch/speakers.json WORK
Speech: LibriSpeech dev-other (CC BY 4.0, openslr.org/12), streamed once; per listed speaker the first chapter (sorted) with at least
N_UTT utterances, its first N_UTT utterances (sorted by id), joined with SILENCE_S of digital silence into one session WAV (16 kHz, mono):
WORK/speech/<split>/<spk>.wav.
Noise: DEMAND (CC BY 4.0, zenodo record 1227121), 16 kHz, channel 1 of each environment: WORK/noise/<split>/<ENV>.wav. Environments split
by rule below (explore: the first of each DEMAND category, alphabetically; confirm: the rest). Nothing is written inside the checkout."""

import io, json, os, sys, tarfile, urllib.request, zipfile
import numpy as np
import soundfile as sf

URL = "https://www.openslr.org/resources/12/dev-other.tar.gz"
DEMAND = "https://zenodo.org/records/1227121/files/{}_16k.zip?download=1"
N_UTT = 4
SILENCE_S = 0.6
# DEMAND 16 kHz environments by category (D domestic, N nature, O office, P public, S street, T transport); SCAFE has no 16 kHz zip.
ENVS = {
    "D": ["DKITCHEN", "DLIVING", "DWASHING"],
    "N": ["NFIELD", "NPARK", "NRIVER"],
    "O": ["OHALLWAY", "OMEETING", "OOFFICE"],
    "P": ["PCAFETER", "PRESTO", "PSTATION"],
    "S": ["SPSQUARE", "STRAFFIC"],
    "T": ["TBUS", "TCAR", "TMETRO"],
}
NOISE_SPLIT = {
    "explore": [v[0] for v in ENVS.values()],
    "confirm": [e for v in ENVS.values() for e in v[1:]],
}


def speech(lst, work):
    want = {
        s: ("explore" if s in lst["explore"]["F"] + lst["explore"]["M"] else "confirm")
        for s in lst["sex"]
    }
    got = {}
    r = urllib.request.urlopen(
        urllib.request.Request(URL, headers={"User-Agent": "vocalotl-research"}),
        timeout=600,
    )
    with tarfile.open(fileobj=r, mode="r|gz") as t:
        for m in t:
            p = m.name.split("/")
            if len(p) == 5 and m.isfile() and p[2] in want and p[4].endswith(".flac"):
                got.setdefault(p[2], {}).setdefault(p[3], {})[p[4][:-5]] = (
                    t.extractfile(m).read()
                )
    for spk, split in sorted(want.items()):
        chs = sorted(c for c, u in got.get(spk, {}).items() if len(u) >= N_UTT)
        ch = chs[0]
        parts = []
        for u in sorted(got[spk][ch])[:N_UTT]:
            x, fs = sf.read(io.BytesIO(got[spk][ch][u]), dtype="float32")
            assert fs == 16000
            parts += [x, np.zeros(int(SILENCE_S * fs), np.float32)]
        os.makedirs(f"{work}/speech/{split}", exist_ok=True)
        sf.write(
            f"{work}/speech/{split}/{spk}.wav",
            np.concatenate([np.zeros(int(SILENCE_S * 16000), np.float32)] + parts),
            16000,
            subtype="PCM_16",
        )
        print("speech", split, spk, ch, flush=True)


def noise(work, which):
    for split, envs in NOISE_SPLIT.items():
        if which and split != which:
            continue
        os.makedirs(f"{work}/noise/{split}", exist_ok=True)
        for e in envs:
            out = f"{work}/noise/{split}/{e}.wav"
            if os.path.exists(out):
                continue
            tmp = f"{work}/noise/{e}.zip"
            urllib.request.urlretrieve(DEMAND.format(e), tmp)
            with zipfile.ZipFile(tmp) as z:
                name = [n for n in z.namelist() if n.endswith("ch01.wav")][0]
                x, fs = sf.read(io.BytesIO(z.read(name)), dtype="float32")
            os.remove(tmp)
            assert fs == 16000
            sf.write(out, x, fs, subtype="PCM_16")
            print("noise", split, e, len(x) / fs, flush=True)


if __name__ == "__main__":
    lst = json.load(open(sys.argv[1]))
    work = sys.argv[2]
    what = sys.argv[3] if len(sys.argv) > 3 else "all"
    if what in ("all", "speech"):
        speech(lst, work)
    if what in ("all", "noise", "noise-explore", "noise-confirm"):
        noise(work, what.split("-")[1] if "-" in what else None)
