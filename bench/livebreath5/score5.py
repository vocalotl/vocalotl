"""Pooled figures of live breathiness round 5: python3 -I bench/livebreath5/score5.py off|rules|places SIM.jsonl [...]
Input: `vocalotl-breath5 sim` lines, one per speaker (private). Prints figures pooled over speakers only; a cell with fewer than MIN_N
speakers is left out. Everything is read on what the app would show: nothing, "Too noisy" or a reading, each only after it has held for 1 s.

The truth of an update is the local voice over noise: the voice's loud level of the last minute minus the median level of the noise alone
over the 6 s a reading is averaged from. Voice and noise are mixed here, so both are known. Clearly loud: under LOUD_DB; clearly quiet:
QUIET_DB or more; between them either state is defensible and counts for nothing.
Per speaker and rule, each pooled over that speaker's updates:
  loud      of the updates in clearly loud noise that show a state, the share that shows a reading
  quiet     of the updates in clearly quiet noise that show a state, the share that shows "Too noisy"
  flips     changes to or from "Too noisy" a minute
  bad       of the shown readings, the share more than 1.3 dB (half the app's band) from the same speaker's clean one at that time
The first four leave out a speaker with fewer than 25 such updates (5 s).
  set, clear   (only speakers whose louder minute is clearly loud, set and miss, or whose last minute is clearly quiet, clear, by the median)
               seconds from the rise of the noise to "Too noisy", and from its fall to a reading (never: 60); late: over LATE_S
  miss      a reading, from 15 s after the rise to the fall, of the updates that show a state"""

import collections, json, statistics as st, sys

KINDS = ["room", "babble", "hum", "tone"]
SNRS = ["30", "25", "20", "15"]
BIN0, LATE_S, UPDATE_S, NEVER_S, MIN_N, MIN_UPD = 10, 20.0, 0.2, 60.0, 10, 25
LOUD_DB, QUIET_DB = 24, 32
QUIET_STREAMS = [
    "rarely 30",
    *(f"breath {k} {d}" for k in ("pauses", "edges", "no edges", "echo") for d in (15, 20)),
]  # fmt: skip


def load(paths):
    out = []
    for p in paths:
        with open(p, encoding="utf-8") as f:
            out += [json.loads(l) for l in f if l.strip()]
    return out


def people(n, of):
    """How many of `of` speakers a figure is from, without giving away a group of fewer than MIN_N, counted or left out."""
    if n < MIN_N:
        return "under 10"
    return f"over {of - MIN_N}" if 0 < of - n < MIN_N else f"{n}"


def drawn(units):
    """The size of the set the speakers are from: one that gave no line must not be told by the count either."""
    return next((n for n in (80, 240, 320) if n >= len(units)), len(units))


def ratio(a, b):
    return a / b if b else None


def steady(kinds=KINDS, snrs=SNRS):
    return [f"{k} {s}" for k in kinds for s in snrs]


def cells(u, rule, conds):
    return [u["conds"][c]["rules"][rule] for c in conds if c in u["conds"]]


def loud(u, rule, conds):
    n = LOUD_DB - BIN0
    c = cells(u, rule, conds)
    r = sum(sum(x["reading"][:n]) for x in c)
    m = r + sum(sum(x["noisy"][:n]) for x in c)
    return r / m if m >= MIN_UPD else None


def quiet(u, rule, conds):
    n = QUIET_DB - BIN0
    c = cells(u, rule, conds)
    r = sum(sum(x["noisy"][n:]) for x in c)
    m = r + sum(sum(x["reading"][n:]) for x in c)
    return r / m if m >= MIN_UPD else None


def noisy(u, rule, cond):
    """The share of the shown updates of a quiet stream that is "Too noisy", whatever its local level."""
    x = cells(u, rule, [cond])
    return ratio(sum(x[0]["noisy"]), sum(x[0]["noisy"]) + sum(x[0]["reading"])) if x else None  # fmt: skip


def flips(u, rule, conds):
    c = cells(u, rule, conds)
    return ratio(sum(x["flips"] for x in c), sum(x["n"] for x in c) * UPDATE_S / 60)


def bad(u, rule, conds):
    c = cells(u, rule, conds)
    return ratio(sum(x["bad"] for x in c), sum(x["cmp"] for x in c))


def change(u, rule, cond):
    x = cells(u, rule, [cond])
    if not x:
        return None
    s, c = (NEVER_S if x[0][k] is None else x[0][k] for k in ("set_s", "clear_s"))
    is_loud, is_quiet = (x[0][k] is not None for k in ("loud_db", "quiet_db"))
    is_loud, is_quiet = (
        is_loud and x[0]["loud_db"] < LOUD_DB,
        is_quiet and x[0]["quiet_db"] >= QUIET_DB,
    )
    miss = ratio(*x[0]["miss"]) if x[0]["miss"][1] >= MIN_UPD else None
    return {
        "set": s if is_loud else None,
        "clear": c if is_quiet else None,
        "miss": miss if is_loud else None,
    }


def old_wrong(u, rule, conds):
    """Round 4's measure: the share on the other side of 28 dB than the whole stream."""
    n = w = 0
    for c in conds:
        x = u["conds"][c]
        if x["truth"] is None:
            continue
        r = x["rules"][rule]
        a, b = sum(r["reading"]), sum(r["noisy"])
        n, w = n + a + b, w + (a if x["truth"] < 28 else b)
    return ratio(w, n)


def measures():
    """[(name, as a percentage, function of speaker and rule)]"""
    out = []

    def add(name, f, pc=True, med=False):
        out.append((name, pc, med, f))

    for k in KINDS:
        add(f"loud: a reading, {k}", lambda u, r, k=k: loud(u, r, steady([k])))
    for k in KINDS:
        add(f"quiet: too noisy, {k}", lambda u, r, k=k: quiet(u, r, steady([k])))
    for k in KINDS:
        add(f"flips, {k}", lambda u, r, k=k: flips(u, r, steady([k])), False)
    for s in SNRS:
        add(f"flips, {s} dB", lambda u, r, s=s: flips(u, r, steady(snrs=[s])), False)
    for k in KINDS:
        add(f"bad readings, {k}", lambda u, r, k=k: bad(u, r, steady([k])))
    for c in [*(f"change {k}" for k in KINDS), "change rarely", "change breaths"]:
        for w in ("set", "clear"):
            f = lambda u, r, c=c, w=w: (change(u, r, c) or {}).get(w)
            add(f"{w} s, {c}", f, False, True)
            late = lambda u, r, f=f: None if f(u, r) is None else float(
                f(u, r) > LATE_S
            )
            add(f"{w} late, {c}", late)
        add(f"miss, {c}", lambda u, r, c=c: (change(u, r, c) or {}).get("miss"))
        add(
            f"bad readings, {c}",
            lambda u, r, c=c: bad(u, r, [c]) if "cmp" in cells(u, r, [c])[0] else None,
        )
    for c in ["clean", *QUIET_STREAMS]:
        add(f"too noisy, {c}", lambda u, r, c=c: noisy(u, r, c))
        add(f"flips, {c}", lambda u, r, c=c: flips(u, r, [c]), False)
    for c in ("talker spells", "talker steady", "spells room", "spells babble"):
        add(f"loud: a reading, {c}", lambda u, r, c=c: loud(u, r, [c]))
        add(f"quiet: too noisy, {c}", lambda u, r, c=c: quiet(u, r, [c]))
        add(f"flips, {c}", lambda u, r, c=c: flips(u, r, [c]), False)
        add(f"bad readings, {c}", lambda u, r, c=c: bad(u, r, [c]))
    for k in KINDS:
        for s in ("30", "20", "15"):
            add(f"old wrong side, {k} {s}", lambda u, r, k=k, s=s: old_wrong(u, r, steady([k], [s])))  # fmt: skip
    return out


def values(units, f, rule):
    return [x for u in units if (x := f(u, rule)) is not None]


def show_rules(units):
    rules = list(units[0]["conds"]["clean"]["rules"])
    mis = sum(c["mismatch"] for u in units for c in u["conds"].values())
    print(
        f"speakers {people(len(units), drawn(units))}; updates whose figure differs from the app's: {mis}"
    )
    for i, r in enumerate(rules):
        print(f"  R{i} = {r}")
    print(f"mean over speakers (s: median). {'':22s}" + "".join(f"{'R' + str(i):>8s}" for i in range(len(rules))))  # fmt: skip
    for name, pc, med, f in measures():
        row, n = [], 0
        for r in rules:
            v = values(units, f, r)
            n = max(n, len(v))
            x = None if len(v) < MIN_N else st.median(v) if med else st.fmean(v)
            row.append(f"{'-':>8s}" if x is None else f"{100 * x:7.1f}%" if pc else f"{x:8.2f}")  # fmt: skip
        who = people(n, drawn(units))
        print(f"{name:40s} ({who:>8s}) " + "".join(row))


def show_off(units):
    """How far a live breathiness reading is from the clean one at the same time, by the local voice over noise."""
    print(
        "reading in noise minus the clean one at the same time, dB: mean over speakers; share of updates over 1.3 dB off; speakers"
    )
    edges = [10, 13, 16, 18, 20, 22, 24, 26, 28, 30, 32, 35, 46]
    for k in [*KINDS, "all", "talker steady"]:
        for a, b in zip(edges, edges[1:]):
            m, o = [], []
            for u in units:
                t = [0.0, 0.0, 0.0]
                for c in [k] if " " in k else steady(KINDS if k == "all" else [k]):
                    for x in u["conds"][c]["off"][a - BIN0 : b - BIN0]:
                        t = [p + q for p, q in zip(t, x)]
                if t[0] >= 25:  # 5 s
                    m.append(t[1] / t[0])
                    o.append(t[2] / t[0])
            if len(m) >= MIN_N:
                print(
                    f"{k:7s} {a} to {b}: {st.fmean(m):+.2f} (SD {st.stdev(m):.2f}); {100 * st.fmean(o):4.1f} %; {people(len(m), drawn(units))}"
                )


def show_places(units):
    rules = list(units[0]["conds"]["clean"]["rules"])
    print(
        "per recording: speakers | per rule: loud reading %, quiet noisy %, flips a minute, set late %, set median s"
    )
    for k in ("room", "babble"):
        by = collections.defaultdict(list)
        for u in units:
            by[u["conds"][f"{k} 20"]["rec"]].append(u)
        for rec, us in sorted(by.items()):
            if len(us) < MIN_N:
                print(f"{rec:10s} under 10")
                continue
            row = []
            for r in rules:
                c = steady([k])
                s = [
                    x
                    for u in us
                    if (x := change(u, r, f"change {k}")["set"]) is not None
                ]
                v = [
                    values(us, lambda u, r, g=g: g(u, r, c), r)
                    for g in (loud, quiet, flips)
                ]
                x = [
                    "   -" if len(q) < MIN_N else f"{m * st.fmean(q):4.1f}"
                    for q, m in zip(v, (100, 100, 1))
                ]
                x.append(
                    "  -    -"
                    if len(s) < MIN_N
                    else f"{100 * st.fmean(a > LATE_S for a in s):3.0f} {st.median(s):4.1f}"
                )
                row.append(" ".join(x))
            print(f"{rec:10s} {len(us):3d} | " + " | ".join(row))


if __name__ == "__main__":
    {"off": show_off, "rules": show_rules, "places": show_places}[sys.argv[1]](
        load(sys.argv[2:])
    )
