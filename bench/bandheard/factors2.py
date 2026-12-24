"""The range against the next take instead of the usual voice (docs/research/prereg-heard-factors.md, Amendment 1).

    python3 -I factors2.py OUT.md OUT.json --sessions sessions_dev_*.jsonl --rows ROWS.jsonl ...

Everything not said here is factors.py."""

import json, math, sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import factors as T  # noqa: E402

GRID = [round(0.5 + 0.05 * i, 2) for i in range(51)]
ONE = GRID.index(1.0)
LENGTHS = {"all sessions": None, "sessions of 15 to 60 s": (15, 60)}
MEANINGS = ("usual voice", "next take")
LEAST = 50  # speakers of a group with sessions of this length, or it is not judged


def case_holds(heard, people, errors, meaning):
    """As factors.case_holds. next take: both takes carry the error of a real session, two different ones of one speaker."""
    rng, out = np.random.default_rng(T.SEED), {"F": [], "M": []}
    for key, (label, items) in people.items():
        seen = []
        for usual, now, drop in items:
            for _ in range(max(1, T.ERRORS // len(items))):
                mine = errors[label][rng.integers(len(errors[label]))]
                i, j = rng.permutation(len(mine))[:2]
                e, other = mine[i], heard.z(T.values(usual))
                if meaning == "next take":
                    real = math.sqrt((len(mine) - 1) / len(mine))  # as measured
                    e, other = e * real, other + mine[j] * real
                there = heard.place(other, usual["vLnS"])
                here = heard.place(heard.z(T.values(now, drop)) + e, now["vLnS"], GRID)
                if there and here:
                    seen.append(T.holds(here, there[0]))
        if seen:
            out[label].append((key[0] == "cv", np.mean(seen, axis=0)))
    return out


def factor(shares):
    both = np.mean(
        [np.mean([s for _, s in g], axis=0) for g in shares.values()], axis=0
    )
    ok = np.flatnonzero(both >= T.HOLD - 1e-9)
    return GRID[ok[0]] if len(ok) else None


def row(names, shares, w):
    cells = []
    for i in (ONE, GRID.index(w) if w else len(GRID) - 1):
        for g in "FM":
            parts = [
                (round(sum(s)), len(s))
                for private in (False, True)
                for s in [[x[i] for p, x in shares[g] if p == private]]
            ]
            cells.append(T.P.share(*parts))
    w = "none" if w is None else f"{w:.2f}"
    return "| " + " | ".join([*names, w, *cells]) + " |"


def main():
    a = T.arguments()
    heard, people = T.Heard(), T.takes(T.read(a.rows))
    md = [
        "| Errors from | Range has to hold | Case | Factor | Women, factor 1 | Men, factor 1 | Women, with it | Men, with it |",
        "|" + "---|" * 8,
    ]
    js, sizes = {}, []
    for length, limits in LENGTHS.items():
        errors = T.session_errors(a.sessions, speech=limits)
        n = {g: len(errors[g]) for g in "FM"}
        sizes.append(
            f"{length}: {T.P.tens(0, n['F'])} women, {T.P.tens(0, n['M'])} men"
        )
        if min(n.values()) < LEAST:
            continue
        js[length] = {}
        for meaning in MEANINGS:
            js[length][meaning] = {}
            for case in T.CASES:
                shares = case_holds(heard, people[case], errors, meaning)
                w = js[length][meaning][case] = factor(shares)
                md.append(row((length, meaning, case), shares, w))
    md += ["", "Speakers with two sessions or more. " + "; ".join(sizes) + "."]
    Path(a.md).write_text("\n".join(md) + "\n")
    Path(a.json).write_text(json.dumps(js, indent=1) + "\n")


if __name__ == "__main__":
    main()
