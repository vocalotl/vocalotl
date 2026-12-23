"""Criteria V1-V6 and V8-V10 of docs/research/prereg-live-vowels-3.md (last amendment), their power, and the outcome. Reads what w3_eval.confirm
returns: {"phone/raw": {"F": women, ROW: (per speaker: measurable vowels, right, given, dots, right dots; bias)}, ..., "heldalone": {ROW: holds}}.
   python3 bench/livevowel/w3_criteria.py outcome DIR    the outcome from DIR/{phone,clean,free,held}.json; a missing arm counts as not passed"""

import json, os, sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from w3_groups import few

ROWS = ("phone/raw", "clean/clean", "clean/noise", "free/raw")
N = {
    "phone/raw": 60,
    "clean/clean": 60,
    "clean/noise": 60,
    "free/raw": 34,
    "heldalone": 40,
    "heldtalk": 36,
}
FREE = {"V1": 0.10, "V2": 0.75, "V10": 0.48}
LIMIT = {"V1": 0.15, "V2": 0.80, "V10": 0.60}
BIAS, BIAS_GAP = 0.01, 0.015
HELD = ((0, "ah", 0.60), (7, "ee", 0.90))
SHOWN, NO_VALUE, OO = 0.60, 0.10, 0.20


def lower(a, b, rng, n=2000):
    """Lower end of the 95 % interval over speakers of share a - share b (paired)."""
    r = rng.integers(len(a), size=(n, len(a)))
    f = lambda x: x[r, 1].sum(1) / np.maximum(x[r, 0].sum(1), 1)
    return float(np.percentile(f(a) - f(b), 2.5))


def measures(P, name="NEW", seed=0):
    """[(criterion, group, what, value, limit, +1 at least / -1 at most, point estimate)] for the row `name` (NEW or OLD+) as displayed."""
    rng = np.random.default_rng(seed)
    share = lambda c, i, j=0: c[:, i].sum() / max(c[:, j].sum(), 1)
    out = []
    for g in ROWS:
        if g not in P:
            continue
        (new, bias), today = P[g][name], P[g]["TODAY"][0]
        women = P[g]["F"]
        lim = {**LIMIT, **(FREE if g == "free/raw" else {})}
        d = share(new, 1) - share(today, 1)
        x = lower(new, today, rng)
        out.append(("V1", g, "right, over TODAY", x, lim["V1"], 1, d))
        x = share(new, 2)
        out.append(("V2", g, "given", x, lim["V2"], 1, x))
        if name == "NEW" and g in ("phone/raw", "free/raw"):
            old = P[g]["OLD+"][0]
            d = share(new, 1) - share(old, 1)
            out.append(("V3", g, "right, over OLD+", lower(new, old, rng), 0.0, 1, d))
        x = share(new, 4, 3) - share(today, 4, 3)
        worse = -0.08 if g == "clean/noise" else -0.05
        out.append(("V4", g, "dot right, over TODAY", x, worse, 1, x))
        f, m = (float(np.nanmean(bias[k])) for k in (women, ~women))
        out.append(("V5", g, "bias, women", abs(f), BIAS, -1, f))
        out.append(("V5", g, "bias, men", abs(m), BIAS, -1, m))
        out.append(("V5", g, "bias, women - men", abs(f - m), BIAS_GAP, -1, f - m))
        x = abs(share(new[women], 1) - share(new[~women], 1))
        out.append(("V5", g, "right, women against men", x, 0.10, -1, x))
        x = share(new, 4, 3)
        out.append(("V10", g, "dot right", x, lim["V10"], 1, x))
    for g in ("heldalone", "heldtalk"):
        holds = P.get(g, {}).get(name, ())
        for v, vowel, label in HELD:
            r = [x for x in holds if x[1] == v]
            if not r:
                continue
            shown, right, none = (float(np.mean([x[k] for x in r])) for k in (2, 3, 4))
            out.append(("V6", g, f"{vowel} shown", shown, SHOWN, 1, shown))
            what = f"{vowel} holds without a value"
            out.append(("V6", g, what, none, NO_VALUE, -1, none))
            x = right / max(shown, 1e-9)
            out.append(("V8", g, f"{vowel} right label, of shown", x, label, 1, x))
        r = [x[2] for x in holds if x[1] == 9]
        if r:
            x = float(np.mean(r))
            out.append(("V9", g, "oo shown", x, OO, -1, x))
    return out


def judge(P, name="NEW", seed=0):
    """V3 in free speech is reported and decides nothing. A share of holds that stands for fewer than ten of them is given as text."""
    out = []
    for c, g, w, x, lim, side, e in measures(P, name, seed):
        r = dict(criterion=c, group=g, what=w, value=round(float(x), 4), limit=lim)
        r["estimate"] = round(float(e), 4)
        r["met"] = bool(x >= lim if side > 0 else x <= lim)
        r["decides"] = not (c == "V3" and g == "free/raw")
        if "without" in w:
            n = sum(y[1] == 0 for y in P[g][name])
            k = few(int(round(x * n)))
            if not k.isdigit():
                r["value"] = r["estimate"] = k
        out.append(r)
    return out


def show(rows):
    for r in rows:
        x = r["value"] if isinstance(r["value"], str) else f"{r['value']:.3f}"
        print(
            f"{r['criterion']:3s} {r['group']:12s} {r['what']:30s} {x:>13s} limit {r['limit']:6.3f}",
            "met" if r["met"] else "NOT MET",
            "" if r["decides"] else "(reported only)",
        )


def outcome(arms):
    """arms: {arm: {"criteria NEW": [...], "criteria OLD+": [...]}}, an arm left out when it was lost. -> what goes into the app."""

    def ok(name, arm, groups=None):
        r = [
            x
            for x in arms.get(arm, {}).get("criteria " + name, [])
            if x["decides"] and (groups is None or x["group"] in groups)
        ]
        want = {
            "clean": {"clean/clean", "clean/noise"},
            "held": {"heldalone", "heldtalk"},
        }.get(arm, {arm + "/raw"})
        return {x["group"] for x in r} == want and all(x["met"] for x in r)

    pick = next((n for n in ("NEW", "OLD+") if ok(n, "phone") and ok(n, "clean")), None)
    return dict(
        labeller={"NEW": "new", "OLD+": "shipped, with the search"}.get(pick),
        running_speech=pick is not None,
        free_speech=pick is not None and ok(pick, "free"),
        held_vowels=pick is not None and ok(pick, "held"),
        lost_arms=[a for a in ("phone", "clean", "free", "held") if a not in arms],
        free_alone=pick is None and any(ok(n, "free") for n in ("NEW", "OLD+")),
    )


def draw(P, rng):
    """One study of the confirm size drawn from these speakers, women and men apart; held: the same speakers for every labeller."""
    Q, pick = {}, {}
    for g, x in P.items():
        if g not in N:
            continue
        if g.startswith("held"):
            who = sorted({r[0] for r in x["NEW"]})
            ids = rng.choice(who, N[g])
            Q[g] = {}
            for name, holds in x.items():
                by = {w: [r for r in holds if r[0] == w] for w in who}
                Q[g][name] = [r for w in ids for r in by[w]]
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


def power(P, name="NEW", n=1000):
    """Per criterion: how often a study of the confirm size meets it if its speakers are like these, and the worst true value it would still
    meet 80 % of the time (`up_to`: the value moved until 20 % of the studies fail)."""
    rng = np.random.default_rng(1)
    S = [measures(draw(P, rng), name, i) for i in range(n)]
    out, every = [], np.ones(n, bool)
    print("power", name)
    for j, (c, g, w, _, lim, side, e) in enumerate(measures(P, name)):
        x = np.array([s[j][3] for s in S])
        ok = x >= lim if side > 0 else x <= lim
        decides = not (c == "V3" and g == "free/raw")
        every &= ok | (not decides)
        edge = np.percentile(x, 20 if side > 0 else 80)
        at = abs(e) if c == "V5" else e
        out.append(
            dict(
                criterion=c,
                group=g,
                what=w,
                limit=lim,
                explore=round(float(e), 4),
                sd_study=round(float(x.std()), 4),
                power=round(float(ok.mean()), 3),
                up_to=round(float(at - (edge - lim)), 4),
            )
        )
        r = out[-1]
        print(
            f"{c:3s} {g:12s} {w:30s} limit {lim:6.3f} explore {e:7.3f} sd {r['sd_study']:.4f} power {r['power']:.2f} up to {r['up_to']:.3f}"
        )
    print("all that decide together: %.2f" % every.mean())
    return dict(studies=n, criteria=out, all=round(float(every.mean()), 3))


if __name__ == "__main__":
    d = sys.argv[2]
    got = {
        a: json.load(open(f"{d}/{a}.json"))
        for a in ("phone", "clean", "free", "held")
        if os.path.exists(f"{d}/{a}.json")
    }
    print(json.dumps(outcome(got), indent=1))
