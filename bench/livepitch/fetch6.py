"""Audio of round 6 of the live pitch line (docs/research/prereg-live-pitch-round6.md):
   python3 bench/livepitch/fetch6.py WORK explore|confirm [all|speech|noise]
Speech: round 5's speakers and sessions (fetch5.py, speakers5.json: its 10 explore speakers, or its 20 confirm speakers, which no round
has fetched). Noise: DEMAND (CC BY 4.0, zenodo record 1227121), whole recordings, all environments, one channel per set: 10 explore, 14
confirm (rounds 1-5 and the other studies used 1, 4, 6, 8, 12 and 16). SCAFE, from the 48 kHz zip, in confirm only.
WORK/noise/<set>/<ENV>.wav. Nothing is written inside the checkout; the log holds counts only."""
import io, json, os, sys, zipfile
import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import fetch5  # noqa: E402
from fetch5 import DEMAND, ENVS16, RATE, common  # noqa: E402

CHANNEL = {"explore": "ch10", "confirm": "ch14"}


def noise(st, work):
    from scipy.signal import resample_poly

    os.makedirs(f"{work}/noise/{st}", exist_ok=True)
    for e in ENVS16 + (["SCAFE"] if st == "confirm" else []):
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
        sf.write(f"{work}/noise/{st}/{e}.wav", x, RATE, subtype="PCM_16")
        print("noise", st, e, round(len(x) / RATE, 1), flush=True)


if __name__ == "__main__":
    work, st = sys.argv[1], sys.argv[2]
    assert st in ("explore", "confirm")
    what = sys.argv[3] if len(sys.argv) > 3 else "all"
    if what in ("all", "noise"):
        noise(st, work)
    if what in ("all", "speech"):
        fetch5.speech(json.load(open(f"{HERE}/speakers5.json")), st, work)
