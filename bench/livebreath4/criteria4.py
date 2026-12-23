"""The registered criteria of live breathiness round 4 (docs/research/prereg-live-breath4.md), on private per-speaker lines.
   python3 -I bench/livebreath4/criteria4.py rule                the rule under test
   python3 -I bench/livebreath4/criteria4.py judge SIM.jsonl     each criterion's value, limit and verdict (confirm, once)
   python3 -I bench/livebreath4/criteria4.py power SIM.jsonl     the share of simulated studies that pass: N_CONFIRM speakers, half of each
sex, drawn with replacement from the given (explore) speakers
All on what the app would show (score4.py). How a criterion's figure is made of its speakers': `share` the upper end of the one-sided 95 %
Wilson interval; `bound` mean + 1.645 SE; `bias` |mean| + 1.96 SE. Prints pooled figures only."""

import collections, math, os, random, statistics as st, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score4 as S

NEW, OLD = "P3:0.3:4:j6:l6:q12/0.01/3:s1:h2", "V60"
CALIBRATION_DB = 0.71
N_CONFIRM, STUDIES, SEED = 160, 4000, 4
Z1, Z2, Z80 = 1.645, 1.96, 0.8416
BREATHS = {
    "own pauses": "breath",
    "no pauses, silent edges": "runon edged breath",
    "no pauses, no edges": "runon breath",
}


def minus(a, b):
    return None if a is None or b is None else a - b


def diff(conds, i, sure=False):
    return lambda u: minus(*(S.steady(u, r, conds, sure)[i] for r in (NEW, OLD)))


def noisy(cond):
    return lambda u: minus(*(S.noisy_share(u, r, cond) for r in (NEW, OLD)))


def late(cond, what):
    def f(u):
        c = f"change {place(u)}" if cond == "change place" else cond
        r = S.change(u, NEW, c)
        return None if r is None else float(r[what] > S.LATE_S)

    return f


def place(u):
    """The new places; on explore, which has none, the rooms stand in for them (the power of A8 only)."""
    return "place" if "change place" in u["conds"] else "room"


def in_place(i):
    return lambda u: diff([f"{place(u)} {s}" for s in S.SNRS], i)(u)


def bias(u):
    p = S.parts(u["offset"])
    return None if p is None else p["live minus saved"] + CALIBRATION_DB


def at(snr):
    return [f"{k} {snr}" for k in S.KINDS]


ALL = [c for s in S.SNRS for c in at(s)]
SETS, CLEARS = "set later than 20 s or never", "cleared later than 20 s or never"
CHANGES, WRONG, NOISY = (
    "changes a minute minus V60",
    "wrong share minus V60",
    "noisy share minus V60",
)
# name: (how, limit, the fewest speakers, a speaker's figure or None)
CRITERIA = {
    **{
        f"A1 {SETS}, {k}": (
            "share",
            0.35 if k == "room" else 0.15,
            90 if k == "room" else 120,
            late(f"change {k}", "set"),
        )
        for k in S.KINDS
    },
    **{
        f"A2 {CLEARS}, {k}": (
            "share",
            0.15,
            90 if k == "room" else 120,
            late(f"change {k}", "clear"),
        )
        for k in S.KINDS
    },
    **{
        f"A3 {CHANGES}, steady {s} dB": ("bound", x, 120, diff(at(s), 0))
        for s, x in (("20", 0.0), ("30", 0.1), ("15", 0.1))
    },
    **{
        f"A4 {WRONG}, steady {s} dB": ("bound", x, 120, diff(at(s), 1))
        for s, x in (("30", 0.02), ("20", 0.03), ("15", 0.02))
    },
    f"A4 {WRONG}, 3 dB from the line": ("bound", 0.02, 120, diff(ALL, 1, True)),
    f"A5 {NOISY}, clean": ("bound", 0.02, 100, noisy("clean")),
    **{
        f"A6 {what}, breaths {d} dB, {k}": (
            "bound",
            hard if k == "no pauses, no edges" else easy,
            120,
            f(f"{c} {d}"),
        )
        for k, c in BREATHS.items()
        for d in (15, 20)
        for what, easy, hard, f in (
            (NOISY, 0.02, 0.05, noisy),
            (CHANGES, 0.25, 1.0, lambda c: diff([c], 0)),
        )
    },
    f"A7 {NOISY}, no pauses, room 30 dB": ("bound", 0.05, 25, noisy("runon room 30")),
    f"A8 {SETS}, new places": ("share", 0.35, 90, late("change place", "set")),
    f"A8 {CHANGES}, new places": ("bound", 0.25, 120, in_place(0)),
    f"A8 {WRONG}, new places": ("bound", 0.03, 120, in_place(1)),
    "B1 clean bias with the new constant (dB)": ("bias", 0.35, 120, bias),
}


def value(how, v):
    n, m = len(v), st.fmean(v)
    if how == "share":
        z = Z1 * Z1 / n
        return (m + z / 2 + Z1 * math.sqrt(m * (1 - m) / n + z / (4 * n))) / (1 + z)
    se = st.stdev(v) / math.sqrt(n)
    return abs(m) + Z2 * se if how == "bias" else m + Z1 * se


def worst_true(how, limit, v, n):
    """The worst true mean at which a study of n such speakers still passes 80 % of the time (normal approximation; shares: binomial)."""
    if how != "share":
        return limit - ((Z2 if how == "bias" else Z1) + Z80) * st.stdev(v) / math.sqrt(
            n
        )
    ok = [k for k in range(n + 1) if value(how, [1.0] * k + [0.0] * (n - k)) <= limit]
    p = limit
    while p > 0 and sum(math.comb(n, k) * p**k * (1 - p) ** (n - k) for k in ok) < 0.8:
        p -= 0.001
    return max(p, 0.0)


def judge(units):
    ok = True
    mis = sum(c["mismatch"] for u in units for c in u["conds"].values())
    if mis or len(units) < N_CONFIRM:
        print(
            f"speakers {len(units)} of {N_CONFIRM}; updates whose figure is not the app's: {mis}: FAIL"
        )
        ok = False
    for c, (how, limit, least, f) in CRITERIA.items():
        v = [x for u in units if (x := f(u)) is not None]
        n = (
            f"speakers {len(v):3d} ({len(units) - len(v)} left out)"
            if len(v) >= S.MIN_N
            else "speakers under 10"
        )
        if len(v) < least:
            print(f"{c:75s} {n}: fewer than {least}, FAIL")
            ok = False
            continue
        x = value(how, v)
        ok &= x <= limit
        print(
            f"{c:75s} {n}  mean {st.fmean(v):+.3f}  {how} {x:+.3f}  limit {limit:+.2f}  {'pass' if x <= limit else 'FAIL'}"
        )
    print("ALL PASS" if ok else "NOT ALL PASS")
    v = [x for u in units if (x := diff(at("20"), 1)(u)) is not None]
    if len(v) >= S.MIN_N:
        print(
            f"reported: A4 at 20 dB against 2 points instead of 3: {'pass' if value('bound', v) <= 0.02 else 'fail'}"
        )
    for k in [*S.KINDS, "place"]:
        for r in (OLD, NEW):
            v = [
                c["miss"]
                for u in units
                if (c := S.change(u, r, f"change {k}")) and c["miss"] is not None
            ]
            if len(v) >= S.MIN_N:
                print(
                    f"reported: a reading shown from 15 s after the rise on, {k}, {r}: {st.fmean(v):.3f} of the shown updates"
                )
    left_out(units)
    return ok


def left_out(units):
    """Why speakers do not count in the room changes (under 10: not said)."""
    for c in [c for c in units[0]["conds"] if "change" in c]:
        why = collections.Counter()
        for u in units:
            lo, hi = u["conds"][c]["truth"]
            if lo is None or hi is None:
                why["no pause of 0.6 s"] += 1
            elif lo < S.SET_DB:
                why["already under 28 dB in the quiet room"] += 1
            elif hi >= S.SET_DB:
                why["still over 28 dB in the louder room"] += 1
        print(
            f"left out of {c}: "
            + (
                ", ".join(
                    f"{k} {n if n >= S.MIN_N else 'under 10'}" for k, n in why.items()
                )
                or "none"
            )
        )


def power(units, studies=STUDIES):
    figs = {c: [f(u) for u in units] for c, (_, _, _, f) in CRITERIA.items()}
    sex = {s: [i for i, u in enumerate(units) if u["sex"] == s] for s in "FM"}
    rng = random.Random(SEED)
    won = dict.fromkeys([*figs, "every A", "every criterion"], 0)
    for _ in range(studies):
        pick = [i for s in "FM" for i in rng.choices(sex[s], k=N_CONFIRM // 2)]
        res = {}
        for c, v in figs.items():
            how, limit, least, _ = CRITERIA[c]
            x = [v[i] for i in pick if v[i] is not None]
            res[c] = len(x) >= least and value(how, x) <= limit
            won[c] += res[c]
        won["every A"] += all(r for c, r in res.items() if c[0] == "A")
        won["every criterion"] += all(res.values())
    print(
        f"{studies} studies of {N_CONFIRM} speakers drawn from {len(units)}; rule {NEW}"
    )
    for c, v in figs.items():
        how, limit, least, _ = CRITERIA[c]
        v = [x for x in v if x is not None]
        if len(v) < S.MIN_N:
            print(f"{c:75s} under 10 speakers")
            continue
        n, sd = round(N_CONFIRM * len(v) / len(units)), st.stdev(v)
        print(
            f"{c:75s} n~{n:3d} (least {least})  mean {st.fmean(v):+.3f}  SD {sd:.3f}  limit {limit:+.2f}  "
            f"power {won[c] / studies:.3f}  80 % power up to a true {worst_true(how, limit, v, n):+.3f}"
        )
    for c in ("every A", "every criterion"):
        print(f"{c:75s} power {won[c] / studies:.3f}")
    left_out(units)


if __name__ == "__main__":
    if sys.argv[1] == "rule":
        print(NEW)
    else:
        {"judge": judge, "power": power}[sys.argv[1]](S.load(sys.argv[2:]))
