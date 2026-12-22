"""Scoring of the recording-problems study (docs/research/prereg-recording-problems.md).

    python3 -I score.py CONDITIONS.json TAKES.json OUT.md CUES.jsonl [CUES.jsonl ...]

For every take, condition and measure: shift s = value(condition) - value(reference take) (the reference is `clean`, or
`base30` for the problems that act on a noise floor), only when both are usable by the app's rules. Per condition and
measure: n, lost (reference usable, condition not), median s, P95 = 95th percentile of |s| with a speaker-bootstrap 95%
interval (2,000 draws, seed 20261221), and the category: fatal if P95 > T, caveat if P95 > T/2, else note. T = the app's
change thresholds (pitch 3.8 st; resonance 7.6% = 7.33 on the 100*ln scale; weight 5.0 dB; breathiness 2.6 dB; pitch upper
uses the pitch 3.8 st as a yardstick; pitch variability has no threshold: report only). Uncertainty: for pitch median and
resonance, |s| over the half-width of the reference take's own 95% range (pitch: the app's moving-block bootstrap of the
gated track, app/src/lib/bootstrap.ts; resonance: scale_ci95), and the share of shifted values outside that range.
Writes markdown tables and OUT.md.json (all numbers)."""

import json, math, sys
from collections import defaultdict

import numpy as np

T = {
    "pitch": 3.8,
    "upper": 3.8,
    "var": None,
    "res": 100 * math.log(1.076),
    "weight": 5.0,
    "breath": 2.6,
}
T_OLD = {"weight": 10.9, "breath": 2.74}
MEAS = ["pitch", "upper", "var", "res", "weight", "breath"]
NAMES = {
    "pitch": "Pitch median (st)",
    "upper": "Pitch upper (st)",
    "var": "Pitch variability (st)",
    "res": "Resonance (%)",
    "weight": "Weight (dB)",
    "breath": "Breathiness (dB)",
}
SEED, B = 20261221, 2000
F0_CENSOR_HZ = 60 * 2 ** (1 / 12)


def mulberry32(seed):
    a = seed & 0xFFFFFFFF

    def imul(x, y):
        return (x * y) & 0xFFFFFFFF

    def rnd():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = a
        t = imul(t ^ (t >> 15), t | 1)
        t ^= (t + imul(t ^ (t >> 7), t | 61)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296

    return rnd


def median_f0_ci(track, block_s=0.5, hop_s=0.01, n=1000, seed=1):
    """app/src/lib/bootstrap.ts medianF0Ci, line for line."""
    L = max(1, round(block_s / hop_s))
    N = len(track)
    if N < 2 * L:
        return None
    tr = np.asarray(track, float)
    if np.sum(tr > F0_CENSOR_HZ) < 20:
        return None
    rnd = mulberry32(seed)
    starts, draws = N - L + 1, math.ceil(N / L)
    meds = []
    for _ in range(n):
        idx = [int(rnd() * starts) for _ in range(draws)]
        v = np.concatenate([tr[s : s + L] for s in idx])
        v = v[v > F0_CENSOR_HZ]
        if len(v):
            meds.append(float(np.median(v)))
    meds.sort()
    q = lambda p: meds[min(len(meds) - 1, int(math.floor(p * len(meds))))]
    return q(0.025), q(0.975)


def values(d, want_ci):
    """The app's measures and usability (analysis.ts, voice.ts, voicequality rules) from one vocalotl-cues utterance line."""
    if d.get("status") != "ok":
        return {}, {}
    c, w, f, q = d["cues"], d["dsp"]["weight"], d["dsp"]["formants"], d["quality"]
    v, ci = {}, {}
    f0ok = (
        c.get("f0g_uncensored_frames") or 0
    ) >= 200  # MIN_F0_VOICED_S = 2 s of 10 ms frames
    if f0ok:
        v["pitch"], v["upper"], v["var"] = (
            c["f0g_median_st_re100"],
            c["f0g_p90_st_re100"],
            c["f0g_sd_st"],
        )
        r = median_f0_ci(d["dsp"]["f0"].get("track") or []) if want_ci else None
        if r:
            ci["pitch"] = (12 * math.log2(r[0] / 100), 12 * math.log2(r[1] / 100))
    if f.get("criterion") == "fuse" and f.get("tokens_used", 0) > 0 and c.get("scale"):
        v["res"] = 100 * math.log(c["scale"])
        lo, hi = c["scale_ci95"]
        if lo and hi and lo > 0:
            ci["res"] = (100 * math.log(lo), 100 * math.log(hi))
    h = w.get("h1h2_star_db")
    if (
        f0ok
        and h is not None
        and math.isfinite(h)
        and w.get("n_frames_corrected", 0) >= 150
    ):
        v["weight"] = h
    b = w.get("cpps_praat_vowels_db")
    if (
        b is not None
        and math.isfinite(b)
        and w.get("cpps_praat_vowels_frames", 0) >= 1000
    ):
        v["breath"] = b
    v["_tokens"] = f.get("tokens_used", 0)
    v["_snr"] = q.get("snr_db")
    return v, ci


def p95(a):
    return float(np.percentile(np.abs(a), 95)) if len(a) else float("nan")


def boot_p95(a, rng):
    a = np.abs(np.asarray(a))
    if len(a) < 2:
        return (float("nan"), float("nan"))
    bs = [np.percentile(a[rng.integers(0, len(a), len(a))], 95) for _ in range(B)]
    return float(np.percentile(bs, 2.5)), float(np.percentile(bs, 97.5))


def category(x, t):
    if t is None or not math.isfinite(x):
        return "-"
    return "fatal" if x > t else "caveat" if x > t / 2 else "note"


def cell(shifts, lost, nref, t, rng, ratio=None, outside=None):
    a = np.asarray(shifts)
    p = p95(a)
    lo, hi = boot_p95(a, rng)
    r = {
        "n": len(a),
        "lost": lost,
        "n_ref": nref,
        "median": float(np.median(a)) if len(a) else float("nan"),
        "p95": p,
        "p95_lo": lo,
        "p95_hi": hi,
        "cat": category(p, t),
        "cat_hi": category(hi, t),
    }
    if ratio is not None and len(ratio):
        r["ratio_median"] = float(np.median(ratio))
        r["outside_ci"] = float(np.mean(outside))
    return r


def main():
    conds = json.load(open(sys.argv[1]))
    cdef = conds["conditions"]
    takes = json.load(open(sys.argv[2]))
    out = sys.argv[3]
    V, CI = {}, {}
    for p in sys.argv[4:]:
        for l in open(p):
            d = json.loads(l)
            if d.get("kind") != "utterance":
                continue
            V[(d["speaker"], d["utt"])], CI[(d["speaker"], d["utt"])] = values(
                d, d["utt"] in ("clean", "base30")
            )
    rng = np.random.default_rng(SEED)
    res = {}
    for cond in conds["order"]:
        prob, sev, ref = cdef[cond]
        if ref is None:
            continue
        for m in MEAS:
            sh, ratio, outside, lost, nref, corp = [], [], [], 0, 0, []
            for tid in sorted(takes):
                if (tid, cond) not in V or (tid, ref) not in V:
                    continue
                r, x = V[(tid, ref)], V[(tid, cond)]
                if m not in r:
                    continue
                nref += 1
                if m not in x:
                    lost += 1
                    continue
                s = x[m] - r[m]
                sh.append(s)
                corp.append(takes[tid]["corpus"])
                c = CI[(tid, ref)].get(m)
                if c:
                    half = (c[1] - c[0]) / 2
                    if half > 0:
                        ratio.append(abs(s) / half)
                        outside.append(not (c[0] <= x[m] <= c[1]))
            if nref:
                res[f"{cond}|{m}"] = cell(
                    sh,
                    lost,
                    nref,
                    T[m],
                    rng,
                    ratio if m in ("pitch", "res") else None,
                    outside,
                )
                res[f"{cond}|{m}"]["p95_by_corpus"] = {
                    k: p95([a for a, b in zip(sh, corp) if b == k])
                    for k in sorted(set(corp))
                }
    # measured-SNR bins over every noise condition (the app's rule reads the measured SNR)
    bins = [(20, 99, ">= 20"), (15, 20, "15-20"), (10, 15, "10-15"), (-99, 10, "< 10")]
    for lo_, hi_, lab in bins:
        for m in MEAS:
            sh, lost, nref = [], 0, 0
            for (tid, cond), x in V.items():
                if not cond.startswith("noise_") or (tid, "clean") not in V:
                    continue
                snr = x.get("_snr") if x else None
                if snr is None or not (lo_ <= snr < hi_):
                    continue
                r = V[(tid, "clean")]
                if m not in r:
                    continue
                nref += 1
                if m not in x:
                    lost += 1
                    continue
                sh.append(x[m] - r[m])
            if nref:
                res[f"snrbin {lab}|{m}"] = cell(sh, lost, nref, T[m], rng)
    # vowel-token bins over the truncated takes and the full takes (the few-vowels check reads tokens used)
    for lo_, hi_, lab in [
        (0, 20, "< 20"),
        (20, 40, "20-39"),
        (40, 60, "40-59"),
        (60, 10**6, ">= 60"),
    ]:
        for m in MEAS:
            sh, lost, nref = [], 0, 0
            for (tid, cond), x in V.items():
                if not cond.startswith("short_") or (tid, "clean") not in V or not x:
                    continue
                if not (lo_ <= x.get("_tokens", 0) < hi_):
                    continue
                r = V[(tid, "clean")]
                if m not in r:
                    continue
                nref += 1
                if m not in x:
                    lost += 1
                    continue
                sh.append(x[m] - r[m])
            if nref:
                res[f"tokbin {lab}|{m}"] = cell(sh, lost, nref, T[m], rng)
    # clean-take facts
    clean = [V[(t, "clean")] for t in takes if (t, "clean") in V]
    facts = {
        "takes": len(takes),
        "clean_ok": sum(1 for c in clean if c),
        "usable": {m: sum(1 for c in clean if m in c) for m in MEAS},
        "tokens_clean": [c.get("_tokens", 0) for c in clean if c],
        "snr_clean": [c.get("_snr") for c in clean if c],
        "by_corpus": defaultdict(int),
    }
    for t in takes.values():
        facts["by_corpus"][t["corpus"] + " " + t["sex"]] += 1
    tk = np.array(facts["tokens_clean"]) if facts["tokens_clean"] else np.array([0])
    facts["tokens_summary"] = {
        "median": float(np.median(tk)),
        "p10": float(np.percentile(tk, 10)),
        "share_lt20": float(np.mean(tk < 20)),
    }
    meas_snr = defaultdict(list)
    for (tid, cond), x in V.items():
        if x and x.get("_snr") is not None:
            meas_snr[cond].append(x["_snr"])
    facts["measured_snr_median"] = {k: float(np.median(v)) for k, v in meas_snr.items()}
    json.dump(
        {"cells": res, "facts": facts, "conditions": cdef},
        open(out + ".json", "w"),
        indent=1,
        sort_keys=True,
    )
    write_md(res, facts, {k: cdef[k] for k in conds["order"]}, conds, out)


def fmt(r, m):
    if r is None:
        return "-"
    if r["n"] == 0:
        return f"lost {r['lost']}/{r['n_ref']}"
    s = f"{r['p95']:.2f} [{r['p95_lo']:.2f}, {r['p95_hi']:.2f}] {r['cat']}"
    if r["lost"]:
        s += f" (lost {r['lost']}/{r['n_ref']})"
    return s


def write_md(res, facts, cdef, conds, out):
    L = []
    L.append(
        f"Takes {facts['takes']} ({dict(facts['by_corpus'])}); clean takes analysed {facts['clean_ok']}; usable on the clean take: "
        + ", ".join(f"{m} {facts['usable'][m]}" for m in MEAS)
        + "."
    )
    L.append(
        f"Vowel tokens used on the clean takes: median {facts['tokens_summary']['median']:.0f}, 10th pct "
        f"{facts['tokens_summary']['p10']:.0f}, share under 20 {100 * facts['tokens_summary']['share_lt20']:.0f}%.\n"
    )
    L.append(
        "Cell: P95 of |shift| [95% speaker-bootstrap interval] category; lost = measure usable on the reference, not after.\n"
    )
    probs = defaultdict(list)
    for cond, (prob, sev, ref) in cdef.items():
        if ref:
            probs[prob].append((cond, sev, ref))
    for prob, cs in probs.items():
        L.append(f"### {prob}\n")
        L.append(
            "| Condition | ref | SNR (measured, median) | "
            + " | ".join(NAMES[m] for m in MEAS)
            + " |"
        )
        L.append("|---" * (3 + len(MEAS)) + "|")
        for cond, sev, ref in cs:
            snr = facts["measured_snr_median"].get(cond)
            L.append(
                f"| {sev} | {ref} | {'-' if snr is None else f'{snr:.1f}'} | "
                + " | ".join(fmt(res.get(f"{cond}|{m}"), m) for m in MEAS)
                + " |"
            )
        L.append("")
        unc = []
        for cond, sev, ref in cs:
            for m in ("pitch", "res"):
                r = res.get(f"{cond}|{m}")
                if r and "ratio_median" in r:
                    unc.append(
                        f"{sev} {m}: median |s|/half-range {r['ratio_median']:.2f}, outside range {100 * r['outside_ci']:.0f}%"
                    )
        if unc:
            L.append("Against the shown range: " + "; ".join(unc) + ".\n")
    for key, title in (
        ("snrbin", "Measured SNR bins (all noise conditions, vs clean)"),
        ("tokbin", "Vowel tokens used (truncated takes, vs the full clean take)"),
    ):
        L.append(f"### {title}\n")
        L.append("| Bin | " + " | ".join(NAMES[m] for m in MEAS) + " |")
        L.append("|---" * (1 + len(MEAS)) + "|")
        labs = sorted(
            {k.split("|")[0][len(key) + 1 :] for k in res if k.startswith(key)}
        )
        for lab in labs:
            L.append(
                f"| {lab} | "
                + " | ".join(fmt(res.get(f"{key} {lab}|{m}"), m) for m in MEAS)
                + " |"
            )
        L.append("")
    open(out, "w").write("\n".join(L) + "\n")
    print("\n".join(L))


if __name__ == "__main__":
    main()
