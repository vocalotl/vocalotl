"""Score the live resonance phone and free-speech check (docs/research/prereg-live-vowels-phone-free.md). Standard library only.
   python3 -I bench/livevowel/pf_score.py ARM SPLIT bench/livevowel/frozen.json live-*.jsonl[.gz] ...
ARM = phone (Common Voice) or free (EdAcc); SPLIT = explore or confirm. Speakers and their sex come from the units themselves (the Common
Voice list is private). Rows, all at a 10 s window, with the per-speaker quantities of bench/live/score.py (`metrics`) unchanged and
criterion 9 as in bench/livevowel/score.py (labeller p95 from frozen.json):
- APP (decisional): the app's own path (PitchStream F0, labels at theta 0.5, LiveReso with its built-in calibration): constant 0.
- LV_0.5 (secondary): the research path of stage B (F0 tracked over the whole stream), frozen stage-B constant subtracted.
- OR (secondary): oracle labels from forced alignment, constant 0 (its stage-B constant was not frozen).
Nothing is fitted. Prints pooled figures only."""

import importlib.util, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


# bench/livevowel/score.py imports bench/live/score.py as `score` (sets its look-ahead to 92.5 ms); load both by path, not by name
S = sys.modules["score"] = _load("score", os.path.join(HERE, "../live/score.py"))
V = _load("livevowel_score", os.path.join(HERE, "score.py"))
W = 10.0


def rows_for(arm, frozen):
    return [("APP", 0.0, True), ("LV_0.5", frozen["calibration_ln"]["LV_0.5@10"], False), ("OR", 0.0, False)]


def run(arm, split, frozen, paths, out=print):
    assert arm in ("phone", "free") and split in ("explore", "confirm")
    units = S.load(paths)
    base, var = V.split(units)
    spk = {s: u["sex"] for s, u in base.items() if u.get("sex") in ("F", "M")}
    lab = float(frozen["labeller_wasm_p95_ms"])
    out(f"{arm} {split}: {len(spk)} speakers (F {sum(1 for v in spk.values() if v == 'F')}, M {sum(1 for v in spk.values() if v == 'M')}); "
        f"saved-take fuse on B: {sum(1 for s in spk if base[s].get('crit_b') == 'fuse')}; copy units {len(var)}; labeller wasm p95 {lab:.2f} ms")
    out("row n cover bias biasF biasM r_ws LoA repSD warp(fuse) f0x0.7 f0x1.4 p95ms latency | pass")
    res = {}
    for kind, K, dec in rows_for(arm, frozen):
        m = S.metrics(spk, base, var, kind, W, K)
        c = V.verdict(m, lab)
        res[kind] = (m, c)
        g = lambda k, f="{:+.3f}": f.format(m[k]) if k in m and m[k] == m[k] else "-"
        out(f"{kind}@10{' (decisional)' if dec else ''} {m['n_speakers']} {m['coverage']:.2f} {g('bias')} {g('bias_F')} {g('bias_M')} "
            f"{g('r_within_sex', '{:.2f}')} [{g('loa_lo')},{g('loa_hi')}] {g('repeat_sd_median', '{:.3f}')} "
            f"{g('warp_slope', '{:.2f}')}({g('warp_slope_fuse', '{:.2f}')}) {g('f0x0.70_minus_fuse')} {g('f0x1.40_minus_fuse')} "
            f"{g('cost_p95_ms', '{:.1f}')} {m.get('latency_ms', float('nan')) + lab:.0f} | "
            + ("ALL" if all(c.values()) else "fail: " + ",".join(k for k, v in c.items() if not v)))
        rows = m.get("_rows")
        if rows and len(rows) >= 6:
            lo, hi = S.boot_ci(rows, lambda r: sum(x[3] - x[2] for x in r) / len(r))
            out(f"   bias 95% CI [{lo:+.3f}, {hi:+.3f}]; mean vs take A sd {m['vs_take_a_sd']:.3f}; n repeat {m['n_repeat']}")
    ok = all(res["APP"][1].values())
    out(f"\n{arm} arm ({split}): {'PASS' if ok else 'FAIL'} (APP at 10 s, all nine criteria)")
    return ok, res


def main():
    arm, split, fz = sys.argv[1:4]
    run(arm, split, json.load(open(fz)), sys.argv[4:])


if __name__ == "__main__":
    main()
