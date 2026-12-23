#!/usr/bin/env python3
"""Fresh Common Voice 28.0 speakers of the live breathiness round 5: round 4's draw (../livebreath4/draw28.py: same rule, same private copy)
with its own seed, release and sizes, and with every speaker of an earlier private list left out, round 4's candidates included.

  draw5.py extract --work DIR --earlier LIST [--earlier ...]     env: GH_TOKEN (vocalotl-data)
  draw5.py lock CANDIDATES.tsv PAIRS.json OUT.tsv

A LIST is any private speaker list: its hashed ids are the words of 16 hexadecimal digits. Prints counts only."""

import os, re, sys

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../livebreath4")
)
import draw28 as D  # noqa: E402

D.REL = "cv-livebreath5"
D.SEED = "20261223:livebreath5"
D.N_EXPLORE, D.N_CONFIRM = 46, 134  # candidates per sex
D.KEEP = {"explore": 40, "confirm": 120}  # speakers per sex after the voice check
NOTES = "Live breathiness round 5: Common Voice 28.0 clips (explore and confirm in separate archives). Private, own use only; do not redistribute."


def read_ids(paths):
    out = set()
    for p in paths:
        with open(p, encoding="utf-8") as f:
            ids = set(re.findall(r"\b[0-9a-f]{16}\b", f.read()))
        if len(ids) < 20:
            raise SystemExit("an earlier list holds no hashed ids")
        out |= ids
    return out


def main(argv):
    if argv[0] == "extract":
        earlier = read_ids([b for a, b in zip(argv, argv[1:]) if a == "--earlier"])
        known = D.V.known_ids
        D.V.known_ids = lambda: known() | earlier
        D.read_ids = lambda _: earlier
        rel = D.S.Release(D.REL)
        rel.require_private()
        if not rel.exists():
            name = ["release", "create", D.REL, "-R", rel.repo, "--title", D.REL]
            rel.gh(*name, "--notes", NOTES)
    D.main(argv)


if __name__ == "__main__":
    main(sys.argv[1:])
