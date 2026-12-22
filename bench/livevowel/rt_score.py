"""Score the live resonance retraining study (docs/research/prereg-live-vowels-2.md). Standard library only.
   python3 -I bench/livevowel/rt_score.py explore OUT.json LABELLER_P95_MS --phone F... --clean F... --free F...
       calibration constant per row and window = median over the speakers of the three arms of (mean live reading - saved-take fuse); the nine
       criteria per arm and window; the window rule (`windows`). OUT.json: constants, windows, verdicts (goes into rt_frozen.json).
   python3 -I bench/livevowel/rt_score.py confirm rt_frozen.json ARM F...
       the frozen constants and the arm's frozen window; the other windows and rows are printed for information and decide nothing.
Rows: APP (decisional: the app's path with the retrained labeller), OLD (the shipped labeller), APPOR (oracle labels). Quantities of
bench/live/score.py and criterion 9 of bench/livevowel/score.py, unchanged. `settled`: limits of agreement over the updates that criterion 6
counts as eligible only (not decisional). Prints pooled figures only."""

import json, math, os, statistics as st, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import pf_score as PF  # noqa: E402

S, V = PF.S, PF.V
KINDS = ("APP", "OLD", "APPOR")
WINDOWS = (10.0, 20.0, 30.0)
ARMS = ("phone", "clean", "free")


def load(paths):
    return V.split(S.load(paths))


def sexes(base):
    return {s: u["sex"] for s, u in base.items() if u.get("sex") in ("F", "M")}


def calibration(arms, kind, w):
    d = []
    for base, _ in arms.values():
        for s in sexes(base):
            u = base[s]
            x = S.vals(S.run_of(u, "b", kind, w)) if u.get("crit_b") == "fuse" and u.get("saved_b") is not None else []
            if x:
                d.append(st.fmean(x) - u["saved_b"])
    return st.median(d) if d else 0.0


def settled(base, kind, w, K):
    """Limits of agreement (as bench/live/score.py) over the eligible updates."""
    means, within = [], []
    for s in sexes(base):
        u = base[s]
        r = S.run_of(u, "b", kind, w)
        if r is None or u.get("crit_b") != "fuse" or u.get("saved_b") is None:
            continue
        e = [v - K - u["saved_b"] for v, ok in zip(r["value"], r["eligible"]) if ok and v is not None]
        if e:
            means.append(st.fmean(e))
            within.append(st.pvariance(e))
    if len(means) < 6:
        return float("nan"), float("nan")
    sd = math.sqrt(st.pvariance(means) + st.fmean(within))
    return st.fmean(means) - 1.96 * sd, st.fmean(means) + 1.96 * sd


def table(arm, units, K, lab, out):
    """-> {(kind, window): {criterion: bool}}"""
    base, var = units
    spk = sexes(base)
    f = sum(1 for v in spk.values() if v == "F")
    out(f"\n{arm}: {len(spk)} speakers (F {f}, M {len(spk) - f}); saved-take fuse on B: {sum(1 for s in spk if base[s].get('crit_b') == 'fuse')}")
    out("row n cover bias biasF biasM r_ws LoA repSD(n) warp(fuse) f0x0.7 f0x1.4 p95ms latency settledLoA | pass")
    res = {}
    for kind in KINDS:
        for w in WINDOWS:
            k = K[f"{kind}@{w:g}"]
            m = S.metrics(spk, base, var, kind, w, k)
            c = V.verdict(m, lab)
            res[(kind, w)] = c
            g = lambda q, fm="{:+.3f}": fm.format(m[q]) if q in m and m[q] == m[q] else "-"
            lo, hi = settled(base, kind, w, k)
            out(f"{kind}@{w:g} {m['n_speakers']} {m['coverage']:.2f} {g('bias')} {g('bias_F')} {g('bias_M')} {g('r_within_sex', '{:.2f}')} "
                f"[{g('loa_lo')},{g('loa_hi')}] {g('repeat_sd_median', '{:.3f}')}({m.get('n_repeat', 0)}) {g('warp_slope', '{:.2f}')}"
                f"({g('warp_slope_fuse', '{:.2f}')}) {g('f0x0.70_minus_fuse')} {g('f0x1.40_minus_fuse')} {g('cost_p95_ms', '{:.1f}')} "
                f"{m.get('latency_ms', float('nan')) + lab:.0f} [{lo:+.3f},{hi:+.3f}] | "
                + ("ALL" if all(c.values()) else "fail: " + ",".join(q for q, v in c.items() if not v)))
    return res


def windows(res):
    """Registered rule: read = the shortest window at which APP passes all nine in the phone and the clean arm; free = the shortest at
    which it passes in the free arm; None when there is none."""
    ok = lambda arm, w: all(res[arm][("APP", w)].values())
    return {"read": next((w for w in WINDOWS if ok("phone", w) and ok("clean", w)), None),
            "free": next((w for w in WINDOWS if ok("free", w)), None)}


def explore(paths, lab, out=print):
    arms = {a: load(paths[a]) for a in ARMS}
    K = {f"{k}@{w:g}": calibration(arms, k, w) for k in KINDS for w in WINDOWS}
    out("calibration constants (ln, median over the explore speakers of the three arms): " + json.dumps({k: round(v, 4) for k, v in K.items()}))
    res = {a: table(a, arms[a], K, lab, out) for a in ARMS}
    win = windows(res)
    out(f"\nwindow rule: read-aloud (phone and clean) {win['read']}; free speech {win['free']}")
    return {"calibration_ln": K, "windows_s": win, "labeller_wasm_p95_ms": lab,
            "passes": {a: [w for w in WINDOWS if all(res[a][("APP", w)].values())] for a in ARMS}}


def confirm(fz, arm, paths, out=print):
    assert arm in ("phone", "clean")
    w = fz["windows_s"]["read"]
    assert w in WINDOWS, "no window passed on explore: there is nothing to confirm"
    c = table(f"{arm} confirm", load(paths), fz["calibration_ln"], fz["labeller_wasm_p95_ms"], out)[("APP", w)]
    ok = all(c.values())
    out(f"\n{arm} arm (confirm): {'PASS' if ok else 'FAIL'} (APP at {w:g} s, all nine criteria)")
    return ok


def main(a):
    if a[0] == "explore":
        paths, cur = {}, None
        for v in a[3:]:
            if v.startswith("--"):
                cur = paths.setdefault(v[2:], [])
            else:
                cur.append(v)
        json.dump(explore(paths, float(a[2])), open(a[1], "w"), indent=1)
    else:
        confirm(json.load(open(a[1])), a[2], a[3:])


if __name__ == "__main__":
    main(sys.argv[1:])
