"""The confirm places as raw f32 at 16 kHz: python3 -I bench/livebreath5/arte.py OUT NAME... (needs 7z, curl, soundfile, scipy)
ARTE database (Weisser et al. 2019), Zenodo record 2261633, CC BY 4.0: twelve places in Sydney, never opened in an earlier study here. One
archive per place, held to the sha256 of arte.sha256 before it is opened; its recording for two ears (`*_binaural_withEQ.wav`, 44.1 kHz;
equalised, so that the ear's own resonance is out), the left ear only. Which places count as rooms and which as places full of voices comes
from the database's descriptions alone (`study::ARTE_BABBLE`)."""

import hashlib, os, subprocess, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
URL = "https://zenodo.org/records/2261633/files/{}?download=1"
PLACES = {
    "ARTE_LIBRARY": "01_Library",
    "ARTE_OFFICE": "02_Office",
    "ARTE_CHURCH1": "03_Church_1",
    "ARTE_LIVING": "04_Living_Room",
    "ARTE_CHURCH2": "05_Church_2",
    "ARTE_CAFE1": "07_Cafe_1",
    "ARTE_CAFE2": "08_Cafe_2",
    "ARTE_DINNER": "09_Dinner_party",
    "ARTE_BALCONY": "10_Street_Balcony",
    "ARTE_STATION": "11_Train_station",
    "ARTE_FOOD1": "12_Food_Court_1",
    "ARTE_FOOD2": "13_Food_Court_2",
    "ARTE_DIFFUSE": "06_Diffuse_noise",  # to test this file with; no place, not in the study
}


def pinned():
    with open(os.path.join(HERE, "arte.sha256"), encoding="utf-8") as f:
        return {n: h for h, n in (l.split() for l in f)}


def recording(names):
    """The one recording among an archive's files: not the impulse response, not the copy without equalisation."""
    got = [n for n in names if n.endswith("_binaural_withEQ.wav") and "_RIR_" not in n]
    if len(got) != 1:
        raise SystemExit("an archive without its one recording")
    return got[0]


def fetch(name, out):
    import soundfile as sf
    from scipy.signal import resample_poly

    file = PLACES[name] + "_binaural.7z"
    with tempfile.TemporaryDirectory() as d:
        z = os.path.join(d, "z.7z")
        curl = "curl -sSL --fail --retry 8 --retry-all-errors -o".split()
        subprocess.run([*curl, z, URL.format(file)], check=True)
        with open(z, "rb") as f:
            if hashlib.sha256(f.read()).hexdigest() != pinned()[file]:
                raise SystemExit("an archive differs from the pinned one")
        subprocess.run(["7z", "e", "-y", "-bd", "-o" + d, z], check=True, stdout=subprocess.DEVNULL)  # fmt: skip
        x, fs = sf.read(os.path.join(d, recording(os.listdir(d))), dtype="float32", always_2d=True)  # fmt: skip
    y = resample_poly(x[:, 0], 160, 441).astype("<f4")
    # 30 s at least, and nowhere a second without any sound: a cut or empty file
    if (
        fs != 44100
        or len(y) < 30 * 16000
        or min(abs(y[i : i + 16000]).max() for i in range(0, len(y) - 16000, 16000))
        == 0
    ):  # fmt: skip
        raise SystemExit("a recording that is not as described")
    y.tofile(os.path.join(out, name + ".f32"))


if __name__ == "__main__":
    os.makedirs(sys.argv[1], exist_ok=True)
    for n in sys.argv[2:] or [n for n in PLACES if n != "ARTE_DIFFUSE"]:
        fetch(n, sys.argv[1])
