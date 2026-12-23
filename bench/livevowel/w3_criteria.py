"""Criteria V1-V6 and V8 of docs/research/prereg-live-vowels-3.md and their power. numpy only; reads what w3_eval.confirm returns:
{"phone/raw": {"F": women, ROW: (per speaker: measurable vowels, right, given, dots, right dots; bias)}, ..., "heldalone": holds}."""

import numpy as np

ROWS = ("phone/raw", "clean/clean", "clean/noise", "free/raw")
N = {
    "phone/raw": 60,
    "clean/clean": 60,
    "clean/noise": 60,
    "free/raw": 34,
    "heldalone": 40,
    "heldtalk": 40,
}


def lower(a, b, rng, n=2000):
    """Lower end of the 95 % interval over speakers of share a - share b (paired)."""
    r = rng.integers(len(a), size=(n, len(a)))
    f = lambda x: x[r, 1].sum(1) / np.maximum(x[r, 0].sum(1), 1)
    return float(np.percentile(f(a) - f(b), 2.5))


def measures(P, seed=0):
    """[(criterion, group, what, value, limit, +1 at least / -1 at most, point estimate)]"""
    rng = np.random.default_rng(seed)
    share = lambda c, i, j=0: c[:, i].sum() / max(c[:, j].sum(), 1)
    out = []
    for g in ROWS:
        if g not in P:
            continue
        new, old, today = (P[g][k][0] for k in ("NEW", "OLD+", "TODAY"))
        women, free = P[g]["F"], g == "free/raw"
        d = share(new, 1) - share(today, 1)
        lim = 0.10 if free else 0.15
        out.append(("V1", g, "right, over TODAY", lower(new, today, rng), lim, 1, d))
        x = share(new, 2)
        out.append(("V2", g, "given", x, 0.75 if free else 0.80, 1, x))
        if g in ("phone/raw", "free/raw"):
            d = share(new, 1) - share(old, 1)
            out.append(("V3", g, "right, over OLD+", lower(new, old, rng), 0.0, 1, d))
        x = share(new, 4, 3) - share(today, 4, 3)
        out.append(("V4", g, "dot right, over TODAY", x, -0.08, 1, x))
        x = abs(np.nanmean(P[g]["NEW"][1]))
        out.append(("V5", g, "size of the bias", x, 0.01, -1, x))
        x = abs(share(new[women], 1) - share(new[~women], 1))
        out.append(("V5", g, "women against men", x, 0.10, -1, x))
    for g in ("heldalone", "heldtalk"):
        for v, name, label in ((0, "ah", 0.60), (7, "ee", 0.90)):
            r = [x for x in P.get(g, ()) if x[1] == v]
            if not r:
                continue
            shown, right, none = (float(np.mean([x[k] for x in r])) for k in (2, 3, 4))
            out.append(("V6", g, f"{name} shown", shown, 0.60, 1, shown))
            out.append(("V6", g, f"{name} holds without a value", none, 0.10, -1, none))
            out.append(("V8", g, f"{name} labelled right", right, label, 1, right))
    return out


def judge(P, seed=0):
    return [
        dict(
            criterion=c,
            group=g,
            what=w,
            value=round(float(x), 4),
            limit=lim,
            estimate=round(float(e), 4),
            met=bool(x >= lim if side > 0 else x <= lim),
        )
        for c, g, w, x, lim, side, e in measures(P, seed)
    ]


def show(rows):
    for r in rows:
        print(
            f"{r['criterion']} {r['group']:12s} {r['what']:28s} {r['value']:7.3f} limit {r['limit']:6.3f}",
            "met" if r["met"] else "NOT MET",
        )


def draw(P, rng):
    """One study of the confirm size drawn from these speakers, women and men apart."""
    Q, pick = {}, {}
    for g, x in P.items():
        if g not in N:
            continue
        if isinstance(x, list):
            who = sorted({r[0] for r in x})
            by = {w: [r for r in x if r[0] == w] for w in who}
            Q[g] = [r for w in rng.choice(who, N[g]) for r in by[w]]
            continue
        arm = g.split("/")[0]
        if arm not in pick:
            f = np.flatnonzero(x["F"])
            m = np.flatnonzero(~x["F"])
            half = N[g] // 2
            pick[arm] = np.r_[rng.choice(f, N[g] - half), rng.choice(m, half)]
        i = pick[arm]
        Q[g] = {"F": x["F"][i]}
        Q[g].update({k: (v[0][i], v[1][i]) for k, v in x.items() if k != "F"})
    return Q


def power(P, n=1000):
    """Per criterion: how often a study of the confirm size meets it if its speakers are like these, and the worst true value it would still
    meet 80 % of the time (`up_to`: the estimate moved until 20 % of the studies fail)."""
    rng = np.random.default_rng(1)
    S = [measures(draw(P, rng), i) for i in range(n)]
    out, every = [], np.ones(n, bool)
    for j, (c, g, w, _, lim, side, e) in enumerate(measures(P)):
        x = np.array([s[j][3] for s in S])
        ok = x >= lim if side > 0 else x <= lim
        every &= ok
        edge = np.percentile(x, 20 if side > 0 else 80)
        out.append(
            dict(
                criterion=c,
                group=g,
                what=w,
                limit=lim,
                explore=round(float(e), 4),
                sd_study=round(float(x.std()), 4),
                power=round(float(ok.mean()), 3),
                up_to=round(float(e - (edge - lim)), 4),
            )
        )
        r = out[-1]
        print(
            f"{c} {g:12s} {w:28s} limit {lim:6.3f} explore {e:7.3f} power {r['power']:.2f} up to {r['up_to']:.3f}"
        )
    print("all of these together: %.2f" % every.mean())
    return dict(studies=n, criteria=out, all=round(float(every.mean()), 3))
