"""Score the live breathiness implementation-equivalence check (docs/research/prereg-live-breath-equivalence.md). Standard library only.
   python3 -I bench/livevq/equiv_score.py live_breath_equiv_*.jsonl.gz ...
Input: `vocalotl-livevq --breath-equiv` lines (one per speaker; per condition the paired summary of the study's B1h 6 s + G15 and the
app's path). Per condition: E1, the mean over speakers of each speaker's mean paired difference (app minus study, dB), must be within
TOL_MEAN_DB; E2 (added-noise conditions), the median over speakers of the app's voice over noise (each speaker's median over its
updates) minus the median over speakers of the study's (`checks::check_audio` of the whole stream), within TOL_VON_DB. Prints pooled
figures only."""

import gzip, json, statistics as st, sys

CONDS = ["clean", "30", "20", "15"]
NOISY = ["30", "20", "15"]
TOL_MEAN_DB = 0.05
TOL_VON_DB = 0.5


def load(paths):
    out = []
    for p in paths:
        op = gzip.open if p.endswith(".gz") else open
        with op(p, "rt", encoding="utf-8") as f:
            out += [json.loads(l) for l in f if l.strip()]
    return out


def cond_figures(units, c):
    rows = [u["conds"][c] for u in units if c in u.get("conds", {})]
    per = [r["sum_d"] / r["n_both"] for r in rows if r["n_both"] > 0]
    nb = sum(r["n_both"] for r in rows)
    one = sum(r["n_app_only"] + r["n_study_only"] for r in rows)
    va = [r["von_app"] for r in rows if r.get("von_app") is not None]
    vs = [r["von_study"] for r in rows if r.get("von_study") is not None]
    nv = sum(r["n_von"] for r in rows)
    nvnv = sum(r["n_value_no_von"] for r in rows)
    return {
        "speakers": len(rows),
        "speakers_read": len(per),
        "e1": st.mean(per) if per else None,
        "per_speaker_range": (min(per), max(per)) if per else None,
        "pooled_mean": sum(r["sum_d"] for r in rows) / nb if nb else None,
        "pooled_abs": sum(r["sum_ad"] for r in rows) / nb if nb else None,
        "updates_both": nb,
        "one_only_share": one / (nb + one) if nb + one else None,
        "app_only": sum(r["n_app_only"] for r in rows),
        "study_only": sum(r["n_study_only"] for r in rows),
        "von_app_median": st.median(va) if va else None,
        "von_study_median": st.median(vs) if vs else None,
        "e2": st.median(va) - st.median(vs) if va and vs else None,
        "value_no_von_share": nvnv / (nvnv + nv) if nvnv + nv else None,
    }


def verdict(figs):
    """(pass, reasons) by the registered rule."""
    bad = []
    for c in CONDS:
        f = figs[c]
        if f["e1"] is None or abs(f["e1"]) > TOL_MEAN_DB:
            bad.append(f"E1 {c}: {f['e1']}")
        if c in NOISY and (f["e2"] is None or abs(f["e2"]) > TOL_VON_DB):
            bad.append(f"E2 {c}: {f['e2']}")
    return not bad, bad


def fmt(v, d=3, sign=True):
    if v is None:
        return "n/a"
    return f"{v:+.{d}f}" if sign else f"{v:.{d}f}"


def main(paths):
    units = load(paths)
    figs = {c: cond_figures(units, c) for c in CONDS}
    print(f"speakers: {len(units)}")
    print(
        "| condition | speakers read | E1 mean of speaker means (dB) | speaker means, range | pooled mean | pooled mean abs | updates read by both | read by one only (app / study) | voice over noise app / study, median | E2 | reading without voice over noise |"
    )
    print("|---|---|---|---|---|---|---|---|---|---|---|")
    for c in CONDS:
        f = figs[c]
        rng = f["per_speaker_range"]
        print(
            f"| {c} | {f['speakers_read']} of {f['speakers']} | {fmt(f['e1'])} | {fmt(rng[0]) if rng else 'n/a'} to {fmt(rng[1]) if rng else 'n/a'} | "
            f"{fmt(f['pooled_mean'])} | {fmt(f['pooled_abs'], sign=False)} | {f['updates_both']} | {fmt(f['one_only_share'], 4, False)} ({f['app_only']} / {f['study_only']}) | "
            f"{fmt(f['von_app_median'], 2, False)} / {fmt(f['von_study_median'], 2, False)} | {fmt(f['e2'], 2)} | {fmt(f['value_no_von_share'], 4, False)} |"
        )
    ok, bad = verdict(figs)
    print(
        "decision: "
        + (
            "PASS (E1 within %.2f dB in every condition, E2 within %.1f dB at 30, 20 and 15 dB)"
            % (TOL_MEAN_DB, TOL_VON_DB)
            if ok
            else "FAIL: " + "; ".join(bad)
        )
    )
    return figs


if __name__ == "__main__":
    main(sys.argv[1:])
