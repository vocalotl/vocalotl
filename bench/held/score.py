"""Score the held-/IY/ live candidate on real sustained vowels (docs/research/prereg-held-iy.md). Standard library only.
   python3 -I bench/held/score.py bench/held/speakers.json explore|confirm held-0.jsonl[.gz] ...
explore: the calibration constants (median over explore speakers of mean live reading minus reference) and the same table on explore.
confirm: the registered table with the constants from explore; scored once.
Reference R (decisional): saved-take fuse of the speaker's held /a/ at normal pitch (`ref_a`). R_i (secondary, for the outcome rule):
the same on the speaker's three held /i/ (`ref_i`), i.e. the offline measurement of the audio the live estimator sees."""

import gzip, json, math, random, statistics as st, sys

LOA = math.log(1.076)  # the 7.6 % resonance change threshold of the app
WARPS = {"warp0.90": 0.90, "warp0.95": 0.95, "warp1.05": 1.05, "warp1.10": 1.10}
F0X = ["f0x0.70", "f0x1.40"]
CHUNK_MS, LOOKAHEAD_MS, W = 150.0, 45.0, 1.0
REFS = {"R": "ref_a", "R_i": "ref_i", "R_au": "ref_au"}
FINITE = lambda v: v is not None and v == v and abs(
    v
) < 0.4999  # a reference at the +-0.5 warp bound did not fit


def load(paths):
    units = []
    for p in paths:
        op = gzip.open if p.endswith(".gz") else open
        with op(p, "rt") as f:
            units += [json.loads(l) for l in f if l.strip()]
    return units


def vals(r):
    return [v for v in r["value"] if v is not None] if r else []


def nonoverlap(r, w):
    out, last = [], -1e9
    for i, v in enumerate(r["value"]):
        t = 0.1 * (i + 1)
        if v is not None and t - last >= w - 1e-9:
            out.append(v)
            last = t
    return out


def pearson(a, b):
    ma, mb = st.fmean(a), st.fmean(b)
    sa = math.sqrt(sum((x - ma) ** 2 for x in a))
    sb = math.sqrt(sum((y - mb) ** 2 for y in b))
    return (
        sum((x - ma) * (y - mb) for x, y in zip(a, b)) / (sa * sb)
        if sa > 0 and sb > 0
        else float("nan")
    )


def r_within(rows):
    a, b = [], []
    for sx in ("F", "M"):
        g = [(x[2], x[3]) for x in rows if x[1] == sx]
        if len(g) >= 3:
            mr, mm = st.fmean(x[0] for x in g), st.fmean(x[1] for x in g)
            a += [x[1] - mm for x in g]
            b += [x[0] - mr for x in g]
    return pearson(a, b)


def metrics(spk, base, var, key, K, stream="stream_i"):
    rows = []  # (id, sex, R, mean live, single-reading errors, non-overlap SD)
    elig = got = 0
    costs = []
    for s, sex in spk.items():
        u = base.get(s)
        if not u or stream not in u:
            continue
        r = u[stream]
        costs += [c for c in r["cost_ms"] if c is not None]
        for v, e in zip(r["value"], r["eligible"]):
            if e:
                elig += 1
                got += v is not None
        R = u.get(key)
        x = [v - K for v in vals(r)]
        if not x or not FINITE(R):
            continue
        no = [v - K for v in nonoverlap(r, W)]
        rows.append(
            (
                s,
                sex,
                R,
                st.fmean(x),
                [v - R for v in x],
                st.stdev(no) if len(no) >= 3 else None,
            )
        )
    out = {"n_speakers": len(rows), "coverage": got / elig if elig else float("nan")}
    if len(rows) < 6:
        return out
    out["bias"] = st.fmean(m - R for _, _, R, m, _, _ in rows)
    bf = [m - R for _, sx, R, m, _, _ in rows if sx == "F"]
    bm = [m - R for _, sx, R, m, _, _ in rows if sx == "M"]
    out["bias_F"], out["bias_M"] = (st.fmean(bf) if bf else float("nan")), (
        st.fmean(bm) if bm else float("nan")
    )
    out["sex_bias_diff"] = out["bias_F"] - out["bias_M"]
    out["r_within_sex"] = r_within(rows)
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
    costs.sort()
    p95 = costs[int(0.95 * (len(costs) - 1))] if costs else float("nan")
    out["cost_p95_ms"] = p95
    out["latency_ms"] = CHUNK_MS + LOOKAHEAD_MS + 3 * p95
    num = den = numf = 0.0
    f0d = {v: [] for v in F0X}
    for s in spk:
        u = base.get(s)
        if not u or stream not in u:
            continue
        lb, fb = vals(u[stream]), u.get(key)
        if not lb or not FINITE(fb):
            continue
        mb = st.fmean(lb)
        for v, alpha in list(WARPS.items()) + [(f, None) for f in F0X]:
            c = var.get((s, v))
            if not c or stream not in c:
                continue
            lv, fv = vals(c[stream]), c.get(key)
            if not lv or not FINITE(fv):
                continue
            dl, df = st.fmean(lv) - mb, fv - fb
            if alpha is None:
                f0d[v].append(dl - df)
            else:
                la = math.log(alpha)
                num += dl * la
                numf += df * la
                den += la * la
    out["warp_slope"] = num / den if den else float("nan")
    out["warp_slope_ref"] = numf / den if den else float("nan")
    for v in F0X:
        out[f"{v}_minus_ref"] = st.fmean(f0d[v]) if f0d[v] else float("nan")
    out["_rows"] = rows
    return out


def verdict(m):
    g = lambda k, d: m[k] if k in m and m[k] == m[k] else d
    return {
        "1 bias": abs(g("bias", 9)) <= 0.02,
        "2 sex": abs(g("sex_bias_diff", 9)) <= 0.03,
        "3 r": g("r_within_sex", -9) >= 0.80,
        "4 loa": g("loa_lo", -9) >= -LOA and g("loa_hi", 9) <= LOA,
        "5 repeat": g("repeat_sd_median", 9) <= 0.03,
        "6 coverage": g("coverage", 0) >= 0.90,
        "7 warp": 0.80 <= g("warp_slope", 0) <= 1.20
        and g("warp_slope", 0) >= g("warp_slope_ref", 9) - 0.10,
        "8 f0": all(abs(g(f"{v}_minus_ref", 9)) <= 0.03 for v in F0X),
        "9 cost": g("cost_p95_ms", 99) <= 15 and g("latency_ms", 999) <= 250,
    }


def boot_ci(rows, f, n=2000, seed=1):
    rng = random.Random(seed)
    xs = []
    for _ in range(n):
        smp = [rows[rng.randrange(len(rows))] for _ in rows]
        v = f(smp)
        if v == v:
            xs.append(v)
    xs.sort()
    return xs[int(0.025 * len(xs))], xs[int(0.975 * len(xs)) - 1]


def main():
    lst = json.load(open(sys.argv[1]))
    which = sys.argv[2]
    units = load(sys.argv[3:])
    base = {u["id"]: u for u in units if not u["variant"]}
    var = {(u["id"], u["variant"]): u for u in units if u["variant"]}
    spk_e = {s: sx for sx, ss in lst["explore"].items() for s in ss}
    spk_c = {s: sx for sx, ss in lst["confirm"].items() for s in ss}
    print(f"units {len(units)}; base speakers {len(base)}")
    for name, key in REFS.items():
        print(
            f"  {name} ({key}): finite for {sum(FINITE(u.get(key)) for u in base.values())}, at the warp bound "
            f"{sum(u.get(key) is not None and abs(u[key]) >= 0.4999 for u in base.values())}"
        )
    K = {}
    for name, key in REFS.items():
        d = [
            st.fmean(vals(base[s]["stream_i"])) - base[s][key]
            for s in spk_e
            if s in base
            and "stream_i" in base[s]
            and vals(base[s]["stream_i"])
            and FINITE(base[s].get(key))
        ]
        K[name] = st.median(d) if d else 0.0
    print("calibration constants (explore):", {k: round(v, 4) for k, v in K.items()})
    spk = spk_e if which == "explore" else spk_c
    print(f"\n{which}: {len(spk)} listed speakers")
    print(
        "ref n cover bias biasF biasM r_ws LoA repSD warp(ref) f0x0.7 f0x1.4 p95ms latency | pass"
    )
    res = {}
    for name, key in REFS.items():
        m = metrics(spk, base, var, key, K[name])
        res[name] = m
        c = verdict(m)
        g = lambda k, f="{:+.3f}": f.format(m[k]) if k in m and m[k] == m[k] else "-"
        print(
            f"{name} {m['n_speakers']} {m['coverage']:.2f} {g('bias')} {g('bias_F')} {g('bias_M')} {g('r_within_sex', '{:.2f}')} "
            f"[{g('loa_lo')},{g('loa_hi')}] {g('repeat_sd_median', '{:.3f}')} {g('warp_slope', '{:.2f}')}({g('warp_slope_ref', '{:.2f}')}) "
            f"{g('f0x0.70_minus_ref')} {g('f0x1.40_minus_ref')} {g('cost_p95_ms', '{:.1f}')} {g('latency_ms', '{:.0f}')} | "
            + (
                "ALL"
                if all(c.values())
                else "fail: " + ",".join(k for k, v in c.items() if not v)
            )
        )
        rows = m.get("_rows")
        if rows and len(rows) >= 6:
            lo, hi = boot_ci(rows, lambda r: st.fmean(x[3] - x[2] for x in r))
            rlo, rhi = boot_ci(rows, r_within)
            print(
                f"   bias 95% CI [{lo:+.3f}, {hi:+.3f}]; r within sex 95% CI [{rlo:.2f}, {rhi:.2f}]; n repeat {m['n_repeat']}"
            )
    # secondary: i_n alone (one held /i/ at normal pitch) against R
    m = metrics(spk, base, var, "ref_a", K["R"], stream="stream_in")
    g = lambda k, f="{:+.3f}": f.format(m[k]) if k in m and m[k] == m[k] else "-"
    print(
        f"secondary, i_n alone vs R: n {m['n_speakers']} coverage {m['coverage']:.2f} bias {g('bias')} r {g('r_within_sex', '{:.2f}')} "
        f"LoA [{g('loa_lo')},{g('loa_hi')}]"
    )
    # registered outcome
    cR, cI = verdict(res["R"]), verdict(res["R_i"])
    own = [k for k in cR if k[0] in "56789"]
    agree = [k for k in cR if k[0] in "1234"]
    if all(cR.values()):
        out = "SHIP FOR A HELD-EE DRILL (all nine against R): mockup round next"
    elif all(cR[k] for k in own) and all(cI[k] for k in agree):
        out = "NOT SHOWN: the estimator passes 5-9 and agrees with the offline measurement of the same /i/, but not with R; needs an English same-speaker reference"
    else:
        out = "DON'T SHIP"
    print(f"\nOutcome ({which}): {out}")


if __name__ == "__main__":
    main()
