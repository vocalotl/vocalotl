"""Takes of DAPS (Mysore 2015, CC BY-NC 4.0) for the band check: the same sentences in the studio and on an iPhone or iPad in real rooms.

    python3 -I daps.py WORK_OF_DAPS_TAKES OUT       # bench/vq_device/daps_takes.py

Per reader and version one long and one short take, made of the sentences every version of the reader has, in reading order."""

import os, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "bandheard"))
import readings as R  # noqa: E402


def main():
    src, out = sys.argv[1:3]
    by = {}
    for line in open(os.path.join(src, "manifest.tsv"), encoding="utf-8"):
        _, who, utt, wav, text = line.rstrip("\n").split("\t")[:5]
        reader, version = who.split("~")
        by.setdefault(reader, {}).setdefault(version, {})[utt.split("~")[0]] = (
            wav,
            text.lower(),
        )
    o = R.T.Out(out)
    for reader, versions in sorted(by.items()):
        both = set.intersection(*(set(v) for v in versions.values()))
        both = [u for u in sorted(both) if R.T.in_vocab(versions["clean"][u][1])]
        for version, utts in sorted(versions.items()):
            units = [
                (R.T.read_wav(os.path.join(src, utts[u][0]))[1], utts[u][1])
                for u in both
            ]
            for name, seconds in (("long", R.LONG_S), ("short", R.SHORT_S)):
                take = R.upto(units, R.T.FS, seconds)
                if take is None:
                    o.count(f"no {name} take")
                    continue
                o.take(
                    f"daps_{reader}_{version}_{name}",
                    "daps",
                    reader,
                    np.concatenate([x for x, _ in take]),
                    R.T.FS,
                    text=" ".join(t for _, t in take),
                )
                o.rows[-1]["as_is"] = version
    o.close()


if __name__ == "__main__":
    main()
