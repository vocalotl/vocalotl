"""Score stage B of the live vowel research (docs/research/prereg-live-vowels.md). Standard library only.
   python3 -I bench/livevowel/score.py bench/livevowel/speakers.json explore EXPLORE.jsonl.gz ...
   python3 -I bench/livevowel/score.py bench/livevowel/speakers.json confirm --explore EXPLORE.jsonl.gz ... --confirm CONFIRM.jsonl.gz ...
       --labeller-wasm-p95 MS
explore: calibration constants per candidate (median over explore speakers of mean live reading minus saved-take fuse of B), the explore
table, and the threshold theta chosen by the registered rule. confirm: the registered table on confirm with the explore constants and theta;
scored once. The per-speaker quantities come from bench/live/score.py (`metrics`), unchanged; only the latency term differs (below)."""

import json, math, os, statistics as st, sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../live"))
import score as S  # noqa: E402  (bench/live/score.py)

S.LOOKAHEAD_MS = 92.5  # the labeller's look-ahead replaces the F0 tracker's 45 ms in latency = 150 + 92.5 + 3 x p95 (+ labeller p95)
THETAS = ["0.0", "0.5", "0.7"]
WINDOWS = [3.0, 6.0, 10.0]
LOA = S.LOA


def verdict(m, lab_p95):
    c = S.verdict(m)
    lat = m.get("latency_ms", 999) + lab_p95
    c["latency"] = m.get("cost_p95_ms", 99) <= 15 and lab_p95 <= 10 and lat <= 300
    return c


def calib(base, spk_e, kind, w):
    d = []
    for s in spk_e:
        u = base.get(s)
        if u and u.get("crit_b") == "fuse":
            x = S.vals(S.run_of(u, "b", kind, w))
            if x:
                d.append(st.fmean(x) - u["saved_b"])
    return st.median(d) if d else 0.0


def table(name, spk, base, var, K, cands, lab_p95):
    print(f"\n{name}: {len(spk)} listed speakers; labeller wasm p95 {lab_p95:.1f} ms")
    print("cand n cover bias biasF biasM r_ws LoA repSD warp(fuse) f0x0.7 f0x1.4 p95ms latency | pass")
    res = {}
    for kind, w in cands:
        m = S.metrics(spk, base, var, kind, w, K[(kind, w)])
        c = verdict(m, lab_p95)
        res[(kind, w)] = (m, c)
        g = lambda k, f="{:+.3f}": f.format(m[k]) if k in m and m[k] == m[k] else "-"
        print(
            f"{kind}@{w:g} {m['n_speakers']} {m['coverage']:.2f} {g('bias')} {g('bias_F')} {g('bias_M')} {g('r_within_sex', '{:.2f}')} "
            f"[{g('loa_lo')},{g('loa_hi')}] {g('repeat_sd_median', '{:.3f}')} {g('warp_slope', '{:.2f}')}({g('warp_slope_fuse', '{:.2f}')}) "
            f"{g('f0x0.70_minus_fuse')} {g('f0x1.40_minus_fuse')} {g('cost_p95_ms', '{:.1f}')} {m.get('latency_ms', float('nan')) + lab_p95:.0f} | "
            + ("ALL" if all(c.values()) else "fail: " + ",".join(k for k, v in c.items() if not v))
        )
        rows = m.get("_rows")
        if rows and len(rows) >= 6:
            lo, hi = S.boot_ci(rows, lambda r: st.fmean(x[3] - x[2] for x in r))
            print(f"   bias 95% CI [{lo:+.3f}, {hi:+.3f}]; mean vs take A sd {m['vs_take_a_sd']:.3f}; n repeat {m['n_repeat']}")
    return res


def choose_theta(res):
    """Registered rule: the theta whose LV windows pass the most criteria 1-8 in total (3 + 6 + 10 s); ties: the narrower mean
    limits-of-agreement width; then the lower theta."""
    best = None
    for th in THETAS:
        n, wid = 0, []
        for w in WINDOWS:
            m, c = res[(f"LV_{th}", w)]
            n += sum(v for k, v in c.items() if k != "latency")
            if "loa_lo" in m:
                wid.append(m["loa_hi"] - m["loa_lo"])
        key = (-n, st.fmean(wid) if wid else 9.0, float(th))
        if best is None or key < best[0]:
            best = (key, th)
    return best[1]


def split(units):
    base = {u["id"]: u for u in units if not u["variant"]}
    var = {(u["id"], u["variant"]): u for u in units if u["variant"]}
    return base, var


def main():
    lst = json.load(open(sys.argv[1]))["B"]
    which = sys.argv[2]
    args = sys.argv[3:]
    lab_p95 = float(args[args.index("--labeller-wasm-p95") + 1]) if "--labeller-wasm-p95" in args else 0.0
    if which == "explore":
        ex = [a for a in args if a.endswith((".jsonl", ".gz"))]
        cf = []
    else:
        i, j = args.index("--explore"), args.index("--confirm")
        stop = lambda k: next((n for n in range(k + 1, len(args)) if args[n].startswith("--")), len(args))
        ex, cf = args[i + 1:stop(i)], args[j + 1:stop(j)]
    base_e, var_e = split(S.load(ex))
    spk_e = {s: sx for sx, ss in lst["explore"].items() for s in ss}
    spk_c = {s: sx for sx, ss in lst["confirm"].items() for s in ss}
    cands = [(f"LV_{th}", w) for th in THETAS for w in WINDOWS] + [("OR", w) for w in WINDOWS]
    K = {(k, w): calib(base_e, spk_e, k, w) for k, w in cands}
    print(f"explore units {sum(1 for _ in base_e)} base; fuse on B: {sum(1 for u in base_e.values() if u.get('crit_b') == 'fuse')}")
    print("calibration constants (explore):", {f"{k}@{w:g}": round(v, 4) for (k, w), v in K.items()})
    res_e = table("explore", spk_e, base_e, var_e, K, cands, lab_p95)
    th = choose_theta(res_e)
    print(f"\ntheta chosen on explore: {th}")
    if which == "explore":
        return
    base_c, var_c = split(S.load(cf))
    print(f"confirm units: {len(base_c)} base; fuse on B: {sum(1 for u in base_c.values() if u.get('crit_b') == 'fuse')}")
    dec = [(f"LV_{th}", w) for w in WINDOWS]
    res_c = table("confirm (decision rows: LV at the chosen theta; OR = oracle labels, not decisional)", spk_c, base_c, var_c, K,
                  dec + [("OR", w) for w in WINDOWS], lab_p95)
    ok = [kw for kw in dec if all(res_c[kw][1].values())]
    if ok:
        best = min(ok, key=lambda kw: kw[1])
        print(f"\nStage B decision (confirm): PASS with LV_{th} at a {best[1]:g} s window (stage A gate decides too)")
    else:
        print("\nStage B decision (confirm): FAIL (no window passes all nine)")


if __name__ == "__main__":
    main()
