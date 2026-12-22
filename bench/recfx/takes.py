"""Clean takes of the recording-problems study (docs/research/prereg-recording-problems.md). No audio enters the checkout.

    python3 -I takes.py vctk  SPEAKERS.json SET VCTK_WORK OUT     # VCTK_WORK from bench/livetrack/fetch_vctk.py (16 kHz WAVs, texts.json)
    python3 -I takes.py libri SPEAKERS.json SET OUT               # streams LibriSpeech dev-clean / dev-other from OpenSLR

SET: explore | confirm. `--shard i/n`: only the speakers at list index i mod n. Writes OUT/clean/<id>.npy (float32, 16 kHz) and OUT/takes.json {id: {corpus, sex, units: [[start_s, end_s, text]]}}.

VCTK take: the app's text, Rainbow sentences 006-011 that exist (as the passage-shift and same-day studies), 0.5 s of room
tone before, between and after (white noise at -65 dBFS rms, seeded by the speaker id: the corpus files are silence-trimmed,
so they have no pauses; -65 dBFS is the room tone of the hum experiment, crates/pipeline `--synth-noise-db` default).
LibriSpeech take: the speaker's chapter with the most audio, utterances in reading order from the first until at least 34 s
(take a of bench/vq_sameday/libri_halves.py), joined end to end (LibriSpeech utterances are cut at pauses and keep the
recording's own floor)."""

import hashlib, io, json, os, subprocess, sys, tarfile, urllib.request, wave

import numpy as np

FS = 16000
RAINBOW_APP = range(6, 12)
GAP_S, TONE_DB, MIN_S = 0.5, -65.0, 34.0
LIBRI = "https://openslr.elda.org/resources/12/{subset}.tar.gz"


def seed_of(s):
    return int(hashlib.sha256(s.encode()).hexdigest()[:8], 16)


def read_wav16(p):
    with wave.open(p) as w:
        assert (
            w.getframerate() == FS and w.getnchannels() == 1 and w.getsampwidth() == 2
        ), p
        return (
            np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float32)
            / 32768.0
        )


def tone(n, rng):
    return (10 ** (TONE_DB / 20) * rng.standard_normal(n)).astype(np.float32)


def vctk(lst, sel, work, out):
    if not os.path.exists(os.path.join(work, "texts.json")):
        return {}
    texts = json.load(open(os.path.join(work, "texts.json")))
    takes = {}
    for k, spk in enumerate(lst["vctk"][sel]):
        if SHARD and k % SHARD[1] != SHARD[0]:
            continue
        rng = np.random.default_rng(seed_of("tone:" + spk))
        parts, units, t = [tone(int(GAP_S * FS), rng)], [], GAP_S
        for n in RAINBOW_APP:
            k = f"{spk}_{n:03d}"
            p = os.path.join(work, "wav", k + ".wav")
            if k not in texts or not os.path.exists(p):
                continue
            x = read_wav16(p)
            units.append([t, t + len(x) / FS, texts[k]])
            parts += [x, tone(int(GAP_S * FS), rng)]
            t += len(x) / FS + GAP_S
        if not units:
            print("no audio", spk)
            continue
        np.save(os.path.join(out, "clean", spk + ".npy"), np.concatenate(parts))
        takes[spk] = {"corpus": "vctk", "sex": lst["vctk"]["sex"][spk], "units": units}
    return takes


def flac16(b):
    r = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            "pipe:0",
            "-ac",
            "1",
            "-ar",
            str(FS),
            "-f",
            "s16le",
            "pipe:1",
        ],
        input=b,
        capture_output=True,
        check=True,
    )
    return np.frombuffer(r.stdout, "<i2").astype(np.float32) / 32768.0


def libri(lst, sel, out):
    L = lst["librispeech"]
    want = set(L[sel])
    if SHARD:
        i, n = SHARD
        want = {s for k, s in enumerate(L[sel]) if k % n == i}
    takes = {}
    for subset in sorted({L["subset"][s] for s in want}):
        audio, trans = {}, {}
        resp = urllib.request.urlopen(LIBRI.format(subset=subset), timeout=300)
        with tarfile.open(fileobj=resp, mode="r|gz") as tf:
            for m in tf:
                p = m.name.split("/")
                if not m.isfile() or len(p) != 5 or p[2] not in want:
                    continue
                data = tf.extractfile(m).read()
                if p[4].endswith(".trans.txt"):
                    trans.update(
                        dict(
                            l.split(" ", 1)
                            for l in data.decode("utf-8").splitlines()
                            if " " in l
                        )
                    )
                elif p[4].endswith(".flac"):
                    audio.setdefault(p[2], {}).setdefault(p[3], []).append(
                        (p[4][:-5], data)
                    )
        for spk in sorted(audio, key=int):
            chs = {ch: sorted(v) for ch, v in audio[spk].items()}
            dec = {
                ch: [(u, flac16(b)) for u, b in v if u in trans]
                for ch, v in chs.items()
            }
            dur = {ch: sum(len(x) for _, x in v) / FS for ch, v in dec.items()}
            ch = sorted(dec, key=lambda c: (-dur[c], int(c)))[0]
            items = sorted(dec[ch], key=lambda x: int(x[0].split("-")[-1]))
            parts, units, t = [], [], 0.0
            for u, x in items:
                units.append([t, t + len(x) / FS, trans[u].strip().lower()])
                parts.append(x)
                t += len(x) / FS
                if t >= MIN_S:
                    break
            if t < MIN_S:
                print("too short", spk)
                continue
            np.save(os.path.join(out, "clean", spk + ".npy"), np.concatenate(parts))
            takes[spk] = {
                "corpus": "librispeech",
                "sex": L["sex"][spk],
                "units": units,
                "chapter": ch,
            }
    missing = sorted(want - set(takes))
    if missing:
        print("missing", len(missing))
    return takes


SHARD = None


def main():
    global SHARD
    if "--shard" in sys.argv:
        k = sys.argv.index("--shard")
        SHARD = tuple(int(v) for v in sys.argv[k + 1].split("/"))
        del sys.argv[k : k + 2]
    kind, lst, sel = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]
    out = sys.argv[-1]
    os.makedirs(os.path.join(out, "clean"), exist_ok=True)
    tk = vctk(lst, sel, sys.argv[4], out) if kind == "vctk" else libri(lst, sel, out)
    p = os.path.join(out, "takes.json")
    old = json.load(open(p)) if os.path.exists(p) else {}
    old.update(tk)
    json.dump(old, open(p, "w"), indent=0, sort_keys=True)
    print(kind, sel, "takes", len(tk))


if __name__ == "__main__":
    main()
