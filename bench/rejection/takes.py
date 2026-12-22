"""Good-faith readings for the rejection-rate study (docs/research/prereg-rejection-rate.md): WAV takes plus the manifest that
bench/rejection/assess.mjs reads. No audio enters the checkout; Common Voice takes stay inside the private job.

    python3 -I takes.py vctk  VCTK_WORK OUT                 # VCTK_WORK from fetch_vctk.py (mic1 and mic2, sentences 006-011)
    python3 -I takes.py libri SPEAKERS.json OUT             # LibriSpeech dev-clean / dev-other from OpenSLR (bench/recfx/speakers.json)
    python3 -I takes.py cv    CV_WORK OUT                   # CV_WORK = crates/pipeline/adapters/commonvoice.py --sessions output

Every take is one reading of one text by one speaker on one device, at 16 kHz (VCTK, LibriSpeech) or the clip's own rate
(Common Voice), with the text it reads:
- VCTK: the app's Rainbow text (sentences 006-011 are its six sentences), all six present, abutted in order (the corpus is
  silence-trimmed; no synthetic pauses are added, so the voice-over-noise figure is whatever the trimmed edges give, often none).
  Run against the app's own Rainbow graph, and (mic1) against Storm, North Wind and Bakery: wrong-text readings, the guard.
- LibriSpeech: per speaker, chapters in id order, utterances in reading order, consecutive non-overlapping takes of at least
  34 s (about one Rainbow reading), at most 10 per speaker; an utterance with a word outside CMUdict (or a digit) is skipped,
  so the take's text has a graph. Run against a graph of its own transcript (`make_passage_graphs.py` rules).
- Common Voice: per speaker the largest session (clip-number gap rule; ties to the earlier), its clips in clip-number order,
  skipping clips with a word outside CMUdict or another sample rate, until at least 34 s; joined end to end (each clip keeps its
  own lead-in and tail). Speakers whose session gives less are counted and skipped.
Writes OUT/wav/<id>.wav, OUT/graph/<id>.graph, OUT/manifest.jsonl and OUT/build.json (counts only)."""

import json, os, re, subprocess, sys, tarfile, urllib.request, wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "crates", "align", "train"))
import common  # noqa: E402

FS = 16000
MIN_S = 34.0
PER_SPEAKER = 10
RAINBOW = range(6, 12)
CROSS = ["storm", "wind", "bakery"]
LIBRI = "https://openslr.elda.org/resources/12/{subset}.tar.gz"
CMU = None


def cmu():
    global CMU
    if CMU is None:
        CMU = common.load_cmudict(os.environ.get("CMUDICT", "cmudict.dict"))
    return CMU


def in_vocab(text):
    """Every word has a CMUdict entry and nothing is dropped by the word splitter (digits, symbols other than punctuation)."""
    if re.search(r"\d", text):
        return False
    ws = common.words_of(text)
    return bool(ws) and all(w in cmu() for w in ws)


def graph_of(text):
    return common.graph_text([cmu()[w] for w in common.words_of(text)]) + "\n"


def read_wav(p):
    with wave.open(p) as w:
        assert w.getnchannels() == 1 and w.getsampwidth() == 2, p
        return (
            w.getframerate(),
            np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float32)
            / 32768.0,
        )


def write_wav(p, x, rate):
    with wave.open(p, "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes((np.clip(x, -1, 1) * 32767).round().astype("<i2").tobytes())


class Out:
    def __init__(self, out):
        self.out = out
        for d in ("wav", "graph"):
            os.makedirs(os.path.join(out, d), exist_ok=True)
        self.rows, self.counts = [], {}

    def count(self, k, n=1):
        self.counts[k] = self.counts.get(k, 0) + n

    def take(self, tid, group, speaker, x, rate, text=None, passage=None, cross=None):
        wav = os.path.join(self.out, "wav", tid + ".wav")
        write_wav(wav, x, rate)
        row = {
            "id": tid,
            "group": group,
            "speaker": speaker,
            "wav": os.path.abspath(wav),
        }
        if passage:
            row["passage"] = passage
        else:
            g = os.path.join(self.out, "graph", tid + ".graph")
            open(g, "w").write(graph_of(text))
            row["graph"] = os.path.abspath(g)
        if cross:
            row["cross"] = cross
        self.rows.append(row)
        self.count(f"takes {group}")

    def close(self):
        with open(os.path.join(self.out, "manifest.jsonl"), "a") as f:
            for r in self.rows:
                f.write(json.dumps(r) + "\n")
        p = os.path.join(self.out, "build.json")
        old = json.load(open(p)) if os.path.exists(p) else {}
        for k, v in self.counts.items():
            old[k] = old.get(k, 0) + v
        json.dump(old, open(p, "w"), indent=1, sort_keys=True)
        print(json.dumps(self.counts, sort_keys=True))


def vctk(work, o):
    """VCTK_WORK/wav/<spk>_<nnn>_<mic>.wav (16 kHz as fetched for the rejection study; any one rate per take)."""
    have = {}
    for f in os.listdir(os.path.join(work, "wav")):
        m = re.fullmatch(r"(p\d+)_(\d{3})_(mic[12])\.wav", f)
        if m:
            have.setdefault((m.group(1), m.group(3)), {})[int(m.group(2))] = (
                os.path.join(work, "wav", f)
            )
    for (spk, mic), files in sorted(have.items()):
        if any(n not in files for n in RAINBOW):
            o.count(f"skipped vctk_{mic}: not all six Rainbow sentences")
            continue
        parts, rates = [], set()
        for n in RAINBOW:
            rate, x = read_wav(files[n])
            rates.add(rate)
            parts.append(x)
        assert len(rates) == 1, (spk, mic, rates)
        o.take(
            f"vctk_{mic}_{spk}",
            f"vctk_{mic}",
            spk,
            np.concatenate(parts),
            rates.pop(),
            passage="rainbow",
            cross=CROSS if mic == "mic1" else None,
        )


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


def libri(lst, o):
    L = lst["librispeech"]
    want = set(L["explore"]) | set(L["confirm"])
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
            k = 0
            for ch in sorted(audio[spk], key=int):
                parts, words, t = [], [], 0.0
                for u, b in sorted(
                    audio[spk][ch], key=lambda x: int(x[0].split("-")[-1])
                ):
                    if k >= PER_SPEAKER:
                        break
                    text = trans.get(u, "").strip().lower()
                    if not in_vocab(text):
                        o.count(f"utterances skipped libri_{subset}: out of vocabulary")
                        continue
                    x = flac16(b)
                    parts.append(x)
                    words.append(text)
                    t += len(x) / FS
                    if t >= MIN_S:
                        o.take(
                            f"libri_{subset}_{spk}_{k}",
                            f"libri_{subset}",
                            spk,
                            np.concatenate(parts),
                            FS,
                            text=" ".join(words),
                        )
                        k += 1
                        parts, words, t = [], [], 0.0
                # a chapter's remainder under 34 s is dropped (a take never spans two chapters: two sittings)
            if k == 0:
                o.count(f"speakers without a take libri_{subset}")
            o.count(f"speakers libri_{subset}")


CLIP = re.compile(r"common_voice_[A-Za-z0-9_-]+_(\d+)")


def cv(work, o):
    """Rows of the adapter's manifest.tsv: corpus, speaker (hashed), utt (clip name), wav, text, meta (session=k;session_clips=n)."""
    by = {}
    for line in open(os.path.join(work, "manifest.tsv"), encoding="utf-8"):
        f = line.rstrip("\n").split("\t")
        if len(f) < 6:
            continue
        meta = dict(kv.split("=", 1) for kv in f[5].split(";") if "=" in kv)
        m = CLIP.fullmatch(f[2])
        if not m:
            raise SystemExit("unexpected clip name in the manifest")
        by.setdefault(f[1], {}).setdefault(
            int(meta["session"]), {"n": int(meta["session_clips"]), "clips": []}
        )["clips"].append((int(m.group(1)), os.path.join(work, f[3]), f[4]))
    for spk in sorted(by):
        k = sorted(by[spk], key=lambda s: (-by[spk][s]["n"], s))[0]
        parts, words, t, rate = [], [], 0.0, None
        for _, path, text in sorted(by[spk][k]["clips"]):
            if not in_vocab(text):
                o.count("clips skipped cv: out of vocabulary")
                continue
            r, x = read_wav(path)
            if rate is None:
                rate = r
            if r != rate:
                o.count("clips skipped cv: another sample rate")
                continue
            parts.append(x)
            words.append(text)
            t += len(x) / r
            if t >= MIN_S:
                break
        o.count("speakers cv")
        if t < MIN_S:
            o.count("speakers skipped cv: under 34 s of in-vocabulary clips")
            continue
        o.take(
            f"cv_{spk}", "cv", spk, np.concatenate(parts), rate, text=" ".join(words)
        )


def main():
    kind, out = sys.argv[1], sys.argv[-1]
    o = Out(out)
    if kind == "vctk":
        vctk(sys.argv[2], o)
    elif kind == "libri":
        libri(json.load(open(sys.argv[2])), o)
    elif kind == "cv":
        cv(sys.argv[2], o)
    else:
        raise SystemExit("kind: vctk | libri | cv")
    o.close()


if __name__ == "__main__":
    main()
