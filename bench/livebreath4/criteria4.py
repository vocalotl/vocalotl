"""The registered criteria of live breathiness round 4 (docs/research/prereg-live-breath4.md), on private per-speaker lines.
   python3 -I bench/livebreath4/criteria4.py judge SIM.jsonl OFFSET.jsonl     each criterion's value, limit and verdict (confirm, once)
   python3 -I bench/livebreath4/criteria4.py power SIM.jsonl OFFSET.jsonl     the share of simulated studies that pass: N_CONFIRM speakers,
half of each sex, drawn with replacement from the given (explore) speakers
A bound is mean + 1.645 SE over speakers (one-sided 95 %); the bias is |mean| + 1.96 SE. Prints pooled figures only."""

import math, os, random, statistics as st, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score4 as S

NEW, OLD = "P2:0.3:4:j6:l6:s1:h2", "V60"
CALIBRATION_DB = 0.71
N_CONFIRM, STUDIES, SEED = 160, 4000, 4
MIN_SPEAKERS = 60  # a criterion read on fewer confirm speakers is not met
Z1, Z2, Z80 = 1.645, 1.96, 0.8416


def diff(u, conds, i):
    a, b = (S.steady(u, r, conds)[i] for r in (NEW, OLD))
    return None if a is None or b is None else a - b


def late(u, kind, what):
    r = S.change(u, NEW, f"change {kind}")
    return None if r is None else float(r[what] > S.LATE_S)


def noisy_clean(u):
    r = u["conds"]["clean"]["rules"]
    a, b = (S.ratio(r[k]["noisy"], r[k]["n"]) for k in (NEW, OLD))
    return None if a is None or b is None else a - b


def bias(u):
    p = S.parts(u["offset"])
    return None if p is None else p["live minus saved"] + CALIBRATION_DB


def at(snr):
    return [f"{k} {snr}" for k in S.KINDS]


# name: (how the value is made of the speakers' figures, limit, a speaker's figure or None)
CRITERIA = {
    **{
        f"A1 set later than 15 s or never, {k}": (
            "share",
            0.15,
            lambda u, k=k: late(u, k, "set"),
        )
        for k in S.KINDS
    },
    **{
        f"A2 cleared later than 15 s or never, {k}": (
            "share",
            0.15,
            lambda u, k=k: late(u, k, "clear"),
        )
        for k in S.KINDS
    },
    "A3 changes a minute minus V60, steady 20 dB": (
        "bound",
        0.0,
        lambda u: diff(u, at("20"), 0),
    ),
    "A3 changes a minute minus V60, steady 30 dB": (
        "bound",
        0.25,
        lambda u: diff(u, at("30"), 0),
    ),
    "A3 changes a minute minus V60, steady 15 dB": (
        "bound",
        0.25,
        lambda u: diff(u, at("15"), 0),
    ),
    **{
        f"A4 wrong share minus V60, steady {s} dB": (
            "bound",
            0.03 if s == "20" else 0.02,
            lambda u, s=s: diff(u, at(s), 1),
        )
        for s in S.SNRS
    },
    "A5 noisy share minus V60, clean": ("bound", 0.02, noisy_clean),
    "B1 clean bias with the new constant (dB)": ("bias", 0.35, bias),
}


def value(how, v):
    m = st.fmean(v)
    if how == "share":
        return m
    se = st.stdev(v) / math.sqrt(len(v))
    return abs(m) + Z2 * se if how == "bias" else m + Z1 * se


def figures(units, offsets):
    """{criterion: [(speaker's place, sex, figure)]}; the two lists come from the same trace files in the same order."""
    assert [u["sex"] for u in units] == [u["sex"] for u in offsets], "speakers differ"
    src = {"B1": offsets}
    return {
        c: [f(u) for u in src.get(c[:2], units)] for c, (_, _, f) in CRITERIA.items()
    }


def worst_true(how, limit, v, n):
    """The worst true mean at which a study of n such speakers still passes 80 % of the time (normal approximation)."""
    if how == "share":
        p = limit
        while p > 0 and p + Z80 * math.sqrt(p * (1 - p) / n) > limit:
            p -= 0.001
        return max(p, 0.0)
    return limit - ((Z2 if how == "bias" else Z1) + Z80) * st.stdev(v) / math.sqrt(n)


def judge(units, offsets):
    ok = True
    for c, v in figures(units, offsets).items():
        how, limit, _ = CRITERIA[c]
        v = [x for x in v if x is not None]
        if len(v) < MIN_SPEAKERS:
            print(
                f"{c:52s} speakers {len(v) if len(v) >= S.MIN_N else 'under 10'}: too few, FAIL"
            )
            ok = False
            continue
        x = value(how, v)
        ok &= x <= limit
        print(
            f"{c:52s} speakers {len(v):3d}  mean {st.fmean(v):+.3f}  {how} {x:+.3f}  limit {limit:+.2f}  {'pass' if x <= limit else 'FAIL'}"
        )
    print("ALL PASS" if ok else "NOT ALL PASS")
    return ok


def power(units, offsets, studies=STUDIES):
    figs = figures(units, offsets)
    sex = {s: [i for i, u in enumerate(units) if u["sex"] == s] for s in "FM"}
    rng = random.Random(SEED)
    won = dict.fromkeys([*figs, "every A", "every criterion"], 0)
    for _ in range(studies):
        pick = [i for s in "FM" for i in rng.choices(sex[s], k=N_CONFIRM // 2)]
        res = {}
        for c, v in figs.items():
            x = [v[i] for i in pick if v[i] is not None]
            res[c] = (
                len(x) >= MIN_SPEAKERS and value(CRITERIA[c][0], x) <= CRITERIA[c][1]
            )
            won[c] += res[c]
        won["every A"] += all(r for c, r in res.items() if c[0] == "A")
        won["every criterion"] += all(res.values())
    print(f"{studies} studies of {N_CONFIRM} speakers drawn from {len(units)}")
    for c, v in figs.items():
        how, limit, _ = CRITERIA[c]
        v = [x for x in v if x is not None]
        n = round(N_CONFIRM * len(v) / len(units))
        sd = st.stdev(v)
        print(
            f"{c:52s} n~{n:3d}  mean {st.fmean(v):+.3f}  SD {sd:.3f}  limit {limit:+.2f}  "
            f"power {won[c] / studies:.3f}  80 % power up to a true {worst_true(how, limit, v, n):+.3f}"
        )
    for c in ("every A", "every criterion"):
        print(f"{c:52s} power {won[c] / studies:.3f}")


if __name__ == "__main__":
    mode, sim, off = sys.argv[1:]
    {"judge": judge, "power": power}[mode](S.load([sim]), S.load([off]))
