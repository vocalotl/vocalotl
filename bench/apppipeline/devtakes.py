"""One long reading per public development speaker, with its text: the input of compare.mjs.

    python3 -I devtakes.py vctk  WORK OUT     # WORK from bench/rejection/fetch_vctk.py ... 48000
    python3 -I devtakes.py libri SUBSET OUT   # dev-clean or dev-other, from OpenSLR

The speakers are the first of the narrow-band study's list that are not test speakers of data/splits/m3_speakers.json;
the takes are that study's long takes (bench/bandheard/readings.py)."""

import json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "bandheard"))
sys.path.insert(0, os.path.join(HERE, "..", "rejection"))
import readings as R  # noqa: E402
import takes as T  # noqa: E402

PER_SET = {"vctk": 30, "dev-clean": 8, "dev-other": 22}
STUDY = os.path.join(HERE, "..", "bandheard", "speakers.json")
SPLIT = os.path.join(HERE, "..", "..", "data", "splits", "m3_speakers.json")


def speakers(name):
    """The first speakers of the set that sit in a development fold."""
    study = json.load(open(STUDY))
    listed = study["vctk"] if name == "vctk" else study["librispeech"][name]
    corpus = "vctk" if name == "vctk" else "librispeech"
    dev = {
        str(s["speaker"])
        for s in json.load(open(SPLIT))["speakers"]
        if s["corpus"] == corpus and str(s["fold"]) not in ("test", "excluded")
    }
    return [s for s in sorted(listed) if str(s) in dev][: PER_SET[name]]


class Out(T.Out):
    """Long takes only, each with the text it reads."""

    def take(self, tid, group, speaker, x, rate, text=None, **kw):
        if not tid.endswith("_long"):
            return
        super().take(tid, group, speaker, x, rate, text=text, **kw)
        self.rows[-1]["text"] = text


def main():
    kind, src, out = sys.argv[1:4]
    name = "vctk" if kind == "vctk" else src
    pick = speakers(name)
    if len(pick) < PER_SET[name]:
        raise SystemExit(f"only {len(pick)} development speakers in {name}")
    study = json.load(open(STUDY))
    if kind == "vctk":
        study["vctk"] = pick
    else:
        study["librispeech"][src] = pick
    # the readers of readings.py take their speakers from the file next to them
    R.HERE = out
    os.makedirs(out, exist_ok=True)
    json.dump(study, open(os.path.join(out, "speakers.json"), "w"))
    o = Out(out)
    {"vctk": R.vctk, "libri": R.libri}[kind](src, o)
    o.close()


if __name__ == "__main__":
    main()
