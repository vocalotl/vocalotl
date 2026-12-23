"""What noise does to the resonance dots the app would show: python3 -I bench/livebreath5/dots5.py SIM.jsonl [...]
Input: `vocalotl-breath5 sim` lines (private). Prints pooled figures only; no cell under 10 speakers, counts rounded down to tens.
A dot: a vowel or piece of a held one as the served labeller finds it, measured and passed by the display rule (`isShown`, livevowel.ts), and
let through by the noise gate at the moment it appears.
Shift (a speaker, a kind of noise): mean value of the dots shown in noise minus the mean value of the dots of the same voice without noise at
the times the gate was open. So it holds everything noise does: values that move, vowels taken for others, vowels lost or made up. Counted
where noise is there to be gated: the streams at 25, 20 and 15 dB and the louder minute of the room change. The streams at 30 dB and the
quiet minutes, which would thin the shift out, are reported apart. Values are ln of the scale; percent = 100 (e^x - 1)."""

import collections, math, os, statistics as st, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score5 as S

GATE, OLD_GATE = "N2:r12/0.01/6:c30", "V60:c30"
MIN_DOTS = 20
EDGES = [14, 18, 20, 22, 24, 26, 28, 30, 32, 34, 37, 40]


def parts(kind):
    """[(condition, part)] the shift is counted on."""
    return [*((f"{kind} {s}", "in") for s in ("25", "20", "15")), (f"change {kind}", "in")]  # fmt: skip


def calm(kind):
    return [(f"{kind} 30", "in"), (f"change {kind}", "rest")]


def total(u, rule, where):
    t = [0.0] * 6
    for c, part in where:
        t = [a + b for a, b in zip(t, u["conds"][c]["rules"][rule]["dots"][part])]
    return t


def of_sums(t):
    """The shift from [dots, sum; quiet dots, sum; pairs, sum of differences]; None with too few dots."""
    return t[1] / t[0] - t[3] / t[2] if min(t[0], t[2]) >= MIN_DOTS else None


def shift(u, rule, where):
    return of_sums(total(u, rule, where))


def paired(u, rule, where):
    t = total(u, rule, where)
    return t[5] / t[4] if t[4] >= MIN_DOTS else None


def kept(u, rule, where):
    t = total(u, rule, where)
    return t[0] / t[2] if t[2] >= MIN_DOTS else None


def by_level(u, kinds, a, b):
    t = [0.0] * 6
    for c in S.steady(kinds):
        for x in u["conds"][c]["dot_off"][a - S.BIN0 : b - S.BIN0]:
            t = [p + q for p, q in zip(t, x)]
    return t


def pc(x):
    return 100 * (math.exp(x) - 1)


def cell(v, count=True):
    if len(v) < S.MIN_N:
        return f"{'-':>27s}" if count else "too few"
    m, se = st.fmean(v), st.stdev(v) / math.sqrt(len(v))
    x = f"{pc(m):+5.2f} +-{pc(1.96 * se):4.2f}"
    return f"{x} ({S.people(len(v)):>8s})" if count else x


def by_sex(units, f):
    """All, women, men. Where one sex is under 10, neither is shown: the other and all would give it away."""
    v = {s: [x for u in units if u["sex"] == s and (x := f(u)) is not None] for s in "FM"}  # fmt: skip
    hide = min(map(len, v.values())) < S.MIN_N
    return "  ".join([cell(v["F"] + v["M"]), *(cell([] if hide else v[s]) for s in "FM")])  # fmt: skip


def show(units):
    print("resonance dots, % brighter for noise: mean over speakers +- 95 % (speakers, down to tens): all, women, men")  # fmt: skip
    for r in (GATE, OLD_GATE, "N2:r12/0.01/6"):
        for k in S.KINDS:
            rows = {
                "shift": lambda u: shift(u, r, parts(k)),
                "shift at 25 dB": lambda u: shift(u, r, parts(k)[:1]),
                "shift, louder minute": lambda u: shift(u, r, parts(k)[3:]),
                "shift, noise 30 dB under": lambda u: shift(u, r, calm(k)),
                "shift, everything": lambda u: shift(u, r, parts(k) + calm(k)),
                "the same vowels": lambda u: paired(u, r, parts(k)),
            }
            for name, f in rows.items():
                print(f"{r:18s} {k:7s} {name:25s} " + by_sex(units, f))
            v = [x for u in units if (x := kept(u, r, parts(k))) is not None]
            if len(v) >= S.MIN_N:
                print(f"{r:18s} {k:7s} dots against quiet, same times: {100 * st.fmean(v):.0f} %")  # fmt: skip
    print(
        "no gate, by the local voice over noise: all, women, men | the same vowels, all"
    )
    for k in S.KINDS:
        for a, b in zip(EDGES, EDGES[1:]):
            f = lambda u: of_sums(by_level(u, [k], a, b))
            t = lambda u: by_level(u, [k], a, b)
            g = lambda u: t(u)[5] / t(u)[4] if t(u)[4] >= MIN_DOTS else None
            print(f"{k:7s} {a} to {b}: {by_sex(units, f)} | {cell([x for u in units if (x := g(u)) is not None])}")  # fmt: skip
    print("the gate's shift by place (reported only; no counts)")
    for k in ("room", "babble"):
        by = collections.defaultdict(list)
        for u in units:
            by[u["conds"][f"{k} 20"]["rec"]].append(shift(u, GATE, parts(k)))
        for rec, v in sorted(by.items()):
            v = [x for x in v if x is not None]
            print(f"{rec:13s} {cell(v, False)}")


if __name__ == "__main__":
    show(S.load(sys.argv[1:]))
