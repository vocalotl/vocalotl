"""Scoring of the band check (docs/research/prereg-band-check.md).

    python3 -I judge.py OUT.md OUT.json ROWS.jsonl [ROWS.jsonl ...]        # rows of join.py

The rule is rule.py: decide(features) -> {"high": bool, "low": bool}. Today's check is the finding of the app in the same row. Only
pooled figures leave this script, written by bench/private_out.py."""

import json, math, os, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "..", "bandheard"), os.path.join(HERE, "..")]
import private_out as P  # noqa: E402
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
CUT += ["6 steep", "6.5 steep", "3.9 link, hiss after", "GSM", "Opus 12 kbps"]
CUT += ["3.9 gentle, noise suppressed", "3.9 gentle, automatic gain"]
NOISY = ["noise 18", "noise suppressed", "automatic gain"]
LOW = ["300 steep", "300 gentle", "200 gentle"]
SHIFT = 0.2  # Heard as moved by at least this: truly shifted
PITCH = 1.0  # semitones of the median pitch
MISSED, MISSED_HIGH, OF_TODAY = 0.10, 0.15, 0.5  # criterion 1 (and 4 without OF_TODAY)
REFUSED, APART = 0.03, 0.02  # criterion 2
VOICE, VOICE_APART = 0.05, 0.03  # criterion 3
NOISE = 0.05  # criterion 5
# Amendment 2
STEEP = ["3.4 phone", "3.9 link", "4.7 steep", "GSM"]  # sudden ends under 5 kHz
UNDER = [*STEEP, "3.4 gentle", "3.9 gentle"]
FOUND, FOUND_LOW = 0.95, 0.90
SLIP, BETTER = 0.45, 0.15
PLACED = 0.05
ENDS = [None, "under 5", "over 5", "gradual"]
LEAST = 50  # takes a cell needs to be judged


def share(c):
    """The rate of a cell for print. Its people are counted for the privacy rule, its takes for the rate."""
    (k, n), (kp, m) = c["public"], c["private"]
    if not n + m:
        return "–"
    if c["one_take"]:
        return P.share((k, n), (kp, m))
    # several takes per person: under 10 private people on one side could stand behind an exact rate
    if m and min(c["people_hit"], c["people_not"]) < P.SMALL:
        return f"about {5 * round(20 * (k + kp) / (n + m))} %"
    return f"{100 * (k + kp) / (n + m):.0f} %"


def tens(c):
    """The number of takes of a cell for print."""
    n, m = c["public"][1], c["private"][1]
    if c["one_take"] or not m or c["people"] >= P.SMALL:
        return P.tens(n, m)
    return f"about {50 * round((n + m) / 50)}"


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
    own = [x for p, x in zip(ps, h) if p["private"] and x]
    kp, m = sum(map(sum, own)), sum(map(len, own))
    return {
        "n": n,
        "rate": k / n if n else math.nan,
        "high": upper(h),
        "public": (k - kp, n - m),
        "private": (kp, m),
        "one_take": len(versions) == 1,
        "people": len(own),
        "people_hit": sum(any(x) for x in own),
        "people_not": sum(not all(x) for x in own),
    }


def either(r, new):
    """The new check or today's: today's finding is a sudden end under 5 kHz."""
    if new["high"] or not today(r):
        return new
    return {**new, "high": True, "end": "under 5"}


def score(rows, decide, label, both=False):
    for r in rows:
        r["new"] = decide(r["f"])
        if both:
            r["new"] = either(r, r["new"])
    kept, dropped = S.people(rows, label)
    group = {
        (g, l): [p for q, p in kept.items() if p["label"] == g and q[2] == l]
        for g in "FM"
        for l in S.LENGTHS
    }
    any_ = lambda r: r["new"]["high"] or r["new"]["low"]
    moved = lambda p, v: (d := shift(p, v)) is not None and abs(d) >= SHIFT
    always = lambda p, v: True
    told = lambda p, v: p[v]["new"]["high"]
    out = {}
    for key, ps in group.items():
        c = out[key] = {
            "missed": cell(ps, CUT + LOW, moved, lambda r: not any_(r)),
            "missed today": cell(ps, CUT + LOW, moved, lambda r: not today(r)),
            "steep missed": cell(ps, STEEP, always, lambda r: not r["new"]["high"]),
            "low missed": cell(
                ps, ["3.4 phone", "300 steep"], always, lambda r: not r["new"]["low"]
            ),
            "5.5 placed under 5": cell(
                ps, ["5.5 steep"], told, lambda r: r["new"]["end"] != "over 5"
            ),
            "placed over 5": cell(
                ps, UNDER, told, lambda r: r["new"]["end"] == "over 5"
            ),
            "refused": cell(ps, [S.FULL], always, any_),
            "refused today": cell(ps, [S.FULL], always, today),
            "pitch": cell(ps, CUT + LOW, pitch_off, lambda r: not r["new"]["low"]),
        }
        still = lambda p, v: not moved(p, v)
        for v in NOISY:
            c[v] = cell(ps, [v], still, any_)
            c[v + " today"] = cell(ps, [v], still, today)
        for v in VOICES:
            c[v] = cell(ps, [v], always, any_)
            c[v + " today"] = cell(ps, [v], always, today)
        for v in CUT + LOW:
            c["found " + v] = cell(ps, [v], always, any_)
            c["found " + v + " today"] = cell(ps, [v], always, today)
            # the hit is of the person here, so the row is looked up again
            there = [
                {"private": p["private"], v: moved(p, v)}
                for p in ps
                if v in p and shift(p, v) is not None
            ]
            c["moved " + v] = cell(there, [v], always, bool)
        for v in [S.FULL, *VOICES, *NOISY, *CUT, *LOW]:
            here = [p for p in ps if v in p]
            c["says " + v] = [
                [
                    sum(
                        p[v]["new"]["end"] == e for p in here if p["private"] == private
                    )
                    for private in (False, True)
                ]
                for e in ENDS
            ]
            c["says low " + v] = cell(here, [v], always, lambda r: r["new"]["low"])
            fired = [
                {"private": p["private"], v: pitch_off(p, v)}
                for p in here
                if v != S.FULL and p[v]["new"]["low"]
            ]
            c["pitch wrong " + v] = cell(fired, [v], always, bool)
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
        all(rate(k, v) <= NOISE for k in keys for v in NOISY),
        big(*NOISY),
    )
    return res


def second(out):
    """The criteria of Amendment 2; those on good takes, voices and noise are those of verdicts()."""
    big = lambda *n: all(c[x]["n"] >= LEAST for c in out.values() for x in n)
    rare = lambda x: all(
        c[x]["rate"] <= 1 - FOUND and c[x]["high"] <= 1 - FOUND_LOW
        for c in out.values()
    )
    old = verdicts(out)
    return {
        "A sudden ends found": (rare("steep missed"), big("steep missed")),
        "B fewer shifted takes slip through": (
            all(
                c["missed"]["rate"] <= min(SLIP, c["missed today"]["rate"] - BETTER)
                for c in out.values()
            ),
            big("missed"),
        ),
        "C good takes refused": old["2 good takes refused"],
        "D voices taken for a microphone": old["3 voices taken for a microphone"],
        "E noise taken for a cut": old["5 noise taken for a cut"],
        "F missing low end found": (rare("low missed"), big("low missed")),
        "G sudden ends on the right side of 5 kHz": (
            all(
                c[x]["rate"] <= PLACED
                for c in out.values()
                for x in ("5.5 placed under 5", "placed over 5")
            ),
            big("5.5 placed under 5", "placed over 5"),
        ),
    }


def choose(simple, both):
    """The candidate that is taken, from their second() verdicts: "either check" if it meets all, or else the simple one if it does."""
    good = lambda v: all(ok and judged for ok, judged in v.values())
    return "either check" if good(both) else "simple check" if good(simple) else None


def says(out):
    """What the check says about each version, and how often the pitch is wrong when it says that low sounds are cut."""
    md = [
        "| Version | Group | No cut | End under 5 kHz | End from 5 kHz | Gradual | Low end cut | Pitch wrong when it says so |",
        "|" + "---|" * 8,
    ]
    for v in [S.FULL, *VOICES, *NOISY, *CUT, *LOW]:
        for (g, l), c in out.items():
            ends = P.shares([tuple(x) for x in c["says " + v]])
            pitch = c["pitch wrong " + v]
            # the number of takes behind the last column would tell how many private people there are
            last = share(pitch) if pitch["n"] >= LEAST else "too few"
            md.append(
                f"| {v} | {'female' if g == 'F' else 'male'}, {l} | "
                + " | ".join([*ends, share(c["says low " + v]), last])
                + " |"
            )
    return md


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
            row = f"| {title} | {'female' if g == 'F' else 'male'}, {l}, {tens(a)} | {share(a)} |"
            md.append(row + (f" {share(c[old])} |" if old else " – |"))
    return md


def main():
    sys.path.insert(0, HERE)  # bench/ has a features.py of its own
    import rule

    out_md, out_json, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    rows = [json.loads(l) for f in files for l in open(f) if l.strip()]
    room = daps_rows(rows)
    rows = [r for r in rows if r["corpus"] != "daps"]
    lab = labels()
    outs = {"simple check": score(rows, rule.decide, lab)}
    simple, dropped, _ = outs["simple check"]
    outs = {
        "simple check": simple,
        "either check": score(rows, rule.decide, lab, True)[0],
    }
    v = {name: second(out) for name, out in outs.items()}
    word = lambda ok, judged: "holds" if ok and judged else "fails" if judged else "not judged"
    old = verdicts(simple)
    taken = choose(v["simple check"], v["either check"])
    md = [
        "## Criteria of Amendment 2",
        "",
        "| Criterion | Simple check | Either check |",
    ]
    md += ["|---|---|---|"]
    md += [
        f"| {k} | {word(*v['simple check'][k])} | {word(*v['either check'][k])} |"
        for k in v["simple check"]
    ]
    md += ["", f"Taken: {taken or 'none'}.", ""]
    md += ["## Criteria as first registered, simple check", ""]
    md += ["| Criterion | Outcome |", "|---|---|"]
    md += [f"| {k} | {word(*x)} |" for k, x in old.items()]
    left_out = "; ".join(
        f"{k}: {S.tens(who, lambda key: key[0] == 'cv')}" for k, who in dropped.items()
    )
    md += ["", f"Left out: {left_out}.", ""]
    names = [
        ("shifted takes that slip through", "missed", "missed today"),
        ("sudden ends under 5 kHz, not found", "steep missed", None),
        ("phone band and 300 Hz steep, low end not found", "low missed", None),
        ("5.5 kHz steep, found, not placed over 5 kHz", "5.5 placed under 5", None),
        ("ends under 5 kHz, found, placed over 5 kHz", "placed over 5", None),
        ("good takes refused", "refused", "refused today"),
        *[(f"{x}: taken for a microphone", x, x + " today") for x in VOICES],
        ("wrong pitch, not told", "pitch", None),
        *[(f"{x}, not shifted: taken for a cut", x, x + " today") for x in NOISY],
    ]
    for name, out in outs.items():
        md += [f"## The {name}", "", *table(out, names, ["New", "Today"]), ""]
        md += ["What it says:", "", *says(out), ""]
    md += [
        "## Each version: truly shifted, and found by the simple check and today",
        "",
    ]
    md += [
        "| Version | Takes | Shifted | Found, simple | Found, today |",
        "|---|---|---|---|---|",
    ]
    for x in CUT + LOW:
        for (g, l), c in simple.items():
            a, b, m = c["found " + x], c[f"found {x} today"], c["moved " + x]
            md.append(
                f"| {x} | {'female' if g == 'F' else 'male'}, {l}, {tens(a)} | {share(m)} | "
                f"{share(a)} | {share(b)} |"
            )
    for c in sorted({r["corpus"] for r in rows}):
        part, _, _ = score([r for r in rows if r["corpus"] == c], rule.decide, lab)
        md += ["", f"## Good takes refused, {S.CORPUS[c]}", ""]
        md += table(part, [names[5]], ["Simple", "Today"])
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
                if x in ("label", "private", S.FULL) or (d := shift(p, x)) is None:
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
            md.append(f"| {name}: {n} | {a} of {n} | {sum(map(today, rs))} of {n} |")
    with open(out_md, "w") as f:
        f.write("\n".join(md) + "\n")
    with open(out_json, "w") as f:
        tell = lambda x: {
            k: {"holds": bool(ok and j), "judged": bool(j)} for k, (ok, j) in x.items()
        }
        js = {"taken": taken, "as first registered": tell(old)}
        json.dump(js | {name: tell(x) for name, x in v.items()}, f, indent=1)


if __name__ == "__main__":
    main()
