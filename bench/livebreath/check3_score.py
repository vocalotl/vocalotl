"""Score docs/research/prereg-live-breath-noise-real.md. Standard library only.
   python3 -I bench/livebreath/check3_score.py explore|confirm:RULE FILE.jsonl.gz ...
Input: `vocalotl-livevq --breath-check3` lines, one per speaker. Prints pooled figures only.
Item 2, "Too noisy" (each rule R of RULES against V60, the app's rule until now):
  F1 scale (30, 20, 15 dB): median over speakers of R's median figure minus median over speakers of check_audio of the whole stream,
     within TOL_SCALE_DB.
  F2 agreement (clean, 30, 20, 15): mean over speakers of the share of R's figures (updates with a value) on the side of 28 dB that
     check_audio of the whole stream is on; at least V60's minus F2_MARGIN.
  F3 coverage (clean, 30, 20, 15): mean over speakers of the share of updates with a value that have a figure of R; at least V60's
     minus F3_MARGIN.
  F4 speed (room change, speakers whose stream reads at least 28 dB with the lower noise and under 28 dB with the higher one): median
     over them of the seconds to the first figure under 28 dB after the noise rises (none in the 30 s: 30) and of the seconds to the
     first figure at or over 28 dB after it falls (none to the end: the time left), each at most MAX_SPEED_S.
  Explore picks, among the rules R3, R4, R6 that pass F1-F4, the highest mean F2 over the four conditions; within 0.5 point of it, the
  fastest median set time; then the longest window. None passing: no pick (the app keeps V60).
Item 3, the app's path against the study (the equivalence check's rule): E1 per condition, the mean over speakers of the speaker's mean
  paired difference, within TOL_MEAN_DB; E2 (30, 20, 15) V60's median voice over noise minus check_audio's (medians over speakers),
  within TOL_VON_DB."""

import gzip, json, math, statistics as st, sys

CONDS = ["clean", "30", "20", "15"]
NOISY = ["30", "20", "15"]
RULES = ["V60", "R3", "R4", "R6"]
WINDOW = {"R3": 3, "R4": 4, "R6": 6}
TOO_NOISY_DB = 28.0
TOL_SCALE_DB = 0.5
F2_MARGIN = 0.02
F3_MARGIN = 0.05
MAX_SPEED_S = 5.0
SWITCH = (40.0, 70.0)
TOL_MEAN_DB = 0.05
TOL_VON_DB = 0.5


def load(paths):
    out = []
    for p in paths:
        op = gzip.open if p.endswith(".gz") else open
        with op(p, "rt", encoding="utf-8") as f:
            out += [json.loads(l) for l in f if l.strip()]
    return out


def fin(v):
    return v is not None and math.isfinite(v)


def rule_of(cond, r):
    return next(x for x in cond["rules"] if x["rule"] == r)


def mean(v):
    return st.mean(v) if v else None


def median(v):
    return st.median(v) if v else None


def item2(units, r):
    """Figures of rule r: {cond: {...}}, {"switch": {...}}."""
    out = {}
    for c in CONDS:
        rows = [u["conds"][c] for u in units if c in u.get("conds", {})]
        agree, cover, show, flips, figs = [], [], [], 0, 0
        meds, vs = [], []
        for row in rows:
            x = rule_of(row, r)
            if x["n_val"] > 0:
                cover.append(x["n_fig"] / x["n_val"])
                show.append(x["n_show"] / x["n_val"])
            if x["n_fig"] > 0 and fin(row.get("von_study")):
                agree.append(x["n_agree"] / x["n_fig"])
            flips += x["n_flip"]
            figs += x["n_fig"]
            if fin(x.get("med")):
                meds.append(x["med"])
            if fin(row.get("von_study")):
                vs.append(row["von_study"])
        f1 = median(meds) - median(vs) if meds and vs else None
        out[c] = {
            "speakers": len(rows),
            "f1": f1,
            "f2": mean(agree),
            "f3": mean(cover),
            "shown": mean(show),
            "flips_per_min": flips / (figs * 0.2 / 60) if figs else None,
        }
    sets, clears, before_noisy = [], [], 0
    elig = [u["switch"] for u in units if fin(u["switch"].get("von_lo")) and fin(u["switch"].get("von_hi"))
            and u["switch"]["von_lo"] >= TOO_NOISY_DB and u["switch"]["von_hi"] < TOO_NOISY_DB]
    for w in elig:
        x = rule_of(w, r)
        sets.append(x["set_s"] if fin(x.get("set_s")) else SWITCH[1] - SWITCH[0])
        clears.append(x["clear_s"] if fin(x.get("clear_s")) else w["dur_s"] - SWITCH[1])
        before_noisy += x.get("before") is True
    out["switch"] = {
        "speakers": len(elig),
        "of": len(units),
        "set": median(sets),
        "clear": median(clears),
        "set_censored": sum(1 for w in elig if not fin(rule_of(w, r).get("set_s"))),
        "clear_censored": sum(1 for w in elig if not fin(rule_of(w, r).get("clear_s"))),
        "before_noisy": before_noisy,
    }
    return out


def passes(fig, base):
    """(pass, failed criteria) of a rule's figures against V60's."""
    bad = []
    for c in NOISY:
        if fig[c]["f1"] is None or abs(fig[c]["f1"]) > TOL_SCALE_DB:
            bad.append(f"F1 {c}")
    for c in CONDS:
        if fig[c]["f2"] is None or base[c]["f2"] is None or fig[c]["f2"] < base[c]["f2"] - F2_MARGIN:
            bad.append(f"F2 {c}")
        if fig[c]["f3"] is None or base[c]["f3"] is None or fig[c]["f3"] < base[c]["f3"] - F3_MARGIN:
            bad.append(f"F3 {c}")
    sw = fig["switch"]
    if sw["set"] is None or sw["set"] > MAX_SPEED_S:
        bad.append("F4 set")
    if sw["clear"] is None or sw["clear"] > MAX_SPEED_S:
        bad.append("F4 clear")
    return not bad, bad


def choose(figs):
    """The explore pick: a rule name or None."""
    ok = [r for r in WINDOW if passes(figs[r], figs["V60"])[0]]
    if not ok:
        return None
    f2 = {r: st.mean(figs[r][c]["f2"] for c in CONDS) for r in ok}
    best = max(f2.values())
    near = [r for r in ok if f2[r] >= best - 0.005]
    return min(near, key=lambda r: (figs[r]["switch"]["set"], -WINDOW[r]))


def item3(units):
    out = {}
    for c in CONDS:
        rows = [u["conds"][c] for u in units if c in u.get("conds", {})]
        per = [r["sum_d"] / r["n_both"] for r in rows if r["n_both"] > 0]
        nb = sum(r["n_both"] for r in rows)
        one = sum(r["n_app_only"] + r["n_study_only"] for r in rows)
        va = [r["von_app"] for r in rows if fin(r.get("von_app"))]
        vs = [r["von_study"] for r in rows if fin(r.get("von_study"))]
        nv, nvnv = sum(r["n_von"] for r in rows), sum(r["n_value_no_von"] for r in rows)
        out[c] = {
            "speakers_read": len(per),
            "e1": mean(per),
            "range": (min(per), max(per)) if per else None,
            "pooled_abs": sum(r["sum_ad"] for r in rows) / nb if nb else None,
            "both": nb,
            "one_only": one / (nb + one) if nb + one else None,
            "von_app": median(va),
            "von_study": median(vs),
            "e2": median(va) - median(vs) if va and vs else None,
            "value_no_von": nvnv / (nv + nvnv) if nv + nvnv else None,
        }
    return out


def item3_pass(f):
    bad = [f"E1 {c}" for c in CONDS if f[c]["e1"] is None or abs(f[c]["e1"]) > TOL_MEAN_DB]
    bad += [f"E2 {c}" for c in NOISY if f[c]["e2"] is None or abs(f[c]["e2"]) > TOL_VON_DB]
    return not bad, bad


def fmt(v, d=3, sign=True):
    if v is None:
        return "n/a"
    return f"{v:+.{d}f}" if sign else f"{v:.{d}f}"


def pct(v):
    return "n/a" if v is None else f"{100 * v:.1f} %"


def parse_mode(m):
    if m == "explore":
        return "explore", None
    if m.startswith("confirm:") and m.split(":", 1)[1] in WINDOW:
        return "confirm", m.split(":", 1)[1]
    if m == "confirm:none":
        return "confirm", None
    raise SystemExit(f"mode must be explore, confirm:none or confirm:<{'|'.join(WINDOW)}>: {m}")


def main(argv):
    split, frozen = parse_mode(argv[0])
    units = load(argv[1:])
    print(f"split: {split}; speakers: {len(units)}")
    figs = {r: item2(units, r) for r in RULES}
    print("\n## Item 2: Too noisy\n")
    print("| rule | condition | F1 scale (dB) | F2 agreement | F3 coverage | reading shown | flips a minute |")
    print("|---|---|---|---|---|---|---|")
    for r in RULES:
        for c in CONDS:
            f = figs[r][c]
            print(f"| {r} | {c} | {fmt(f['f1'], 2) if c in NOISY else '-'} | {pct(f['f2'])} | {pct(f['f3'])} | {pct(f['shown'])} | {fmt(f['flips_per_min'], 2, False)} |")
    print("\n| rule | room change: speakers | median set (s) | not set in 30 s | median clear (s) | not cleared | noisy before the change |")
    print("|---|---|---|---|---|---|---|")
    for r in RULES:
        s = figs[r]["switch"]
        print(f"| {r} | {s['speakers']} of {s['of']} | {fmt(s['set'], 1, False)} | {s['set_censored']} | {fmt(s['clear'], 1, False)} | {s['clear_censored']} | {s['before_noisy']} |")
    print()
    for r in WINDOW:
        ok, bad = passes(figs[r], figs["V60"])
        print(f"{r}: {'pass' if ok else 'fail (' + ', '.join(bad) + ')'}")
    if split == "explore":
        print(f"pick: {choose(figs) or 'none (the app keeps V60)'}")
    elif frozen:
        ok, bad = passes(figs[frozen], figs["V60"])
        print(f"confirm, frozen rule {frozen}: {'PASS' if ok else 'FAIL (' + ', '.join(bad) + ')'}")
    else:
        print("confirm: no rule was picked on explore (item 2 not confirmed)")
    f3 = item3(units)
    print("\n## Item 3: the app's path against the study\n")
    print("| condition | speakers read | E1 mean of speaker means (dB) | speaker means, range | pooled mean abs | updates read by both | read by one only | voice over noise app / study, median | E2 | value without voice over noise |")
    print("|---|---|---|---|---|---|---|---|---|---|")
    for c in CONDS:
        f = f3[c]
        rng = f["range"]
        print(f"| {c} | {f['speakers_read']} of {len(units)} | {fmt(f['e1'])} | {'n/a' if rng is None else fmt(rng[0]) + ' to ' + fmt(rng[1])} | {fmt(f['pooled_abs'], 3, False)} | {f['both']} | {pct(f['one_only'])} | {fmt(f['von_app'], 2, False)} / {fmt(f['von_study'], 2, False)} | {fmt(f['e2'], 2) if c in NOISY else '-'} | {pct(f['value_no_von'])} |")
    ok, bad = item3_pass(f3)
    print(f"\nitem 3: {'PASS' if ok else 'FAIL (' + ', '.join(bad) + ')'}")


if __name__ == "__main__":
    main(sys.argv[1:])
