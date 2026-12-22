"""Score the live weight and breathiness candidates (docs/research/prereg-live-vq.md). Standard library only.
   python3 -I bench/livevq/score.py bench/livevq/speakers.json explore|confirm COST.json live-vq-0.jsonl[.gz] ...
explore: the calibration constants (median over explore speakers of mean live reading minus the saved take of the same audio) and the
same tables on explore. confirm: the registered tables with the constants from explore; scored once. COST.json: output of
bench/livevq/web/bench.mjs (criterion 9); "-" when not available (criterion 9 then fails)."""

import gzip, json, math, random, statistics as st, sys

CANDS = ["W1", "W1n", "W1f", "W2", "B1", "B1n", "B1h"]
WINDOWS = [1.0, 3.0, 6.0]
UPDATE_S = 0.1
CHUNK_MS = 150.0
# per measure: band (the app's VQ_BAND_DB), bias, sex difference, repeat SD, F0 bounds (dB); saved-take key; app minimum frames
LIM = {
    "weight": dict(
        band=5.0,
        bias=1.3,
        sex=2.0,
        rep=2.0,
        f0=2.0,
        key="h1h2_star",
        nkey="n_frames_corrected",
        nmin=150,
        delay_ms=45.0,
    ),
    "breath": dict(
        band=2.6,
        bias=0.7,
        sex=1.0,
        rep=1.0,
        f0=1.0,
        key="cpps_vowels",
        nkey="cpps_frames",
        nmin=1000,
        delay_ms=80.0,
    ),
}
CHANGE = {
    "weight": {"h1m6": -6.0, "h1m3": -3.0, "h1p3": 3.0, "h1p6": 6.0},
    "breath": {"apm6": -6.0, "app6": 6.0, "app12": 12.0},
}
F0X = ["f0x0.70", "f0x1.40"]
START_S = (
    20.0
)  # relative option: the start reference is the mean of the readings in the first 20 s of the session
R_MIN = 0.80
COST_P95_MS, LATENCY_MS = 25.0, 250.0


def measure_of(c):
    return "weight" if c.startswith("W") else "breath"


def load(paths):
    units = []
    for p in paths:
        op = gzip.open if p.endswith(".gz") else open
        with op(p, "rt") as f:
            units += [json.loads(l) for l in f if l.strip()]
    return units


def run_of(u, stream, cand):
    s = u.get(f"stream_{stream}")
    if not s:
        return None
    for r in s["runs"]:
        if r["cand"] == cand:
            return r
    return None


def key(w):
    return str(int(w)) if float(w).is_integer() else str(w)


def vals(r, w):
    return [v for v in r["value"][key(w)] if v is not None] if r else []


def nonoverlap(r, w, t_from=0.0):
    """Readings at least one window apart (the first at or after t_from, then the next one >= w s later)."""
    out, last = [], -1e9
    for i, v in enumerate(r["value"][key(w)]):
        t = UPDATE_S * (i + 1)
        if v is not None and t >= t_from - 1e-9 and t - last >= w - 1e-9:
            out.append(v)
            last = t
    return out


def pearson(a, b):
    if len(a) < 3:
        return float("nan")
    ma, mb = st.fmean(a), st.fmean(b)
    sa = math.sqrt(sum((x - ma) ** 2 for x in a))
    sb = math.sqrt(sum((y - mb) ** 2 for y in b))
    return (
        sum((x - ma) * (y - mb) for x, y in zip(a, b)) / (sa * sb)
        if sa > 0 and sb > 0
        else float("nan")
    )


def ref(u, m, which="saved_b", gate=True):
    """Saved-take value of a unit, None when the app would not show it (too few frames, no pitch) or it is missing."""
    s = u.get(which) if u else None
    if not s:
        return None
    L = LIM[m]
    v = s.get(L["key"])
    if v is None or not math.isfinite(v):
        return None
    if gate and ((s.get(L["nkey"]) or 0) < L["nmin"] or s.get("f0_median") is None):
        return None
    return v


def slope0(xs, ys):
    den = sum(x * x for x in xs)
    return sum(x * y for x, y in zip(xs, ys)) / den if den > 0 else float("nan")


def cost_of(cost, cand):
    """Worst 95th percentile over the bench runs (ms per 100 ms update), NaN without a bench."""
    if not cost or cand not in cost.get("candidates", {}):
        return float("nan")
    return max(r["p95_ms"] for r in cost["candidates"][cand])


def metrics(spk, base, var, cand, w, K, cost):
    m = measure_of(cand)
    L = LIM[m]
    rows = []  # (id, sex, R, mean live, errors of single readings, sd of non-overlapping readings, R of take A)
    elig = got = 0
    rel = []  # relative option: per speaker the squared changes of non-overlapping readings after the start
    n_ref_missing = 0
    for s, sex in spk.items():
        u = base.get(s)
        r = run_of(u, "b", cand) if u else None
        if r is None:
            continue
        for v, e in zip(r["value"][key(w)], r["eligible"][key(w)]):
            if e:
                elig += 1
                got += v is not None
        # relative option (no calibration, no saved take)
        first = [
            v
            for i, v in enumerate(r["value"][key(w)])
            if v is not None and UPDATE_S * (i + 1) <= START_S
        ]
        later = nonoverlap(r, w, START_S + w)
        if len(first) >= 5 and len(later) >= 3:
            r0 = st.fmean(first)
            rel.append(st.fmean([(v - r0) ** 2 for v in later]))
        R = ref(u, m)
        if R is None:
            n_ref_missing += 1
            continue
        x = [v - K for v in vals(r, w)]
        if not x:
            continue
        no = [v - K for v in nonoverlap(r, w)]
        rows.append(
            (
                s,
                sex,
                R,
                st.fmean(x),
                [v - R for v in x],
                st.stdev(no) if len(no) >= 3 else None,
                ref(u, m, "saved_a"),
            )
        )
    out = {
        "n_speakers": len(rows),
        "n_ref_missing": n_ref_missing,
        "coverage": got / elig if elig else float("nan"),
    }
    out["rel_noise"] = math.sqrt(st.fmean(rel)) if len(rel) >= 6 else float("nan")
    out["rel_band"] = 1.96 * out["rel_noise"]
    out["n_rel"] = len(rel)
    p95 = cost_of(cost, cand)
    out["cost_p95_ms"] = p95
    out["latency_ms"] = CHUNK_MS + L["delay_ms"] + p95
    # responses on the copies: live (mean reading on the copy minus on `id`) against the saved take (same), same utterances
    xs, ys, ds, dl = [], [], [], []
    f0d = {v: [] for v in F0X}
    for s in spk:
        c0 = var.get((s, "id"))
        l0 = vals(run_of(c0, "w", cand), w) if c0 else []
        s0 = ref(c0, m, "saved_w", gate=False) if c0 else None
        if not l0 or s0 is None:
            continue
        for v in list(CHANGE[m]) + F0X:
            c = var.get((s, v))
            lv = vals(run_of(c, "w", cand), w) if c else []
            sv = ref(c, m, "saved_w", gate=False) if c else None
            if not lv or sv is None:
                continue
            dlive, dsaved = st.fmean(lv) - st.fmean(l0), sv - s0
            if v in F0X:
                f0d[v].append(dlive - dsaved)
            else:
                xs.append(dsaved)
                ys.append(dlive)
                ds.append(CHANGE[m][v])
                dl.append(dlive)
    out["slope"] = slope0(xs, ys)
    out["n_slope"] = len(xs)
    out["slope_live_vs_design"] = slope0(ds, dl)
    out["slope_saved_vs_design"] = slope0(ds, xs)
    for v in F0X:
        out[f"{v}_minus_saved"] = st.fmean(f0d[v]) if f0d[v] else float("nan")
        out[f"n_{v}"] = len(f0d[v])
    out["_rows"] = rows
    if len(rows) < 6:
        return out
    d = [mm - R for _, _, R, mm, _, _, _ in rows]
    out["bias"] = st.fmean(d)
    bf = [mm - R for _, sx, R, mm, _, _, _ in rows if sx == "F"]
    bm = [mm - R for _, sx, R, mm, _, _, _ in rows if sx == "M"]
    out["bias_F"] = st.fmean(bf) if bf else float("nan")
    out["bias_M"] = st.fmean(bm) if bm else float("nan")
    out["sex_bias_diff"] = out["bias_F"] - out["bias_M"]
    a, b = [], []
    for sx in ("F", "M"):
        g = [(R, mm) for _, s2, R, mm, _, _, _ in rows if s2 == sx]
        if len(g) >= 3:
            mr, mmn = st.fmean(x[0] for x in g), st.fmean(x[1] for x in g)
            a += [x[1] - mmn for x in g]
            b += [x[0] - mr for x in g]
    out["r_within_sex"] = pearson(a, b)
    means = [st.fmean(r[4]) for r in rows]
    within = [st.pvariance(r[4]) for r in rows]
    sd = math.sqrt(st.pvariance(means) + st.fmean(within))
    out["loa_lo"], out["loa_hi"] = (
        st.fmean(means) - 1.96 * sd,
        st.fmean(means) + 1.96 * sd,
    )
    sds = [r[5] for r in rows if r[5] is not None]
    out["repeat_sd_median"] = st.median(sds) if sds else float("nan")
    out["n_repeat"] = len(sds)
    da = [r[3] - r[6] for r in rows if r[6] is not None]
    out["vs_take_a_sd"] = st.stdev(da) if len(da) > 2 else float("nan")
    return out


def ok(x, f):
    return isinstance(x, (int, float)) and math.isfinite(x) and f(x)


def verdict(m, cand):
    L = LIM[measure_of(cand)]
    return {
        "1 bias": ok(m.get("bias"), lambda v: abs(v) <= L["bias"]),
        "2 sex": ok(m.get("sex_bias_diff"), lambda v: abs(v) <= L["sex"]),
        "3 r": ok(m.get("r_within_sex"), lambda v: v >= R_MIN),
        "4 loa": ok(m.get("loa_lo"), lambda v: v >= -L["band"])
        and ok(m.get("loa_hi"), lambda v: v <= L["band"]),
        "5 repeat": ok(m.get("repeat_sd_median"), lambda v: v <= L["rep"]),
        "6 coverage": ok(m.get("coverage"), lambda v: v >= 0.90),
        "7 slope": ok(m.get("slope"), lambda v: 0.80 <= v <= 1.20),
        "8 f0": all(
            ok(m.get(f"{v}_minus_saved"), lambda x: abs(x) <= L["f0"]) for v in F0X
        ),
        "9 cost": ok(m.get("cost_p95_ms"), lambda v: v <= COST_P95_MS)
        and ok(m.get("latency_ms"), lambda v: v <= LATENCY_MS),
    }


def verdict_rel(m, cand):
    L = LIM[measure_of(cand)]
    c = verdict(m, cand)
    return {
        "R noise": ok(m.get("rel_band"), lambda v: v <= L["band"]),
        "6 coverage": c["6 coverage"],
        "7 slope": c["7 slope"],
        "9 cost": c["9 cost"],
    }


def boot_ci(rows, f, n=2000, seed=1):
    rng = random.Random(seed)
    xs = []
    for _ in range(n):
        smp = [rows[rng.randrange(len(rows))] for _ in rows]
        try:
            xs.append(f(smp))
        except Exception:
            pass
    xs.sort()
    return xs[int(0.025 * len(xs))], xs[int(0.975 * len(xs)) - 1]


def fmt(m, k, f="{:+.2f}"):
    v = m.get(k)
    return f.format(v) if isinstance(v, (int, float)) and math.isfinite(v) else "-"


def main():
    lst = json.load(open(sys.argv[1]))
    which = sys.argv[2]
    cost = None if sys.argv[3] == "-" else json.load(open(sys.argv[3]))
    units = load(sys.argv[4:])
    base = {u["id"]: u for u in units if not u["variant"]}
    var = {(u["id"], u["variant"]): u for u in units if u["variant"]}
    spk_e = {s: sx for sx, ss in lst["explore"].items() for s in ss}
    spk_c = {s: sx for sx, ss in lst["confirm"].items() for s in ss}
    print(
        f"units {len(units)}; base speakers {len(base)} of {len(lst['sex'])} listed; copies {len(var)}"
    )
    for m in LIM:
        print(
            f"  saved take B shown by the app ({m}): {sum(1 for u in base.values() if ref(u, m) is not None)}"
        )
    K = {}
    for c in CANDS:
        for w in WINDOWS:
            d = []
            for s in spk_e:
                u = base.get(s)
                R = ref(u, measure_of(c))
                x = vals(run_of(u, "b", c), w) if u else []
                if R is not None and x:
                    d.append(st.fmean(x) - R)
            K[(c, w)] = st.median(d) if d else 0.0
    print(
        "calibration constants (explore, dB):",
        {f"{c}@{w:g}": round(v, 2) for (c, w), v in K.items()},
    )
    spk = spk_e if which == "explore" else spk_c
    print(f"\n{which}: {len(spk)} listed speakers")
    res = {}
    for meas in LIM:
        L = LIM[meas]
        print(
            f"\n## {meas} (band {L['band']} dB; bias <= {L['bias']}, sex <= {L['sex']}, r >= {R_MIN}, repeat SD <= {L['rep']}, F0 <= {L['f0']})"
        )
        print(
            "cand n cover bias biasF biasM r_ws LoA repSD slope(live~saved) [live~design saved~design] f0x0.7 f0x1.4 p95ms latency | pass ; relative: noise band | pass"
        )
        for c in [c for c in CANDS if measure_of(c) == meas]:
            for w in WINDOWS:
                m = metrics(spk, base, var, c, w, K[(c, w)], cost)
                res[(c, w)] = m
                v, vr = verdict(m, c), verdict_rel(m, c)
                print(
                    f"{c}@{w:g} {m['n_speakers']} {fmt(m, 'coverage', '{:.2f}')} {fmt(m, 'bias')} {fmt(m, 'bias_F')} {fmt(m, 'bias_M')} "
                    f"{fmt(m, 'r_within_sex', '{:.2f}')} [{fmt(m, 'loa_lo')},{fmt(m, 'loa_hi')}] {fmt(m, 'repeat_sd_median', '{:.2f}')} "
                    f"{fmt(m, 'slope', '{:.2f}')} [{fmt(m, 'slope_live_vs_design', '{:.2f}')} {fmt(m, 'slope_saved_vs_design', '{:.2f}')}] "
                    f"{fmt(m, 'f0x0.70_minus_saved')} {fmt(m, 'f0x1.40_minus_saved')} {fmt(m, 'cost_p95_ms', '{:.1f}')} {fmt(m, 'latency_ms', '{:.0f}')} | "
                    + (
                        "ALL"
                        if all(v.values())
                        else "fail "
                        + ",".join(k.split()[0] for k, x in v.items() if not x)
                    ) + f" ; rel {fmt(m, 'rel_band', '{:.2f}')} (n {m['n_rel']}) | "
                    + (
                        "ALL"
                        if all(vr.values())
                        else "fail "
                        + ",".join(k.split()[0] for k, x in vr.items() if not x)
                    )
                )
                rows = m.get("_rows")
                if rows and len(rows) >= 6:
                    lo, hi = boot_ci(rows, lambda r: st.fmean(x[3] - x[2] for x in r))
                    print(
                        f"   bias 95% CI [{lo:+.2f}, {hi:+.2f}]; sd of mean live minus take A {fmt(m, 'vs_take_a_sd', '{:.2f}')}; "
                        f"n repeat {m.get('n_repeat')}; n slope pairs {m['n_slope']}; n F0 {m['n_f0x0.70']}/{m['n_f0x1.40']}; "
                        f"saved B not shown {m['n_ref_missing']}"
                    )
    print(f"\nDecision ({which}):")
    for meas in LIM:
        cs = [(c, w) for c in CANDS if measure_of(c) == meas for w in WINDOWS]
        full = [cw for cw in cs if all(verdict(res[cw], cw[0]).values())]
        relp = [cw for cw in cs if all(verdict_rel(res[cw], cw[0]).values())]
        if full:
            best = min(
                full, key=lambda cw: (cw[1], res[cw]["loa_hi"] - res[cw]["loa_lo"])
            )
            print(
                f"  {meas}: SHOW LIVE ON THE CHECK-IN SCALE: {best[0]} with a {best[1]:g} s window"
            )
        elif relp:
            best = min(relp, key=lambda cw: (cw[1], res[cw]["rel_noise"]))
            print(
                f"  {meas}: SHOW LIVE AS CHANGE FROM THE START ONLY: {best[0]} with a {best[1]:g} s window"
            )
        else:
            print(f"  {meas}: DON'T SHOW LIVE")
        only9 = [
            cw
            for cw in cs
            if [k for k, x in verdict(res[cw], cw[0]).items() if not x] == ["9 cost"]
        ]
        if only9 and not full:
            print(
                f"    (pass all but cost: {', '.join(f'{c}@{w:g}' for c, w in only9)})"
            )


if __name__ == "__main__":
    main()
