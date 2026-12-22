"""Score part B (breathiness speech-gate floor) of docs/research/prereg-live-octave-ref-breath-floor.md. Standard library only.
   python3 -I bench/livebreath/floor_score.py explore COST.json livebreath_floor_*.jsonl.gz ...         (picks the candidate)
   python3 -I bench/livebreath/floor_score.py confirm:G15u5 COST.json livebreath_floor_*.jsonl.gz ...   (the registered decision)
B1h 6 s with gate G15 (shipped: the floor expires on every frame), the candidates G15u (the floor moves and expires only on unvoiced
frames) and G15u5 (only on unvoiced runs of at least 50 ms), and B1h ungated (report). The gate study's criteria (bench/livevq/gate_score.py: clean 1-9, N1-N3 at 30/20/15 dB, noise alone A1-A2) and the held-vowel
condition. Explore picks among the candidates that meet (a)-(c) the one with the most held-vowel updates with a reading; within 2
points G15u (as specified). Decision rule (registered, confirm, the candidate picked on explore): ship it when (a) it passes every gate-study criterion G15 passes on the same speakers, and
A1-A2; (b) its pooled noise-alone share is at most G15's + 0.5 points; (c) held vowel, breath 10 dB under: the app shows a reading in
at least 20 points more updates (3.5 s into the vowel to its end) than with G15, and at least 80 % of the vowel's voiced frames pass the
gate. Prints pooled figures only."""

import json, math, os, statistics as st, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../livevq"))
import score as S  # noqa: E402
import gate_score as GS  # noqa: E402

SHIPPED, UNGATED = "B1h.G15", "B1h"
CANDS = ["B1h.G15u", "B1h.G15u5"]
W = 6.0
SNRS = GS.SNRS
TOO_NOISY_DB = 28  # app/src/lib/liveown.ts when registered


def criteria(units, cost):
    base = {u["id"]: u for u in units if not u["variant"]}
    var = {(u["id"], u["variant"]): u for u in units if u["variant"]}
    spk = {s: u["sex"] for s, u in base.items()}
    if cost:
        cost = json.loads(json.dumps(cost))
        for c in [SHIPPED] + CANDS:
            cost["candidates"][c] = cost["candidates"]["B1h"]
    res = {}
    for c in [UNGATED, SHIPPED] + CANDS:
        m = S.metrics(spk, base, var, c, W, GS.k_of(c, W), cost)
        res[(c, "clean")] = (m, S.verdict(m, c))
        for snr in SNRS:
            n = GS.noise(spk, base, c, W, snr)
            res[(c, snr)] = (n, GS.noise_ok(n, c))
        a, ae = GS.alone(base.values(), c, W)
        worst = max(ae.values()) if ae else float("nan")
        res[(c, "alone")] = ({"all": a, "env": ae, "worst": worst}, {"A1 all": a <= GS.ALONE_ALL, "A2 worst env": worst <= GS.ALONE_WORST})
    return spk, base, res


def held(base, breath_db):
    """Pooled over speakers, per gate: (share of the vowel's voiced frames that pass, share of updates with a reading, too noisy, none, n)."""
    out = {}
    for g in ["G15"] + [c.split(".")[1] for c in CANDS]:
        t = [0, 0, 0, 0, 0, 0]
        n = 0
        for u in base.values():
            h = u.get("held")
            if not h:
                continue
            for c in h["conds"]:
                if c["breath_db"] != breath_db:
                    continue
                x = next(x for x in c["gates"] if x["gate"] == g)
                t = [a + b for a, b in zip(t, [x["read"], x["voiced"], x["reading"], x["noisy"], x["none"], x["updates"]])]
                n += 1
        out[g] = (t[0] / max(1, t[1]), t[2] / max(1, t[5]), t[3] / max(1, t[5]), t[4] / max(1, t[5]), n)
    return out


def flat(res, c):
    v = dict(res[(c, "clean")][1])
    for snr in SNRS:
        v.update({f"{k} @{snr:g}": x for k, x in res[(c, snr)][1].items()})
    v.update(res[(c, "alone")][1])
    return v


def decide(res, hv, cand):
    """(a, criteria lost, b, c) for one candidate (a scorer name, e.g. B1h.G15u5)."""
    g = cand.split(".")[1]
    sh, ca = flat(res, SHIPPED), flat(res, cand)
    a = all(ca[k] for k, x in sh.items() if x) and ca["A1 all"] and ca["A2 worst env"]
    lost = [k for k, x in sh.items() if x and not ca[k]]
    b = res[(cand, "alone")][0]["all"] <= res[(SHIPPED, "alone")][0]["all"] + 0.005
    c = hv[g][1] >= hv["G15"][1] + 0.20 and hv[g][0] >= 0.80
    return a, lost, b, c


def choose(res, hv):
    """Explore: among candidates meeting (a)-(c), the most held-vowel updates with a reading; within 2 points, G15u (as specified)."""
    ok = [c for c in CANDS if all(x for i, x in enumerate(decide(res, hv, c)) if i != 1)]
    if not ok:
        return None
    best = max(hv[c.split(".")[1]][1] for c in ok)
    return next(c for c in ok if hv[c.split(".")[1]][1] >= best - 0.02)


def registered_rule(res, c):
    """The gate study's ship rule for one candidate: clean 1-9, N1-N3 at 30 and 20 dB, A1-A2."""
    v = flat(res, c)
    return all(v[k] for k in v if "@15" not in k)


def main():
    mode, cost_p = sys.argv[1], sys.argv[2]
    kind, _, picked = mode.partition(":")
    if not (mode == "explore" or (kind == "confirm" and f"B1h.{picked}" in CANDS)):
        raise SystemExit(f"refused: mode {mode!r}; use explore, or confirm:<the candidate picked on explore>")
    cost = None if cost_p == "-" else json.load(open(cost_p))
    units = S.load(sys.argv[3:])
    spk, base, res = criteria(units, cost)
    ns = {x: sum(1 for v in spk.values() if v == x) for x in ("F", "M")}
    print(f"mode {mode}; speakers {len(base)} (F {ns['F']}, M {ns['M']})")
    for c in [UNGATED, SHIPPED] + CANDS:
        m, v = res[(c, "clean")]
        print(f"{c}@6 clean: n {m['n_speakers']} cover {S.fmt(m, 'coverage', '{:.2f}')} bias {S.fmt(m, 'bias')} LoA [{S.fmt(m, 'loa_lo')},{S.fmt(m, 'loa_hi')}] "
              f"r {S.fmt(m, 'r_within_sex', '{:.2f}')} repSD {S.fmt(m, 'repeat_sd_median', '{:.2f}')} slope {S.fmt(m, 'slope', '{:.2f}')} | {GS.tag(v)}")
        for snr in SNRS:
            n, nv = res[(c, snr)]
            print(f"   {snr:g} dB: cover {S.fmt(n, 'coverage', '{:.2f}')} bias {S.fmt(n, 'bias')} LoA [{S.fmt(n, 'loa_lo')},{S.fmt(n, 'loa_hi')}] "
                  f"shift {S.fmt(n, 'shift')} von {S.fmt(n, 'von_median', '{:.1f}')} | {GS.tag(nv)}")
        a, av = res[(c, "alone")]
        print(f"   noise alone: pooled {a['all']:.4f}, worst environment {a['worst']:.4f} | {GS.tag(av)}")
    for bd in (10.0, 20.0):
        h = held(base, bd)
        for g, (fr, rd, nz, no, n) in h.items():
            print(f"held vowel, breath {bd:g} dB under, {g}: {n} speakers; voiced frames passing the gate {fr:.3f}; app updates from 3.5 s: reading {rd:.3f}, too noisy {nz:.3f}, none {no:.3f}")
    hv = held(base, 10.0)
    if kind == "explore":
        for cand in CANDS:
            show_decision(res, hv, cand)
        pick = choose(res, hv)
        print(f"\nPICKED ON EXPLORE: {pick or 'none meets (a)-(c): no confirm run'}")
    else:
        ship = show_decision(res, hv, f"B1h.{picked}")
        print(f"DECISION (part B): SHIP B1h.{picked}" if ship else f"DECISION (part B): do not ship B1h.{picked}; keep G15")


def show_decision(res, hv, cand):
    g = cand.split(".")[1]
    a, lost, b, c = decide(res, hv, cand)
    t_new = (lambda v: math.ceil(v) if v == v else float("nan"))(res[(cand, 20.0)][0]["von_median"])
    print(f"\n{cand}:")
    print(f"(a) passes every criterion G15 passes, and A1-A2: {a}" + (f" (lost: {', '.join(lost)})" if lost else ""))
    print(f"(b) noise alone pooled {res[(cand, 'alone')][0]['all']:.4f} <= G15 {res[(SHIPPED, 'alone')][0]['all']:.4f} + 0.005: {b}")
    print(f"(c) held vowel (breath 10 dB under): reading {hv[g][1]:.3f} >= G15 {hv['G15'][1]:.3f} + 0.20 and frames {hv[g][0]:.3f} >= 0.80: {c}")
    print(f"gate study's ship rule on these speakers (clean 1-9, N1-N3 at 30 and 20 dB, A1-A2): shipped G15 {registered_rule(res, SHIPPED)}, {g} {registered_rule(res, cand)}")
    print(f"'Too noisy' threshold: median voice over noise at 20 dB added noise, rounded up: {t_new} dB; registered: max({TOO_NOISY_DB}, that) = {max(TOO_NOISY_DB, t_new) if t_new == t_new else TOO_NOISY_DB} dB if it ships")
    return a and b and c


if __name__ == "__main__":
    main()
