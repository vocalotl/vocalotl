"""The registered criteria of live breathiness round 5 (docs/research/prereg-live-breath5.md), on private per-speaker lines.
   python3 -I bench/livebreath5/criteria5.py rules breathiness|resonance     the rules of the lines each verdict is read from
   python3 -I bench/livebreath5/criteria5.py judge breathiness|resonance SIM.jsonl     each criterion's value, limit and that verdict (confirm,
once). The two are judged by themselves, from their own lines; resonance's hold the dots (dots5.py)
   python3 -I bench/livebreath5/criteria5.py power SIM.jsonl     the share of simulated studies that pass: N_CONFIRM speakers, half of each
sex, drawn with replacement from the given speakers; then the same with the places drawn too, as many as confirm has (ROOMS, BABBLES), all new
Measures as score5.py: what the app would show, against the local voice over noise. A criterion's figure from its speakers': `share` the upper
end of the one-sided 95 % Wilson interval; `bound` mean + 1.645 SE; `size` |mean| + 1.96 SE. Prints pooled figures only: counts rounded
down to tens, and shares of people in whole percents, which would otherwise tell the exact count."""

import math, os, random, statistics as st, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dots5 as D
import score5 as S

NEW, OLD, ROUND4 = "N2:r12/0.01/6", "V60", "N2"
RULES = [OLD, ROUND4, NEW, D.GATE, D.OLD_GATE]
RULES_OF = {"breathiness": RULES, "resonance": [NEW, D.GATE, D.OLD_GATE]}
N_CONFIRM, STUDIES, SEED = 240, 4000, 5
ROOMS, BABBLES = 5, 7  # places of the ARTE database
Z1, Z2, Z80 = 1.645, 1.96, 0.8416


def minus(f, new=NEW, old=OLD):
    """One rule minus the other of a figure of (speaker, rule)."""

    def g(u):
        a, b = f(u, new), f(u, old)
        return None if a is None or b is None else a - b

    return g


def changed(cond, what):
    return lambda u, r: (S.change(u, r, cond) or {}).get(what)


def late(cond, what):
    def g(u):
        x = changed(cond, what)(u, NEW)
        return None if x is None else float(x > S.LATE_S)

    return g


def of(f, conds):
    return lambda u, r: f(u, r, conds)


# name: (how, limit, the fewest speakers, a speaker's figure or None)
CRITERIA = {}
for k in S.KINDS:
    room = k == "room"
    CRITERIA |= {
        f"A1 set later than 20 s or never, {k}": (
            "share",
            0.25 if room else 0.10,
            90 if room else 150,
            late(f"change {k}", "set"),
        ),
        f"A2 a reading from 15 s after the rise on, minus V60, {k}": (
            "bound",
            -0.50,
            90 if room else 150,
            minus(changed(f"change {k}", "miss")),
        ),
        f"A3 badly wrong readings in a room change minus V60, {k}": (
            "bound",
            0.0,
            150,
            minus(of(S.bad, [f"change {k}"])),
        ),
        f"A4 cleared later than 20 s or never, {k}": (
            "share",
            0.10,
            150,
            late(f"change {k}", "clear"),
        ),
        f"B1 a reading in clearly loud noise minus V60, {k}": (
            "bound",
            0.02,
            120,
            minus(of(S.loud, S.steady([k]))),
        ),
        f"B2 too noisy in clearly quiet rooms minus V60, {k}": (
            "bound",
            0.02,
            150,
            minus(of(S.quiet, S.steady([k]))),
        ),
        f"B3 changes a minute minus V60, {k}": (
            "bound",
            0.10,
            150,
            minus(of(S.flips, S.steady([k]))),
        ),
    }
for k in S.KINDS[1:]:
    # the first draft's limit, back by the amendment
    CRITERIA[f"A2 a reading from 15 s after the rise on, {k}"] = (
        "bound",
        0.10,
        150,
        lambda u, k=k: changed(f"change {k}", "miss")(u, NEW),
    )
CRITERIA["A1 set later than 20 s or never, room, with breaths"] = (
    "share",
    0.25,
    90,
    late("change breaths", "set"),
)
CRITERIA["C1 too noisy minus V60, clean"] = (
    "bound",
    0.02,
    120,
    minus(lambda u, r: S.noisy(u, r, "clean")),
)
for c in S.QUIET_STREAMS[1:]:
    hard = "no edges" in c or "echo" in c
    CRITERIA |= {
        f"C2 too noisy minus V60, {c}": (
            "bound",
            0.05 if hard else 0.02,
            150,
            minus(lambda u, r, c=c: S.noisy(u, r, c)),
        ),
        f"C2 changes a minute minus V60, {c}": (
            "bound",
            1.0 if hard else 0.25,
            150,
            minus(of(S.flips, [c])),
        ),
    }
CRITERIA["C3 too noisy minus V60, people who rarely pause"] = (
    "bound",
    0.05,
    25,
    minus(lambda u, r: S.noisy(u, r, "rarely 30")),
)
for k in ("room", "babble"):
    CRITERIA |= {
        f"D1 too noisy in the quiet spells minus V60, {k}": (
            "bound",
            0.05,
            150,
            minus(of(S.quiet, [f"spells {k}"])),
        ),
        f"D2 changes a minute, noise in spells, {k}": (
            "bound",
            3.0,
            150,
            lambda u, k=k: S.flips(u, NEW, [f"spells {k}"]),
        ),
    }


def of_sex(sex, f):
    return lambda u: f(u) if sex in ("all", u["sex"]) else None


RESONANCE = {}
for k in S.KINDS:
    for s, who, least in (
        ("all", "everyone", 120),
        ("F", "women", 60),
        ("M", "men", 60),
    ):  # fmt: skip
        RESONANCE[f"R1 shift of the shown dots, {k}, {who}"] = (
            "size",
            math.log(1.01),
            least,
            of_sex(s, lambda u, k=k: D.shift(u, D.GATE, D.parts(k))),
        )
    RESONANCE[f"R2 too noisy in clearly quiet rooms minus V60 at 30 dB, {k}"] = (
        "bound",
        0.02,
        150,
        minus(of(S.quiet, S.steady([k])), D.GATE, D.OLD_GATE),
    )
VERDICTS = {"breathiness": CRITERIA, "resonance": RESONANCE}


def value(how, v):
    n, m = len(v), st.fmean(v)
    if how == "share":
        z = Z1 * Z1 / n
        return (m + z / 2 + Z1 * math.sqrt(m * (1 - m) / n + z / (4 * n))) / (1 + z)
    se = st.stdev(v) / math.sqrt(n)
    return abs(m) + Z2 * se if how == "size" else m + Z1 * se


def worst_true(how, limit, v, n):
    """The worst true mean at which a study of n such speakers still passes 80 % of the time (normal approximation; shares: binomial)."""
    if how != "share":
        return limit - ((Z2 if how == "size" else Z1) + Z80) * st.stdev(v) / math.sqrt(
            n
        )
    ok = [k for k in range(n + 1) if value(how, [1.0] * k + [0.0] * (n - k)) <= limit]
    p = limit
    while p > 0 and sum(math.comb(n, k) * p**k * (1 - p) ** (n - k) for k in ok) < 0.8:
        p -= 0.001
    return max(p, 0.0)


def ready(units, rules=RULES):
    """Why the lines cannot be judged; the verdict is then a fail."""
    bad = []
    if not N_CONFIRM - S.MIN_N < len(units) <= N_CONFIRM:
        bad.append(f"not {N_CONFIRM} speakers, or 9 fewer at most")
    if any(c["mismatch"] for u in units for c in u["conds"].values()):
        bad.append("an update whose figure is not the app's")
    if any(set(c["rules"]) != set(rules) for u in units for c in u["conds"].values()):
        bad.append("other rules")
    if len({tuple(sorted(u["conds"])) for u in units}) != 1:
        bad.append("speakers with different streams")
    return bad


def old_limits(units):
    """Round 4's comparison with V60 (its A4), at its limits. No criterion here."""
    for k in ("room", "babble"):
        for s, limit in (("30", 0.02), ("20", 0.03), ("15", 0.02)):
            f = lambda u, r, k=k, s=s: S.old_wrong(u, r, [f"{k} {s}"])
            v = [x for u in units if (x := minus(f)(u)) is not None]
            if len(v) >= S.MIN_N:
                x = value("bound", v)
                print(f"reported: round 4's wrong side minus V60, {k} {s} dB: mean {st.fmean(v):+.3f}  bound {x:+.3f}  limit then {limit:+.2f}  {'inside' if x <= limit else 'over'}")  # fmt: skip


def draft_limits(units):
    """The first draft of A2: the share itself, at 25 % in rooms and 10 % elsewhere. No criterion here."""
    for k in S.KINDS:
        v = [x for u in units if (x := changed(f"change {k}", "miss")(u, NEW)) is not None]  # fmt: skip
        if len(v) >= S.MIN_N:
            x, limit = value("bound", v), 0.25 if k == "room" else 0.10
            print(f"reported: a reading from 15 s after the rise on, {k}: mean {st.fmean(v):.3f}  bound {x:.3f}  first draft's limit {limit:.2f}  {'inside' if x <= limit else 'over'}")  # fmt: skip


def digits(how):
    return 2 if how == "share" else 4


def judge(units, name):
    """Whether everything of the verdict `name` passed."""
    bad = ready(units, RULES_OF[name])
    if bad:
        print("not ready: " + "; ".join(bad))
    ok = not bad
    for c, (how, limit, least, f) in VERDICTS[name].items():
        v = [x for u in units if (x := f(u)) is not None]
        if len(v) < least:
            print(f"{c:70s} fewer than {least} speakers, FAIL")
            ok = False
            continue
        x, d = value(how, v), digits(how)
        ok &= x <= limit
        n = S.people(len(v)) + " speakers"
        print(f"{c:70s} {n:>12s}  mean {st.fmean(v):+.{d}f}  {how} {x:+.{d}f}  limit {limit:+.4f}  {'pass' if x <= limit else 'FAIL'}")  # fmt: skip
    print(f"VERDICT {name}: {'ALL PASS' if ok else 'NOT ALL PASS'}")
    if name == "breathiness":
        draft_limits(units)
        old_limits(units)
    return ok


ALL = {c: x for v in VERDICTS.values() for c, x in v.items()}


def tally(won, figs, pick):
    """Adds one simulated study: `pick`(criterion) gives its speakers."""
    good = {}
    for c, v in figs.items():
        how, limit, least, _ = ALL[c]
        x = [v[i] for i in pick(c) if v[i] is not None]
        good[c] = len(x) >= least and value(how, x) <= limit
        won[c] += good[c]
    for name, criteria in VERDICTS.items():
        won[name] += all(good[c] for c in criteria)


def power(units, studies=STUDIES):
    figs = {c: [f(u) for u in units] for c, (_, _, _, f) in ALL.items()}
    sex = {s: [i for i, u in enumerate(units) if u["sex"] == s] for s in "FM"}
    rng = random.Random(SEED)
    won = dict.fromkeys([*figs, *VERDICTS], 0)
    for _ in range(studies):
        pick = [i for s in "FM" for i in rng.choices(sex[s], k=N_CONFIRM // 2)]
        tally(won, figs, lambda c: pick)
    print(f"{studies} studies of {N_CONFIRM} speakers drawn from {S.people(len(units))}; rule {NEW}")  # fmt: skip
    for c, v in figs.items():
        how, limit, least, _ = ALL[c]
        v = [x for x in v if x is not None]
        if len(v) < S.MIN_N:
            print(f"{c:70s} under 10 speakers")
            continue
        # speakers of a study who would have this figure, from the count rounded down
        n = N_CONFIRM * (len(v) // 10) // (len(units) // 10)
        print(f"{c:70s} n {n // 10 * 10:3d} (least {least})  mean {st.fmean(v):+.{digits(how)}f}  limit {limit:+.4f}  power {won[c] / studies:.3f}  80 % up to {worst_true(how, limit, v, n):+.3f}")  # fmt: skip
    for name in VERDICTS:
        print(f"{'every criterion, ' + name:70s} power {won[name] / studies:.3f}")
    new_places(units, figs, rng, studies)
    draft_limits(units)
    old_limits(units)
    D.show(units)


def new_places(units, figs, rng, studies):
    """The share of studies that pass when the places are a draw as well: a forecast for places nobody has heard, where `power` takes the
    places of the given speakers as the only ones. Each drawn place gets the same number of speakers, half of each sex where there are both,
    taken from those who had it (few, so this errs on the dark side)."""
    by = {k: {} for k in ("room", "babble")}
    for i, u in enumerate(units):
        for k, recs in by.items():
            recs.setdefault(u["conds"][f"{k} 20"]["rec"], []).append(i)
    won = dict.fromkeys([*figs, *VERDICTS], 0)
    for _ in range(studies):
        pick = {}
        for k, n in (("room", ROOMS), ("babble", BABBLES)):
            drawn = rng.choices(sorted(by[k]), k=n)
            pick[k] = []
            for j in range(N_CONFIRM):
                here = by[k][drawn[j % n]]
                same = [i for i in here if units[i]["sex"] == "FM"[j // n % 2]]
                pick[k].append(rng.choice(same or here))
        # synthetic noise has no place
        pick["hum"] = pick["tone"] = rng.choices(range(len(units)), k=N_CONFIRM)
        tally(won, figs, lambda c: pick[next((k for k in ("babble", "hum", "tone") if k in c), "room")])  # fmt: skip
    print(f"with places drawn too, {ROOMS} of {len(by['room'])} rooms and {BABBLES} of {len(by['babble'])} places full of voices, with replacement:")  # fmt: skip
    for c, n in won.items():
        if n < 0.995 * studies or c in VERDICTS:
            print(f"{c:70s} passes {n / studies:.3f}")


if __name__ == "__main__":
    what = sys.argv[1]
    if what == "rules":
        print(",".join(RULES_OF[sys.argv[2]]))
    elif what == "judge":
        judge(S.load(sys.argv[3:]), sys.argv[2])
    else:
        power(S.load(sys.argv[2:]))
