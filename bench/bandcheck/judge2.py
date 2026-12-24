"""Scoring of the second band check test (docs/research/prereg-band-check-2.md).

    python3 -I judge2.py OUT.md OUT.json ROWS.jsonl [ROWS.jsonl ...]        # rows of join.py, versions of make2.py

Cells, words and shares are those of judge.py. Only pooled figures leave this script, written by bench/private_out.py."""

import json, os, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import judge as J  # noqa: E402

S, P = J.S, J.P
CODECS = ["AMR phone", "AMR wideband phone"]
FEWER, SLIP = 0.05, 0.60  # criterion B


def fewer(ps):
    """Upper end of the 95 % interval of (missed, new) minus (missed, today); people are drawn."""
    k = []
    for p in ps:
        rs = [
            p[v]
            for v in J.CUT + J.LOW
            if v in p and (d := J.shift(p, v)) is not None and abs(d) >= J.SHIFT
        ]
        if rs:
            new = sum(not (r["new"]["high"] or r["new"]["low"]) for r in rs)
            k.append((new - sum(not J.today(r) for r in rs), len(rs)))
    k = np.array(k, float)
    i = np.random.default_rng(S.SEED).integers(0, len(k), (S.DRAWS, len(k)))
    t = k[i].sum(1)
    return float(np.percentile(t[:, 0] / t[:, 1], 97.5))


def score(rows, decide, label, both=False):
    out, dropped, kept = J.score(rows, decide, label, both)
    for (g, l), c in out.items():
        ps = [p for q, p in kept.items() if p["label"] == g and q[2] == l]
        c["fewer"] = fewer(ps) if c["missed"]["n"] else float("nan")
    return out, dropped


def verdicts(out, corpora):
    """{criterion: (holds, judged)}; corpora: {corpus: cells of its takes alone}"""
    big = lambda *n: all(c[x]["n"] >= J.LEAST for c in out.values() for x in n)
    rare = lambda x: all(
        c[x]["rate"] <= 1 - J.FOUND and c[x]["high"] <= 1 - J.FOUND_LOW
        for c in out.values()
    )
    under = lambda x, most: all(
        c[x]["rate"] <= most and c[x]["high"] <= most for c in out.values()
    )
    apart = lambda x, most: all(
        abs(out[("F", l)][x]["rate"] - out[("M", l)][x]["rate"]) <= most
        for l in S.LENGTHS
    )
    alone = [c["refused"] for o in corpora.values() for c in o.values()]
    return {
        "A sudden ends found": (rare("steep missed"), big("steep missed")),
        "B fewer shifted takes slip through": (
            all(
                c["missed"]["rate"] <= min(SLIP, c["missed today"]["rate"] - FEWER)
                and c["fewer"] < 0
                for c in out.values()
            ),
            big("missed"),
        ),
        "C good takes refused": (
            under("refused", J.REFUSED)
            and apart("refused", J.APART)
            and all(c["rate"] <= J.REFUSED for c in alone if c["n"] >= J.LEAST),
            big("refused"),
        ),
        "D voices taken for a microphone": (
            all(under(v, J.VOICE) and apart(v, J.VOICE_APART) for v in J.VOICES),
            big(*J.VOICES),
        ),
        "E noise taken for a cut": (
            all(c[v]["rate"] <= J.NOISE for c in out.values() for v in J.NOISY),
            big(*J.NOISY),
        ),
        "F missing low end found": (rare("low missed"), big("low missed")),
        "G sudden ends on the right side of 5 kHz": (
            all(
                c[x]["rate"] <= J.PLACED
                for c in out.values()
                for x in ("5.5 placed under 5", "placed over 5")
            ),
            big("5.5 placed under 5", "placed over 5"),
        ),
    }


def with_versions(cut, f):
    """f() while judge.py takes `cut` for the versions with the high end cut."""
    old, J.CUT = J.CUT, cut
    try:
        return f()
    finally:
        J.CUT = old


def each(out, cut, low):
    md = [
        "| Version | Takes | Shifted | Found, new | Found, today | Low end said | Pitch wrong when it says so |",
        "|" + "---|" * 7,
    ]
    for x in cut + low:
        for (g, l), c in out.items():
            wrong = c["pitch wrong " + x]
            cells = [c["moved " + x], c["found " + x], c[f"found {x} today"]]
            cells = [J.share(z) for z in [*cells, c["says low " + x]]]
            cells.append(J.share(wrong) if wrong["n"] >= J.LEAST else "too few")
            md.append(
                f"| {x} | {'female' if g == 'F' else 'male'}, {l}, {J.tens(c['found ' + x])} | "
                + " | ".join(cells)
                + " |"
            )
    return md


def main():
    sys.path.insert(0, HERE)  # bench/ has a features.py of its own
    import rule2

    out_md, out_json, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    rows = [json.loads(l) for f in files for l in open(f) if l.strip()]
    lab = J.labels()
    out, dropped = score(rows, rule2.decide, lab)
    corpora = {
        c: score([r for r in rows if r["corpus"] == c], rule2.decide, lab)[0]
        for c in sorted({r["corpus"] for r in rows})
    }
    codecs = with_versions(CODECS, lambda: J.score(rows, rule2.decide, lab)[0])
    v = verdicts(out, corpora)
    holds = all(ok and judged for ok, judged in v.values())
    word = lambda ok, judged: (
        "holds" if ok and judged else "fails" if judged else "not judged"
    )
    md = ["| Criterion | Outcome |", "|---|---|"]
    md += [f"| {k} | {word(*x)} |" for k, x in v.items()]
    left_out = "; ".join(
        f"{k}: {S.tens(who, lambda key: key[0] == 'cv')}" for k, who in dropped.items()
    )
    md += ["", f"All hold: {'yes' if holds else 'no'}. Left out: {left_out}.", ""]
    names = [
        ("shifted takes that slip through", "missed", "missed today"),
        ("sudden ends under 5 kHz, not found", "steep missed", None),
        ("phone band and 300 Hz steep, low end not found", "low missed", None),
        ("5.5 kHz steep, found, not placed over 5 kHz", "5.5 placed under 5", None),
        ("ends under 5 kHz, found, placed over 5 kHz", "placed over 5", None),
        ("good takes refused", "refused", "refused today"),
        *[(f"{x}: taken for a microphone", x, x + " today") for x in J.VOICES],
        ("wrong pitch, not told", "pitch", None),
        *[(f"{x}, not shifted: taken for a cut", x, x + " today") for x in J.NOISY],
    ]
    md += ["## The narrower check", "", *J.table(out, names, ["New", "Today"]), ""]
    for c, o in corpora.items():
        md += [f"## Good takes refused, {S.CORPUS[c]}", ""]
        md += [*J.table(o, [names[5]], ["New", "Today"]), ""]
    both, _ = score(rows, rule2.decide, lab, True)
    md += ["## The narrower check or today's (reported)", ""]
    md += [*J.table(both, [names[0], names[5]], ["Either", "Today"]), ""]
    md += ["## Phone codecs (reported)", "", *each(codecs, CODECS, []), ""]
    md += ["## Each version", "", *each(out, J.CUT, J.LOW)]
    with open(out_md, "w") as f:
        f.write("\n".join(md) + "\n")
    with open(out_json, "w") as f:
        tell = {
            k: {"holds": bool(a and j), "judged": bool(j)} for k, (a, j) in v.items()
        }
        json.dump({"all hold": holds, **tell}, f, indent=1)


if __name__ == "__main__":
    main()
