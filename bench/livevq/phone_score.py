"""Score the live weight and breathiness phone check (docs/research/prereg-live-vq-phone.md). Standard library only.
   python3 bench/livevq/phone_score.py COST.json livevq_phone_*.jsonl.gz ...
Every speaker in the files is scored (no explore split: the calibration constants are fixed from the first study, K below). Criteria
1-8 as bench/livevq/score.py on the clean stream; criterion 9 from COST.json (the first study's bench: same code). Noise conditions
N1-N3 per SNR against the saved take of the clean take B. Prints pooled figures only (no speaker id)."""

import json, math, os, statistics as st, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score as S  # noqa: E402

# calibration constants of the first study (bench/livevq/explore.txt), fixed
K = {
    ("W1", 1.0): 0.38, ("W1", 3.0): 0.25, ("W1", 6.0): 0.37,
    ("W1n", 1.0): -0.34, ("W1n", 3.0): -0.23, ("W1n", 6.0): -0.38,
    ("W1f", 1.0): 0.70, ("W1f", 3.0): 0.56, ("W1f", 6.0): 0.53,
    ("W2", 1.0): -2.35, ("W2", 3.0): -2.30, ("W2", 6.0): -2.36,
    ("B1", 1.0): -1.42, ("B1", 3.0): -1.38, ("B1", 6.0): -1.36,
    ("B1n", 1.0): 0.69, ("B1n", 3.0): 0.62, ("B1n", 6.0): 0.63,
    ("B1h", 1.0): -1.42, ("B1h", 3.0): -1.38, ("B1h", 6.0): -1.36,
}  # fmt: skip
PRIMARY = {"weight": ("W1f", 6.0), "breath": ("B1h", 3.0)}
NOISE_CANDS = ["W1f", "B1h"]
SNRS = [30.0, 20.0, 15.0]
SHIP_SNR = 20.0
COVER = 0.90


def cond(u, snr):
    for c in (u.get("noise") or {}).get("conds", []):
        if c["snr"] == snr:
            return c
    return None


def run_in(runs, cand):
    return next((r for r in runs if r["cand"] == cand), None)


def noise_metrics(spk, base, cand, w, snr):
    """N1 bias and N2 limits of agreement of noisy readings against the clean saved take B; N3 coverage over the updates that are
    eligible on the clean stream; also the shift (noisy minus clean live), the app's voice over noise, and bias per environment."""
    m = S.measure_of(cand)
    k = S.key(w)
    rows, elig, got, shift, von, env = [], 0, 0, [], [], {}
    for s in spk:
        u = base.get(s)
        c = cond(u, snr) if u else None
        clean = S.run_of(u, "b", cand) if u else None
        r = run_in(c["runs"], cand) if c else None
        if r is None or clean is None:
            continue
        if c.get("von") is not None:
            von.append(c["von"])
        for v, e in zip(r["value"][k], clean["eligible"][k]):
            if e:
                elig += 1
                got += v is not None
        x = [v - K[(cand, w)] for v in r["value"][k] if v is not None]
        xc = [v - K[(cand, w)] for v in clean["value"][k] if v is not None]
        if x and xc:
            shift.append(st.fmean(x) - st.fmean(xc))
        R = S.ref(u, m)
        if R is None or not x:
            continue
        rows.append((st.fmean(x) - R, [v - R for v in x]))
        env.setdefault(u["noise"]["env"], []).append(st.fmean(x) - R)
    out = {"n": len(rows), "coverage": got / elig if elig else float("nan")}
    out["shift"] = st.fmean(shift) if shift else float("nan")
    out["von_median"] = st.median(von) if von else float("nan")
    out["von_p10"] = sorted(von)[int(0.1 * (len(von) - 1))] if von else float("nan")
    out["env_bias"] = {e: (len(v), st.fmean(v)) for e, v in sorted(env.items())}
    if len(rows) >= 6:
        out["bias"] = st.fmean(r[0] for r in rows)
        means = [st.fmean(r[1]) for r in rows]
        sd = math.sqrt(st.pvariance(means) + st.fmean(st.pvariance(r[1]) for r in rows))
        out["loa_lo"], out["loa_hi"] = (
            st.fmean(means) - 1.96 * sd,
            st.fmean(means) + 1.96 * sd,
        )
    return out


def noise_verdict(n, cand):
    L = S.LIM[S.measure_of(cand)]
    return {
        "N1 bias": S.ok(n.get("bias"), lambda v: abs(v) <= L["band"] / 2),
        "N2 loa": S.ok(n.get("loa_lo"), lambda v: v >= -L["band"])
        and S.ok(n.get("loa_hi"), lambda v: v <= L["band"]),
        "N3 coverage": S.ok(n.get("coverage"), lambda v: v >= COVER),
    }


def alone(spk, base, cand, w):
    """Share of the updates of the noise-alone stream with a reading, overall and per environment."""
    k = S.key(w)
    tot, env = [0, 0], {}
    for s in spk:
        u = base.get(s)
        a = (u.get("noise") or {}).get("alone") if u else None
        r = run_in(a["runs"], cand) if a else None
        if r is None:
            continue
        n, g = len(r["value"][k]), sum(v is not None for v in r["value"][k])
        tot[0] += n
        tot[1] += g
        e = env.setdefault(u["noise"]["env"], [0, 0])
        e[0] += n
        e[1] += g
    rate = lambda t: t[1] / t[0] if t[0] else float("nan")
    return rate(tot), {e: rate(t) for e, t in sorted(env.items())}


def main():
    cost = None if sys.argv[1] == "-" else json.load(open(sys.argv[1]))
    units = S.load(sys.argv[2:])
    base = {u["id"]: u for u in units if not u["variant"]}
    var = {(u["id"], u["variant"]): u for u in units if u["variant"]}
    spk = {s: u["sex"] for s, u in base.items()}
    nsex = {x: sum(1 for v in spk.values() if v == x) for x in ("F", "M")}
    print(
        f"units {len(units)}; speakers {len(base)} (F {nsex['F']}, M {nsex['M']}); copies {len(var)}"
    )
    for m in S.LIM:
        print(
            f"  saved take B shown by the app ({m}): {sum(1 for u in base.values() if S.ref(u, m) is not None)}"
        )
    d = sorted(u["stream_b"]["dur_s"] for u in base.values())
    if d:
        print(
            f"  B stream s: median {st.median(d):.0f}, min {d[0]:.0f}; envs "
            + json.dumps(
                {
                    e: sum(
                        1
                        for u in base.values()
                        if (u.get("noise") or {}).get("env") == e
                    )
                    for e in sorted(
                        {(u.get("noise") or {}).get("env") for u in base.values()}
                        - {None}
                    )
                }
            )
        )
        vc = [
            u["noise"]["von_clean"]
            for u in base.values()
            if u.get("noise") and u["noise"].get("von_clean") is not None
        ]
        if vc:
            print(
                f"  voice over noise of the clean stream (app check): median {st.median(vc):.1f} dB"
            )
    res = {}
    for meas in S.LIM:
        L = S.LIM[meas]
        print(f"\n## {meas}: clean (criteria 1-9; band {L['band']} dB)")
        print(
            "cand n cover bias biasF biasM r_ws LoA repSD slope f0x0.7 f0x1.4 p95ms latency | pass ; relative band | pass"
        )
        for c in [c for c in S.CANDS if S.measure_of(c) == meas]:
            for w in S.WINDOWS:
                m = S.metrics(spk, base, var, c, w, K[(c, w)], cost)
                res[(c, w)] = m
                v, vr = S.verdict(m, c), S.verdict_rel(m, c)
                tag = " PRIMARY" if PRIMARY[meas] == (c, w) else ""
                print(
                    f"{c}@{w:g}{tag} {m['n_speakers']} {S.fmt(m, 'coverage', '{:.2f}')} {S.fmt(m, 'bias')} {S.fmt(m, 'bias_F')} "
                    f"{S.fmt(m, 'bias_M')} {S.fmt(m, 'r_within_sex', '{:.2f}')} [{S.fmt(m, 'loa_lo')},{S.fmt(m, 'loa_hi')}] "
                    f"{S.fmt(m, 'repeat_sd_median', '{:.2f}')} {S.fmt(m, 'slope', '{:.2f}')} {S.fmt(m, 'f0x0.70_minus_saved')} "
                    f"{S.fmt(m, 'f0x1.40_minus_saved')} {S.fmt(m, 'cost_p95_ms', '{:.1f}')} {S.fmt(m, 'latency_ms', '{:.0f}')} | "
                    + (
                        "ALL"
                        if all(v.values())
                        else "fail "
                        + ",".join(k.split()[0] for k, x in v.items() if not x)
                    ) + f" ; rel {S.fmt(m, 'rel_band', '{:.2f}')} | "
                    + (
                        "ALL"
                        if all(vr.values())
                        else "fail "
                        + ",".join(k.split()[0] for k, x in vr.items() if not x)
                    )
                )
                rows = m.get("_rows")
                if PRIMARY[meas] == (c, w) and rows and len(rows) >= 6:
                    lo, hi = S.boot_ci(rows, lambda r: st.fmean(x[3] - x[2] for x in r))
                    print(
                        f"   bias 95% CI [{lo:+.2f}, {hi:+.2f}]; SD of mean live minus take A {S.fmt(m, 'vs_take_a_sd', '{:.2f}')}; "
                        f"n repeat {m.get('n_repeat')}; slope pairs {m['n_slope']} [live~design {S.fmt(m, 'slope_live_vs_design', '{:.2f}')}, "
                        f"saved~design {S.fmt(m, 'slope_saved_vs_design', '{:.2f}')}]; F0 n {m['n_f0x0.70']}/{m['n_f0x1.40']}; "
                        f"saved B not shown {m['n_ref_missing']}"
                    )
        print(
            f"\n## {meas}: noise (N1 |bias| <= {L['band'] / 2}, N2 LoA within ±{L['band']}, N3 coverage >= {COVER})"
        )
        print(
            "cand snr n cover bias LoA shift(noisy-clean live) voiceOverNoise(median,p10) | pass ; bias per environment (n, dB)"
        )
        for c in [c for c in NOISE_CANDS if S.measure_of(c) == meas]:
            for w in S.WINDOWS:
                for snr in SNRS:
                    n = noise_metrics(spk, base, c, w, snr)
                    res[(c, w, snr)] = n
                    v = noise_verdict(n, c)
                    tag = " PRIMARY" if PRIMARY[meas] == (c, w) else ""
                    print(
                        f"{c}@{w:g}{tag} {snr:g}dB {n['n']} {S.fmt(n, 'coverage', '{:.2f}')} {S.fmt(n, 'bias')} "
                        f"[{S.fmt(n, 'loa_lo')},{S.fmt(n, 'loa_hi')}] {S.fmt(n, 'shift')} ({S.fmt(n, 'von_median', '{:.1f}')},"
                        f"{S.fmt(n, 'von_p10', '{:.1f}')}) | "
                        + (
                            "ALL"
                            if all(v.values())
                            else "fail "
                            + ",".join(k.split()[0] for k, x in v.items() if not x)
                        ) + " ; "
                        + " ".join(
                            f"{e} {ne} {b:+.2f}" for e, (ne, b) in n["env_bias"].items()
                        )
                    )
                a, ae = alone(spk, base, c, w)
                print(
                    f"   noise alone ({c}@{w:g}): updates with a reading {a:.3f}; "
                    + " ".join(f"{e} {x:.3f}" for e, x in ae.items())
                )
    print("\nDecision (primaries):")
    for meas, (c, w) in PRIMARY.items():
        clean_ok = all(S.verdict(res[(c, w)], c).values())
        passes = {snr: all(noise_verdict(res[(c, w, snr)], c).values()) for snr in SNRS}
        print(
            f"  {meas} {c}@{w:g}: clean 1-9 {'pass' if clean_ok else 'FAIL'}; noise "
            + ", ".join(
                f"{snr:g} dB {'pass' if p else 'fail'}" for snr, p in passes.items()
            )
        )
        if clean_ok and passes[SHIP_SNR] and passes[30.0]:
            low = 15.0 if passes[15.0] else 20.0
            t = math.ceil(res[(c, w, low)]["von_median"])
            print(
                f"    SHIP LIVE ON THE CHECK-IN SCALE; 'Too noisy' below {t} dB voice over noise (median at {low:g} dB added noise)"
            )
        elif clean_ok:
            print(
                "    NOT SHIPPED ON THE CHECK-IN SCALE (fails at 20 dB added noise)"
                + (
                    "; passes at 30 dB: a quiet-room-only display is an owner decision"
                    if passes[30.0]
                    else ""
                )
            )
        elif all(S.verdict_rel(res[(c, w)], c).values()):
            print(
                "    SHOW AS CHANGE FROM THE START ONLY (clean fails 1-9, relative option passes)"
            )
        else:
            print("    DON'T SHOW LIVE")


if __name__ == "__main__":
    main()
