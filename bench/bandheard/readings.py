"""Takes of the narrow-band Heard as study (docs/research/prereg-band-heard.md): one long and one short reading per speaker.

    python3 -I readings.py vctk  WORK OUT       # WORK from bench/rejection/fetch_vctk.py ... 48000 (mic1 is used)
    python3 -I readings.py libri SUBSET OUT     # LibriSpeech from OpenSLR, speakers.json ("more": Amendment 1)
    python3 -I readings.py cv    WORK OUT       # crates/pipeline/adapters/commonvoice.py --sessions output (private job only)

Long: whole sentences, utterances or clips of one sitting until at least 34 s (one reading of an app text); VCTK: the six Rainbow
sentences. Short: the first of the same units until at least 15 s; VCTK: the first three sentences. Each take has a word graph of
its own text. Helpers and the session rule are those of bench/rejection/takes.py."""

import json, os, re, sys, tarfile, urllib.request

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
sys.path.insert(0, os.path.join(HERE, "..", "rejection"))
import takes as T  # noqa: E402

LONG_S, SHORT_S = 34.0, 15.0
# Part 2 only (few vowels): the first units of the same reading that reach these lengths
BRIEF = {"8s": 8.0, "5s": 5.0} if os.environ.get("PART2") else {}


def upto(units, rate, seconds):
    """The first units that reach `seconds`, or None. A unit is (samples, text)."""
    n, t = 0, 0.0
    for x, _ in units:
        n, t = n + 1, t + len(x) / rate
        if t >= seconds:
            return units[:n]
    return None


def emit(o, group, spk, rate, long, short):
    brief = [(k, upto(long, rate, s) if long else None) for k, s in BRIEF.items()]
    for name, units in (("long", long), ("short", short), *brief):
        if units is None:
            o.count(f"no {name} take {group}")
            continue
        o.take(
            f"{group}_{spk}_{name}",
            group,
            spk,
            np.concatenate([x for x, _ in units]),
            rate,
            text=" ".join(t for _, t in units),
        )


def vctk(work, o):
    text = open(
        os.path.join(ROOT, "crates/align/data/rainbow.txt"), encoding="utf-8"
    ).read()
    sent = [s.lower() for s in re.findall(r"[^.]+\.", text)]
    assert len(sent) == len(T.RAINBOW)
    for spk in json.load(open(os.path.join(HERE, "speakers.json")))["vctk"]:
        units, rate = [], None
        for n, s in zip(T.RAINBOW, sent):
            p = os.path.join(work, "wav", f"{spk}_{n:03d}_mic1.wav")
            if os.path.exists(p):
                rate, x = T.read_wav(p)
                units.append((x, s))
        if len(units) < len(sent):
            o.count("skipped vctk: not all six sentences")
            continue
        emit(o, "vctk", spk, rate, units, units[:3])


def libri(subset, o):
    d = json.load(open(os.path.join(HERE, "speakers.json")))
    if subset.startswith("fresh"):  # docs/research/prereg-band-check-2.md
        d = json.load(open(os.path.join(HERE, "..", "bandcheck", "speakers2.json")))
        want, subset = set(d[subset]), "train-other-500"
    elif subset in ("more", "part2"):
        want, subset = set(d[subset]), "train-clean-360"
    else:
        want = set(d["librispeech"][subset])
    chapters, trans, seen = {}, {}, set()

    def flush(spk):
        """The first chapter (id order) that is long enough."""
        for ch in sorted(chapters, key=int):
            units, t = [], 0.0
            for u, b in sorted(chapters[ch], key=lambda q: int(q[0].split("-")[-1])):
                text = trans.get(u, "").strip().lower()
                if t >= LONG_S or not T.in_vocab(text):
                    continue
                x = T.flac16(b)
                units.append((x, text))
                t += len(x) / T.FS
            if t >= LONG_S:
                emit(
                    o,
                    "libri",
                    spk,
                    T.FS,
                    upto(units, T.FS, LONG_S),
                    upto(units, T.FS, SHORT_S),
                )
                return
        o.count("speakers without a take libri")

    # the archives list a speaker's chapters one after the other; only one speaker's audio is held at a time
    now = None
    resp = urllib.request.urlopen(T.LIBRI.format(subset=subset), timeout=300)
    with tarfile.open(fileobj=resp, mode="r|gz") as tf:
        for m in tf:
            p = m.name.split("/")
            if len(p) != 5 or not m.isfile():
                continue
            if p[2] != now:
                if now in want:
                    flush(now)
                    seen.add(now)
                    chapters, trans = {}, {}
                    if seen == want:
                        break
                now = p[2]
                if now in seen:
                    raise SystemExit("a speaker's files are not together")
            if now not in want:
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
                chapters.setdefault(p[3], []).append((p[4][:-5], data))
        else:
            if now in want:
                flush(now)
                seen.add(now)
    if seen != want:
        raise SystemExit(f"{len(want - seen)} speakers missing from {subset}")


def cv(work, o):
    fold = {
        s["speaker"]: str(s["fold"])
        for s in json.load(
            open(os.path.join(ROOT, "data/splits/m3_speakers_commonvoice.json"))
        )["speakers"]
    }
    by = {}
    for line in open(os.path.join(work, "manifest.tsv"), encoding="utf-8"):
        f = line.rstrip("\n").split("\t")
        if len(f) < 6:
            continue
        meta = dict(kv.split("=", 1) for kv in f[5].split(";") if "=" in kv)
        m = T.CLIP.fullmatch(f[2])
        if not m or fold.get(f[1]) not in ("0", "1", "2", "3"):
            raise SystemExit("unexpected clip name or speaker in the manifest")
        by.setdefault(f[1], {}).setdefault(
            int(meta["session"]), {"n": int(meta["session_clips"]), "clips": []}
        )["clips"].append((int(m.group(1)), os.path.join(work, f[3]), f[4]))
    for spk in sorted(by):
        k = sorted(by[spk], key=lambda s: (-by[spk][s]["n"], s))[0]
        units, rate, t = [], None, 0.0
        for _, path, text in sorted(by[spk][k]["clips"]):
            if t >= LONG_S or not T.in_vocab(text):
                continue
            r, x = T.read_wav(path)
            rate = rate or r
            if r == rate:
                units.append((x, text))
                t += len(x) / r
        emit(
            o,
            "cv",
            spk,
            rate,
            upto(units, rate, LONG_S) if units else None,
            upto(units, rate, SHORT_S) if units else None,
        )


def main():
    kind, src, out = sys.argv[1:4]
    o = T.Out(out)
    {"vctk": vctk, "libri": libri, "cv": cv}[kind](src, o)
    o.close()


if __name__ == "__main__":
    main()
