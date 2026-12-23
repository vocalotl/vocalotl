"""The registered criteria of live breathiness round 5 (docs/research/prereg-live-breath5.md), on private per-speaker lines.
   python3 -I bench/livebreath5/criteria5.py rules               the rules of the confirm run: today's, round 4's, the one under test, others
   python3 -I bench/livebreath5/criteria5.py ready SIM.jsonl     exit 1 unless the lines can be judged (run before the marker; no figure read)
   python3 -I bench/livebreath5/criteria5.py judge SIM.jsonl     each criterion's value, limit and verdict (confirm, once)
   python3 -I bench/livebreath5/criteria5.py power SIM.jsonl     the share of simulated studies that pass: N_CONFIRM speakers, half of each
sex, drawn with replacement from the given speakers; then the same with the places drawn too, as many as confirm has (ROOMS, BABBLES), all new
Measures as score5.py: what the app would show, against the local voice over noise. A criterion's figure from its speakers': `share` the upper
end of the one-sided 95 % Wilson interval; `bound` mean + 1.645 SE. Prints pooled figures only."""

import math, os, random, statistics as st, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score5 as S

NEW, OLD, ROUND4 = "N2:r12/0.01/6", "V60", "N2"
RULES = [OLD, ROUND4, NEW, NEW + ":c30"]
N_CONFIRM, STUDIES, SEED = 240, 4000, 5
ROOMS, BABBLES = 5, 7  # places of the ARTE database
Z1, Z80 = 1.645, 0.8416


def minus(f):
    """NEW minus OLD of a figure of (speaker, rule)."""

    def g(u):
        a, b = f(u, NEW), f(u, OLD)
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


def value(how, v):
    n, m = len(v), st.fmean(v)
    if how == "share":
        z = Z1 * Z1 / n
        return (m + z / 2 + Z1 * math.sqrt(m * (1 - m) / n + z / (4 * n))) / (1 + z)
    return m + Z1 * st.stdev(v) / math.sqrt(n)


def worst_true(how, limit, v, n):
    """The worst true mean at which a study of n such speakers still passes 80 % of the time (normal approximation; shares: binomial)."""
    if how != "share":
        return limit - (Z1 + Z80) * st.stdev(v) / math.sqrt(n)
    ok = [k for k in range(n + 1) if value(how, [1.0] * k + [0.0] * (n - k)) <= limit]
    p = limit
    while p > 0 and sum(math.comb(n, k) * p**k * (1 - p) ** (n - k) for k in ok) < 0.8:
        p -= 0.001
    return max(p, 0.0)


def ready(units):
    """Why the lines cannot be judged. Looks at counts and names only."""
    bad = []
    if not N_CONFIRM - S.MIN_N < len(units) <= N_CONFIRM:
        bad.append(f"not {N_CONFIRM} speakers, or 9 fewer at most")
    if any(c["mismatch"] for u in units for c in u["conds"].values()):
        bad.append("an update whose figure is not the app's")
    if any(set(c["rules"]) != set(RULES) for u in units for c in u["conds"].values()):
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


def judge(units):
    ok = not ready(units)
    if not ok:
        print("not ready: " + "; ".join(ready(units)))
    for c, (how, limit, least, f) in CRITERIA.items():
        v = [x for u in units if (x := f(u)) is not None]
        if len(v) < least:
            print(f"{c:70s} fewer than {least} speakers, FAIL")
            ok = False
            continue
        x = value(how, v)
        ok &= x <= limit
        n = S.people(len(v), N_CONFIRM) + " speakers"
        print(f"{c:70s} {n:>17s}  mean {st.fmean(v):+.3f}  {how} {x:+.3f}  limit {limit:+.2f}  {'pass' if x <= limit else 'FAIL'}")  # fmt: skip
    print("ALL PASS" if ok else "NOT ALL PASS")
    draft_limits(units)
    old_limits(units)
    return ok


def power(units, studies=STUDIES):
    figs = {c: [f(u) for u in units] for c, (_, _, _, f) in CRITERIA.items()}
    sex = {s: [i for i, u in enumerate(units) if u["sex"] == s] for s in "FM"}
    rng = random.Random(SEED)
    won = dict.fromkeys([*figs, "every criterion"], 0)
    for _ in range(studies):
        pick = [i for s in "FM" for i in rng.choices(sex[s], k=N_CONFIRM // 2)]
        every = True
        for c, v in figs.items():
            how, limit, least, _ = CRITERIA[c]
            x = [v[i] for i in pick if v[i] is not None]
            good = len(x) >= least and value(how, x) <= limit
            won[c] += good
            every &= good
        won["every criterion"] += every
    print(f"{studies} studies of {N_CONFIRM} speakers drawn from {len(units)}; rule {NEW}")  # fmt: skip
    for c, v in figs.items():
        how, limit, least, _ = CRITERIA[c]
        v = [x for x in v if x is not None]
        if len(v) < S.MIN_N:
            print(f"{c:70s} under 10 speakers")
            continue
        n = round(N_CONFIRM * len(v) / len(units) / 10) * 10
        print(f"{c:70s} n~{n:3d} (least {least})  mean {st.fmean(v):+.3f}  SD {st.stdev(v):.3f}  limit {limit:+.2f}  power {won[c] / studies:.3f}  80 % up to {worst_true(how, limit, v, n):+.3f}")  # fmt: skip
    print(f"{'every criterion':70s} power {won['every criterion'] / studies:.3f}")
    new_places(units, figs, rng, studies)
    draft_limits(units)
    old_limits(units)


def new_places(units, figs, rng, studies):
    """The share of studies that pass when the places are a draw as well: a forecast for places nobody has heard, where `power` takes the
    places of the given speakers as the only ones. Each drawn place gets the same number of speakers, taken
    from those who had it (few, so this errs on the dark side)."""
    by = {k: {} for k in ("room", "babble")}
    for i, u in enumerate(units):
        for k, recs in by.items():
            recs.setdefault(u["conds"][f"{k} 20"]["rec"], []).append(i)
    won = dict.fromkeys([*figs, "every criterion"], 0)
    for _ in range(studies):
        pick = {}
        for k, n in (("room", ROOMS), ("babble", BABBLES)):
            drawn = rng.choices(sorted(by[k]), k=n)
            pick[k] = [rng.choice(by[k][drawn[j % n]]) for j in range(N_CONFIRM)]
        # synthetic noise has no place
        pick["hum"] = pick["tone"] = rng.choices(range(len(units)), k=N_CONFIRM)
        every = True
        for c, v in figs.items():
            how, limit, least, _ = CRITERIA[c]
            kind = next((k for k in ("babble", "hum", "tone") if k in c), "room")
            x = [v[i] for i in pick[kind] if v[i] is not None]
            good = len(x) >= least and value(how, x) <= limit
            won[c] += good
            every &= good
        won["every criterion"] += every
    print(f"with places drawn too, {ROOMS} of {len(by['room'])} rooms and {BABBLES} of {len(by['babble'])} places full of voices, with replacement:")  # fmt: skip
    for c, n in won.items():
        if n < 0.995 * studies or c == "every criterion":
            print(f"{c:70s} passes {n / studies:.3f}")


if __name__ == "__main__":
    if sys.argv[1] == "rules":
        print(",".join(RULES))
    elif sys.argv[1] == "ready":
        bad = ready(S.load(sys.argv[2:]))
        print("; ".join(bad) or "ready")
        sys.exit(1 if bad else 0)
    else:
        {"judge": judge, "power": power}[sys.argv[1]](S.load(sys.argv[2:]))
