"""Why round 4's rule N2 was more often on the wrong side of 28 dB than V60: python3 -I bench/livebreath5/cause5.py SIM.jsonl [...]
Input: private lines of `vocalotl-breath4 sim` (one per speaker). Prints pooled figures only; a cell under MIN_N speakers is left out.
  1. steady noise by kind and level: the share of shown updates that is a reading although the whole stream is under 28 dB ("reading"), and
     that is "Too noisy" although it is not ("noisy"), per rule;
  2. the same by the stream's true level;
  3. how far the live breathiness reading moves from the same speaker's clean one, by true level: what a wrong state costs."""

import collections, os, statistics as st, sys

sys.path.insert(
    0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../livebreath4")
)
import score4 as S  # noqa: E402

MIN_N = 10
KINDS = ["room", "babble", "hum", "tone", "place"]
EDGES = [-99, 16, 19, 22, 24, 26, 27, 28, 29, 30, 32, 35, 99]


def bin_of(t):
    return next(i for i, e in enumerate(EDGES[1:]) if t < e)


def name(i):
    lo, hi = EDGES[i], EDGES[i + 1]
    return f"under {hi}" if lo == -99 else f"{lo} up" if hi == 99 else f"{lo} to {hi}"


def cell(v, d=1, k=100):
    return "    -" if len(v) < MIN_N else f"{k * st.fmean(v):5.{d}f}"


def steady(units):
    for u in units:
        for c, x in u["conds"].items():
            k = c.split()[0]
            if k in KINDS and c.split()[1] in ("30", "20", "15"):
                t = x["truth"][0]
                if t is not None:
                    yield u, k, c, t, x


def sides(units, rules):
    by, lev = (collections.defaultdict(lambda: ([], [])) for _ in range(2))
    seen = collections.defaultdict(set)
    for i, (u, k, c, t, x) in enumerate(steady(units)):
        for r in rules:
            n = S.shown(x["rules"][r])
            if not n:
                continue
            rd = x["rules"][r]["reading"] / n if t < S.SET_DB else 0.0
            ns = x["rules"][r]["noisy"] / n if t >= S.SET_DB else 0.0
            by[c, r][0].append(rd)
            by[c, r][1].append(ns)
            key = ("rooms and places" if k in ("room", "place") else "other", bin_of(t))
            lev[key, r][0].append(rd + ns)
            seen[key].add(id(u))
    print(
        "\nWrong side, % of shown updates: reading though under 28 / noisy though not"
    )
    print(" " * 12 + "".join(f"{r[:34]:>36s}" for r in rules))
    for c in dict.fromkeys(c for c, _ in by):
        row = [f"{cell(by[c, r][0])} /{cell(by[c, r][1])}" for r in rules]
        print(f"{c:12s}" + "".join(f"{x:>36s}" for x in row))
    print("\nWrong side by the stream's true level, % of shown updates (streams)")
    for kind in ("rooms and places", "other"):
        for b in range(len(EDGES) - 1):
            key = (kind, b)
            if len(seen[key]) < MIN_N:
                continue
            row = [cell(lev[key, r][0]) for r in rules]
            print(f"{kind:17s} {name(b):9s}" + "".join(f"{x:>36s}" for x in row))


def harm(units):
    by, who = collections.defaultdict(list), collections.defaultdict(set)
    for u, k, _, t, x in steady(units):
        a, b = x.get("live"), u["conds"]["clean"].get("live")
        if a is not None and b is not None:
            for key in (k, "all"):
                by[key, bin_of(t)].append(a - b)
                who[key, bin_of(t)].add(id(u))
    print(
        "\nLive breathiness in noise minus the same speaker's clean one, dB: mean; middle 80 %; share over 1.3 dB (half the band)"
    )
    for (k, b), v in sorted(by.items(), key=lambda x: (str(x[0][0]), x[0][1])):
        if len(who[k, b]) >= MIN_N:
            q = st.quantiles(v, n=10)
            over = st.fmean(abs(d) > 1.3 for d in v)
            print(
                f"{k:7s} {name(b):9s} speakers {len(who[k, b]):3d}  {st.fmean(v):+.2f}  {q[0]:+.2f} to {q[-1]:+.2f}  {100 * over:3.0f} %"
            )


if __name__ == "__main__":
    units = S.load(sys.argv[1:])
    rules = list(units[0]["conds"]["clean"]["rules"])
    print("speakers", len(units))
    sides(units, rules)
    harm(units)
