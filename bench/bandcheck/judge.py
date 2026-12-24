"""Scoring of the band check (docs/research/prereg-band-check.md).

    python3 -I judge.py OUT.md OUT.json ROWS.jsonl [ROWS.jsonl ...]        # rows of join.py

The rule is rule.py: decide(features) -> {"high": bool, "low": bool}. Today's check is the finding of the app in the same row. Only
pooled figures leave this script; a share with under 10 takes on one side is given as a bound."""

import json, math, os, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "bandheard")]
import score as S  # noqa: E402

VOICES = ["soft s", "lisp", "few s", "dull voice"]
CUT = [
    "3.4 phone",
    "3.9 link",
    "4.7 steep",
    "5.5 steep",
    "3.4 gentle",
    "3.9 gentle",
    "4.7 gentle",
]
CUT += ["5.5 gentle", "3 soft", "4.5 soft", "3.9 gentle, hiss after"]
LOW = ["300 steep", "300 gentle", "200 gentle"]
SHIFT = 0.2  # Heard as moved by at least this: truly shifted
PITCH = 1.0  # semitones of the median pitch
MISSED, MISSED_HIGH, OF_TODAY = 0.10, 0.15, 0.5  # criterion 1 (and 4 without OF_TODAY)
REFUSED, APART = 0.03, 0.02  # criterion 2
VOICE, VOICE_APART = 0.05, 0.03  # criterion 3
NOISE = 0.05  # criterion 5
LEAST = 50  # takes a cell needs to be judged


def share(k, n):
    if not n:
        return "–"
    if k < 10:
        return f"under {math.ceil(1000 / n)} %" if n >= 20 else "too few"
    if n - k < 10:
        return f"over {math.floor(100 - 1000 / n)} %"
    return f"{100 * k / n:.0f} %"


def today(r):
    b = r["band"]
    return (
        b["status"] in ("suspect", "inconclusive")
        and b["edge"] is not None
        and b["edge"] < 5000
    )


def shift(p, v):
    r = p[v]
    if r["fatal"] or "at" not in r["arms"]["all"]:
        return None
    return S.clamp(r["arms"]["all"]["at"]) - S.clamp(p[S.FULL]["arms"]["all"]["at"])


def pitch_off(p, v):
    a, b = p[S.FULL], p[v]
    if b["fatal"] or a["values"]["f0_med"] is None or b["values"]["f0_med"] is None:
        return False
    return abs(b["values"]["f0_med"] - a["values"]["f0_med"]) >= PITCH


def upper(hits):
    """Upper end of the 95 % interval of a rate; hits: one list of 0/1 per person, people are drawn."""
    k = np.array([[sum(h), len(h)] for h in hits if h], float)
    if not len(k):
        return math.nan
    i = np.random.default_rng(S.SEED).integers(0, len(k), (S.DRAWS, len(k)))
    t = k[i].sum(1)
    return float(np.percentile(t[:, 0] / t[:, 1], 97.5))


def cell(ps, versions, counts, hit):
    """hit rate over the versions where counts(person, version) holds"""
    h = [[int(hit(p[v])) for v in versions if v in p and counts(p, v)] for p in ps]
    k, n = sum(map(sum, h)), sum(map(len, h))
    return {"k": k, "n": n, "rate": k / n if n else math.nan, "high": upper(h)}


def score(rows, decide, label):
    for r in rows:
        r["new"] = decide(r["f"])
    kept, dropped = S.people(rows, label)
    group = {
        (g, l): [p for q, p in kept.items() if p["label"] == g and q[2] == l]
        for g in "FM"
        for l in S.LENGTHS
    }
    any_ = lambda r: r["new"]["high"] or r["new"]["low"]
    moved = lambda p, v: (d := shift(p, v)) is not None and abs(d) >= SHIFT
    always = lambda p, v: True
    out = {}
    for key, ps in group.items():
        c = out[key] = {
            "missed": cell(ps, CUT + LOW, moved, lambda r: not any_(r)),
            "missed today": cell(ps, CUT + LOW, moved, lambda r: not today(r)),
            "refused": cell(ps, [S.FULL], always, any_),
            "refused today": cell(ps, [S.FULL], always, today),
            "pitch": cell(ps, CUT + LOW, pitch_off, lambda r: not r["new"]["low"]),
            "noise": cell(ps, ["noise 18"], always, any_),
        }
        for v in VOICES:
            c[v] = cell(ps, [v], always, any_)
            c[v + " today"] = cell(ps, [v], always, today)
        for v in CUT + LOW:
            c["found " + v] = cell(ps, [v], always, any_)
            c["found " + v + " today"] = cell(ps, [v], always, today)
            c["moved " + v] = cell(
                ps, [v], lambda p, w: shift(p, w) is not None, lambda r: True
            )
            c["moved " + v]["k"] = sum(moved(p, v) for p in ps if v in p)
    return out, dropped, kept


def verdicts(out):
    """{criterion: (holds, judged)}; not judged: a cell under LEAST takes."""
    keys, res = list(out), {}
    big = lambda *n: all(out[k][x]["n"] >= LEAST for k in keys for x in n)
    rate = lambda k, x: out[k][x]["rate"]
    apart = lambda x, most: all(
        abs(rate(("F", l), x) - rate(("M", l), x)) <= most for l in S.LENGTHS
    )
    res["1 missed"] = (
        all(
            rate(k, "missed") <= MISSED
            and out[k]["missed"]["high"] <= MISSED_HIGH
            and rate(k, "missed") <= OF_TODAY * rate(k, "missed today")
            for k in keys
        ),
        big("missed"),
    )
    res["2 good takes refused"] = (
        all(rate(k, "refused") <= REFUSED for k in keys) and apart("refused", APART),
        big("refused"),
    )
    res["3 voices taken for a microphone"] = (
        all(rate(k, v) <= VOICE for k in keys for v in VOICES)
        and all(apart(v, VOICE_APART) for v in VOICES),
        big(*VOICES),
    )
    # only the groups in which the pitch goes wrong often enough are judged; at least one is needed
    low = [k for k in keys if out[k]["pitch"]["n"] >= LEAST]
    res["4 wrong pitch not told"] = (
        all(
            rate(k, "pitch") <= MISSED and out[k]["pitch"]["high"] <= MISSED_HIGH
            for k in low
        ),
        bool(low),
    )
    res["5 noise taken for a cut"] = (
        all(rate(k, "noise") <= NOISE for k in keys),
        big("noise"),
    )
    return res


def labels():
    """The corpora's labels; DAPS names its readers f1 to f10 and m1 to m10."""
    d = S.labels()
    return d | {("daps", f"{g.lower()}{i}"): g for g in "FM" for i in range(1, 11)}


S.CORPUS["daps"] = "daps"


def daps_rows(rows):
    """One "person" per reader and device version: the studio version is the reference."""
    out = []
    for r in rows:
        if r["corpus"] == "daps":
            out.append(
                {**r, "variant": S.FULL if r["variant"] == "clean" else r["variant"]}
            )
    return out


def table(out, names, heads):
    md = [
        "| What | Takes | " + " | ".join(heads) + " |",
        "|" + "---|" * (2 + len(heads)),
    ]
    for title, new, old in names:
        for (g, l), c in out.items():
            a = c[new]
            row = f"| {title} | {'female' if g == 'F' else 'male'}, {l}, {S.tens(a['n'])} | {share(a['k'], a['n'])} |"
            md.append(
                row + (f" {share(c[old]['k'], c[old]['n'])} |" if old else " – |")
            )
    return md


def main():
    import rule

    out_md, out_json, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    rows = [json.loads(l) for f in files for l in open(f) if l.strip()]
    room = daps_rows(rows)
    rows = [r for r in rows if r["corpus"] != "daps"]
    lab = labels()
    out, dropped, _ = score(rows, rule.decide, lab)
    v = verdicts(out)
    md = ["## Criteria", "", "| Criterion | Outcome |", "|---|---|"]
    md += [
        f"| {k} | {'holds' if ok and j else 'fails' if j else 'not judged'} |"
        for k, (ok, j) in v.items()
    ]
    md += [
        "",
        "Left out: " + "; ".join(f"{k}: {S.tens(n)}" for k, n in dropped.items()) + ".",
        "",
    ]
    names = [
        ("shifted takes that slip through", "missed", "missed today"),
        ("good takes refused", "refused", "refused today"),
        *[(f"{x}: taken for a microphone", x, x + " today") for x in VOICES],
        ("wrong pitch, not told", "pitch", None),
        ("noise 18 dB taken for a cut", "noise", None),
    ]
    md += table(out, names, ["New", "Today"]) + [
        "",
        "## Each version: found, and share truly shifted",
        "",
    ]
    md += [
        "| Version | Takes | Shifted | Found, new | Found, today |",
        "|---|---|---|---|---|",
    ]
    for x in CUT + LOW:
        for (g, l), c in out.items():
            a, b, m = c["found " + x], c[f"found {x} today"], c["moved " + x]
            md.append(
                f"| {x} | {'female' if g == 'F' else 'male'}, {l}, {S.tens(a['n'])} | {share(m['k'], m['n'])} | "
                f"{share(a['k'], a['n'])} | {share(b['k'], b['n'])} |"
            )
    for c in sorted({r["corpus"] for r in rows}):
        part, _, _ = score([r for r in rows if r["corpus"] == c], rule.decide, lab)
        md += ["", f"## Good takes refused, {S.CORPUS[c]}", ""]
        md += table(part, [names[1]], ["New", "Today"])
    if room:
        for r in room:
            r["new"] = rule.decide(r["f"])
        kept, _ = S.people(room, lab)
        md += ["", "## Real devices: DAPS, 20 readers, both groups together", ""]
        md += ["| Takes on a device | Told, new | Told, today |", "|---|---|---|"]
        cells = {
            "shifted by 0.2 or more": [],
            "shifted by less than 0.1": [],
            "in between": [],
            "studio": [],
        }
        for p in kept.values():
            cells["studio"].append(p[S.FULL])
            for x in p:
                if x in ("label", S.FULL) or (d := shift(p, x)) is None:
                    continue
                name = (
                    "shifted by 0.2 or more"
                    if abs(d) >= SHIFT
                    else "shifted by less than 0.1"
                    if abs(d) < 0.1
                    else "in between"
                )
                cells[name].append(p[x])
        for name, rs in cells.items():
            n, a = len(rs), sum(r["new"]["high"] or r["new"]["low"] for r in rs)
            md.append(
                f"| {name}: {S.tens(n)} | {share(a, n)} | {share(sum(map(today, rs)), n)} |"
            )
    with open(out_md, "w") as f:
        f.write("\n".join(md) + "\n")
    with open(out_json, "w") as f:
        json.dump(
            {k: {"holds": ok and j, "judged": j} for k, (ok, j) in v.items()},
            f,
            indent=1,
        )


if __name__ == "__main__":
    main()
