"""Score the live weight and breathiness speech-gate study (docs/research/prereg-live-vq-gate.md). Standard library only.
   python3 -I bench/livevq/gate_score.py explore COST.json livevq_gate_*.jsonl.gz ...          (picks the gate; may be rerun)
   python3 -I bench/livevq/gate_score.py confirm:G10 COST.json livevq_gate_*.jsonl.gz ...      (the registered decision; scored once;
       G10 is the gate chosen on explore, given as the workflow input `gate`; confirm data never choose a gate)
Criteria 1-8 as bench/livevq/score.py on the clean stream with the first study's calibration constants (bench/livevq/phone_score.py K,
a gated candidate takes its base candidate's constant); criterion 9 carried over from COST.json (a gated candidate takes its base
candidate's cost). Noise N1-N3 as the phone check, N3 coverage bound COVER_GATED for gated candidates. Noise alone: share of the
updates with a reading, per environment (every speaker has every environment) and pooled. Prints pooled figures only."""

import json, math, os, statistics as st, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score as S  # noqa: E402
import phone_score as PS  # noqa: E402

GATES = [
    "G6",
    "G10",
    "G10L",
    "G15",
]  # crates/dsp/src/livevq.rs GATES, lightest margin first
BASES = ["W1f", "B1h"]
WINDOWS = [3.0, 6.0]
PRIMARY = {
    "weight": [("W1f", 6.0)],
    "breath": [("B1h", 3.0), ("B1h", 6.0)],
}  # with the chosen gate; breathiness: shortest passing
SNRS = [30.0, 20.0, 15.0]
COVER_GATED = 0.80
ALONE_ALL, ALONE_WORST = 0.05, 0.10  # registered bounds (confirm)
PICK_ALL, PICK_WORST = 0.03, 0.07  # stricter bounds for the gate choice on explore


def base_of(c):
    return c.split(".")[0]


def k_of(c, w):
    return PS.K[(base_of(c), w)]


def alone(units, cand, w):
    """(pooled share of updates with a reading, {env: share})."""
    k = S.key(w)
    env = {}
    for u in units:
        for a in (u.get("noise") or {}).get("alone_all", []):
            r = PS.run_in(a["runs"], cand)
            if r is None:
                continue
            e = env.setdefault(a["env"], [0, 0])
            e[0] += len(r["value"][k])
            e[1] += sum(v is not None for v in r["value"][k])
    rate = lambda t: t[1] / t[0] if t[0] else float("nan")
    tot = [sum(t[0] for t in env.values()), sum(t[1] for t in env.values())]
    return rate(tot), {e: rate(t) for e, t in sorted(env.items())}


def noise(spk, base, cand, w, snr):
    """phone_score.noise_metrics with this study's calibration constant."""
    saved = PS.K.get((cand, w))
    PS.K[(cand, w)] = k_of(cand, w)
    try:
        return PS.noise_metrics(spk, base, cand, w, snr)
    finally:
        if saved is None:
            del PS.K[(cand, w)]


def noise_ok(n, cand):
    v = PS.noise_verdict(n, cand)
    if "." in cand:
        v["N3 coverage"] = S.ok(n.get("coverage"), lambda x: x >= COVER_GATED)
    return v


def tag(v):
    return (
        "ALL"
        if all(v.values())
        else "fail " + ",".join(k.split()[0] for k, x in v.items() if not x)
    )


def evaluate(units, cost):
    base = {u["id"]: u for u in units if not u["variant"]}
    var = {(u["id"], u["variant"]): u for u in units if u["variant"]}
    spk = {s: u["sex"] for s, u in base.items()}
    if cost:
        cost = json.loads(json.dumps(cost))
        for b in BASES:
            for g in GATES:
                if b in cost.get("candidates", {}):
                    cost["candidates"][f"{b}.{g}"] = cost["candidates"][b]
    res = {}
    for b in BASES:
        for c in [b] + [f"{b}.{g}" for g in GATES]:
            for w in WINDOWS:
                m = S.metrics(spk, base, var, c, w, k_of(c, w), cost)
                res[(c, w, "clean")] = (m, S.verdict(m, c))
                for snr in SNRS:
                    n = noise(spk, base, c, w, snr)
                    res[(c, w, snr)] = (n, noise_ok(n, c))
                a, ae = alone(base.values(), c, w)
                worst = max(ae.values()) if ae else float("nan")
                res[(c, w, "alone")] = (
                    {"all": a, "env": ae, "worst": worst},
                    {"A1 all": a <= ALONE_ALL, "A2 worst env": worst <= ALONE_WORST},
                )
    return spk, base, var, res


def show(spk, base, var, res):
    ns = {x: sum(1 for v in spk.values() if v == x) for x in ("F", "M")}
    print(f"speakers {len(base)} (F {ns['F']}, M {ns['M']}); copy units {len(var)}")
    for m in S.LIM:
        print(
            f"  saved take B shown by the app ({m}): {sum(1 for u in base.values() if S.ref(u, m) is not None)}"
        )
    d = sorted(u["stream_b"]["dur_s"] for u in base.values())
    if d:
        print(f"  B stream s: median {st.median(d):.0f}, min {d[0]:.0f}")
    envs = {}
    for u in base.values():
        e = (u.get("noise") or {}).get("env")
        envs[e] = envs.get(e, 0) + 1
    print(
        "  noise environment of the noisy streams: "
        + json.dumps(dict(sorted((k or "-", v) for k, v in envs.items())))
    )
    for b in BASES:
        meas = S.measure_of(b)
        print(f"\n## {b} ({meas}, band {S.LIM[meas]['band']} dB)")
        print(
            "cand@w | clean: n cover bias sexF-M r LoA repSD slope f0x0.7 f0x1.4 p95 lat | pass"
        )
        print("       | snr: n cover bias LoA shift von(med,p10) | pass")
        print("       | noise alone: pooled, worst env, per env | pass")
        for c in [b] + [f"{b}.{g}" for g in GATES]:
            for w in WINDOWS:
                m, v = res[(c, w, "clean")]
                sx = m.get("bias_F", float("nan")) - m.get("bias_M", float("nan"))
                print(
                    f"{c}@{w:g} | clean: {m['n_speakers']} {S.fmt(m, 'coverage', '{:.2f}')} {S.fmt(m, 'bias')} {sx:+.2f} "
                    f"{S.fmt(m, 'r_within_sex', '{:.2f}')} [{S.fmt(m, 'loa_lo')},{S.fmt(m, 'loa_hi')}] {S.fmt(m, 'repeat_sd_median', '{:.2f}')} "
                    f"{S.fmt(m, 'slope', '{:.2f}')} {S.fmt(m, 'f0x0.70_minus_saved')} {S.fmt(m, 'f0x1.40_minus_saved')} "
                    f"{S.fmt(m, 'cost_p95_ms', '{:.1f}')} {S.fmt(m, 'latency_ms', '{:.0f}')} | {tag(v)}"
                )
                for snr in SNRS:
                    n, nv = res[(c, w, snr)]
                    print(
                        f"   | {snr:g} dB: {n['n']} {S.fmt(n, 'coverage', '{:.2f}')} {S.fmt(n, 'bias')} [{S.fmt(n, 'loa_lo')},{S.fmt(n, 'loa_hi')}] "
                        f"{S.fmt(n, 'shift')} ({S.fmt(n, 'von_median', '{:.1f}')},{S.fmt(n, 'von_p10', '{:.1f}')}) | {tag(nv)} ; "
                        + " ".join(
                            f"{e} {ne} {bb:+.2f}"
                            for e, (ne, bb) in n["env_bias"].items()
                        )
                    )
                a, av = res[(c, w, "alone")]
                print(
                    f"   | noise alone: {a['all']:.3f}, worst {a['worst']:.3f}; "
                    + " ".join(f"{e} {x:.3f}" for e, x in a["env"].items())
                    + f" | {tag(av)}"
                )


def choose(res):
    """The registered gate choice on explore: among gates whose noise-alone share is at most PICK_ALL pooled and PICK_WORST in the
    worst environment for every primary (W1f 6 s, B1h 3 s, B1h 6 s), the one with the highest mean N3 coverage at 15 dB over the
    primaries; if none qualifies, the one with the lowest worst-environment share (max over the primaries)."""
    prim = [p for ps in PRIMARY.values() for p in ps]
    rows = []
    for g in GATES:
        al = [res[(f"{b}.{g}", w, "alone")][0] for b, w in prim]
        ok = all(a["all"] <= PICK_ALL and a["worst"] <= PICK_WORST for a in al)
        cov = st.fmean(res[(f"{b}.{g}", w, 15.0)][0]["coverage"] for b, w in prim)
        worst = max(a["worst"] for a in al)
        rows.append((g, ok, cov, worst))
        print(
            f"  {g}: noise alone within the choice bounds {ok}; worst env {worst:.3f}; mean N3 coverage at 15 dB {cov:.3f}"
        )
    ok = [r for r in rows if r[1]]
    g = max(ok, key=lambda r: r[2])[0] if ok else min(rows, key=lambda r: r[3])[0]
    print(
        f"CHOSEN GATE: {g}"
        + (
            ""
            if ok
            else " (none met the choice bounds: lowest worst-environment share)"
        )
    )
    return g


def parse_mode(mode):
    """-> ("explore", None) or ("confirm", gate). Confirm needs the gate chosen on explore (`confirm:G15`); it never picks one."""
    if mode == "explore":
        return "explore", None
    kind, _, g = mode.partition(":")
    if kind == "confirm" and g in GATES:
        return "confirm", g
    raise SystemExit(
        f"refused: mode {mode!r}; use explore, or confirm:<gate> with the gate chosen on explore, one of {', '.join(GATES)}"
    )


def passes(res, c, w):
    """(clean 1-9, {snr: N1-N3}, noise alone A1-A2)."""
    return (
        all(res[(c, w, "clean")][1].values()),
        {snr: all(res[(c, w, snr)][1].values()) for snr in SNRS},
        all(res[(c, w, "alone")][1].values()),
    )


def decide(res, g):
    print(f"\nDecision (registered rule, gate {g}):")
    for meas, prim in PRIMARY.items():
        shipped = None
        for b, w in prim:
            c = f"{b}.{g}"
            clean, nz, al = passes(res, c, w)
            print(
                f"  {meas} {c}@{w:g}: clean 1-9 {'pass' if clean else 'FAIL'}; noise "
                + ", ".join(
                    f"{snr:g} dB {'pass' if p else 'fail'}" for snr, p in nz.items()
                )
                + f"; noise alone {'pass' if al else 'FAIL'}"
            )
            if shipped is None and clean and al and nz[30.0] and nz[20.0]:
                low = 15.0 if nz[15.0] else 20.0
                t = math.ceil(res[(c, w, low)][0]["von_median"])
                shipped = (c, w, t, low)
        if shipped:
            c, w, t, low = shipped
            print(
                f"    SHIP {c} {w:g} s ON THE CHECK-IN SCALE; 'Too noisy' below {t} dB voice over noise (median at {low:g} dB added noise)"
            )
        else:
            quiet = [
                (b, w)
                for b, w in prim
                if (lambda p: p[0] and p[2] and p[1][30.0])(passes(res, f"{b}.{g}", w))
            ]
            print(
                "    NOT SHIPPED ON THE CHECK-IN SCALE"
                + (
                    f"; {quiet[0][0]}.{g} {quiet[0][1]:g} s passes in quiet (30 dB): a quiet-room-only display is an owner decision"
                    if quiet
                    else ""
                )
            )


def main():
    mode, cost_p = sys.argv[1], sys.argv[2]
    kind, gate = parse_mode(mode)
    cost = None if cost_p == "-" else json.load(open(cost_p))
    spk, base, var, res = evaluate(S.load(sys.argv[3:]), cost)
    print(f"mode {mode}")
    show(spk, base, var, res)
    if kind == "explore":
        print("\nGate choice rule (explore only decides it):")
        decide(res, choose(res))
        print("(explore: the decision above is a preview, not the result)")
    else:
        decide(res, gate)


if __name__ == "__main__":
    main()
