"""How far live resonance dots move in noise: python3 -I bench/livebreath5/reso5.py RESO.jsonl [...]
Input: `vocalotl-breath5 reso` lines, one per speaker (private). Prints means over speakers only; a cell under MIN_N speakers is left out.
Percent = 100 (e^x - 1). "same": the same vowels with and without noise, by the local voice over noise at the vowel (level of the voice's
loud frames minus the median noise of the last 6 s, as score5.py). "dots": what a person would see, all dots of the shipped labeller in a
noisy stream against all of the quiet one, by the noise's level under the voice's power."""

import collections, json, math, os, statistics as st, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from score5 import drawn, people  # noqa: E402

MIN_N, MIN_VOWELS = 10, 5
KINDS = ["room", "babble", "hum", "tone"]
EDGES = [10, 14, 18, 20, 22, 24, 26, 28, 30, 32, 34, 37, 40, 45, 50]


def pc(x):
    return 100 * (math.exp(x) - 1)


def cell(v, of):
    if len(v) < MIN_N:
        return f"{'-':>25s}"
    m, se = st.fmean(v), st.stdev(v) / math.sqrt(len(v))
    return f"{pc(m):+6.2f} +-{pc(1.96 * se):4.2f} ({people(len(v), of):>8s})"


def main(paths):
    units = [json.loads(l) for p in paths for l in open(p, encoding="utf-8")]
    print("speakers", people(len(units), drawn(units)))
    size = collections.Counter(u["sex"] for u in units) + collections.Counter(all=len(units))  # fmt: skip
    print(
        "same vowels, % brighter: mean over speakers +- 95 % (speakers): all, women, men"
    )
    for k in [*KINDS, "all"]:
        for a, b in zip(EDGES, EDGES[1:]):
            by = collections.defaultdict(list)
            for u in units:
                d = [v / 1e4 for c in u["conds"] if c["name"].split()[0] in (KINDS if k == "all" else [k]) for l, v in c["same"] if l is not None and a <= l / 10 < b]  # fmt: skip
                if len(d) >= MIN_VOWELS:
                    by["all"].append(st.fmean(d))
                    by[u["sex"]].append(st.fmean(d))
            if len(by["all"]) >= MIN_N:
                print(
                    f"{k:7s} {a} to {b}: "
                    + "  ".join(cell(by[s], size[s]) for s in ("all", "F", "M"))
                )
    print(
        "dots of the shipped labeller, % brighter than in quiet: all, women, men; dots left; local level"
    )
    for c in [x["name"] for x in units[0]["conds"]][1:]:
        by = collections.defaultdict(list)
        for u in units:
            conds = {x["name"]: x for x in u["conds"]}
            q, n = ([v / 1e4 for _, v in conds[x]["dots"]] for x in ("clean", c))
            lv = [l / 10 for l, _ in conds[c]["same"] if l is not None]
            if min(len(q), len(n), len(lv)) >= MIN_VOWELS:
                d = st.fmean(n) - st.fmean(q)
                by["all"].append(d)
                by[u["sex"]].append(d)
                by["left"].append(len(n) / len(q))
                by["level"].append(st.median(lv))
        if len(by["all"]) >= MIN_N:
            print(
                f"{c:10s} "
                + "  ".join(cell(by[s], size[s]) for s in ("all", "F", "M"))
                + f"  {st.fmean(by['left']):.2f}  {st.median(by['level']):.1f}"
            )


if __name__ == "__main__":
    main(sys.argv[1:])
