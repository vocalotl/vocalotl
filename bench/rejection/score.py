"""Scoring of the rejection-rate study (docs/research/prereg-rejection-rate.md). Pooled rates only: no take, clip or speaker id
is written. python3 -I score.py OUT.md OUT.json RESULTS.jsonl [RESULTS.jsonl ...]

Input lines: bench/rejection/assess.mjs output (one per take; `cross` lines are wrong-text runs of VCTK mic1 takes)."""

import json, math, random, sys

CLASSES = ["vctk_mic1", "vctk_mic2", "libri_dev-clean", "libri_dev-other", "cv"]
LABEL = {
    "vctk_mic1": "VCTK mic1 (studio, omni)",
    "vctk_mic2": "VCTK mic2 (studio, cardioid)",
    "libri_dev-clean": "LibriSpeech dev-clean (home)",
    "libri_dev-other": "LibriSpeech dev-other (home)",
    "cv": "Common Voice (browser, own devices)",
}


def person(r):
    """One person once: VCTK mic1 and mic2 takes of a speaker are the same person (the corpus family, not the microphone, keys them)."""
    return (r["group"].split("_")[0], r["speaker"])


REASONS = ["quiet", "noise", "text", "short", "speech", "error"]
MEASURES = ["scale", "breath", "weight"]
MEASURE_LABEL = {"scale": "resonance", "breath": "breathiness", "weight": "weight"}
OVERALL_MAX, CLASS_MAX = 0.02, 0.05
MIN_CLASS_N = 20
SNR_NOW, SNR_FLOOR = 15, 10
DRAWS, SEED = 2000, 20261221


def not_saved(r, cut=SNR_NOW):
    """The take is not saved under a voice-over-noise limit `cut` (dB); every other fatal reason unchanged."""
    if r.get("error"):
        return True
    if r["fatal"] is None:
        return False
    other = [f for f in r.get("fatals", [r["fatal"]]) if f != "noise"]
    if other:
        return True
    snr = r.get("snrDb")
    return snr is not None and snr < cut


def rate(rows, cut=SNR_NOW):
    return sum(not_saved(r, cut) for r in rows) / len(rows) if rows else float("nan")


def boot(rows, stat, rng):
    """Speaker bootstrap percentile 95% interval of stat(rows)."""
    by = {}
    for r in rows:
        by.setdefault(r["speaker"], []).append(r)
    spk = sorted(by)
    vals = []
    for _ in range(DRAWS):
        pick = [r for s in rng.choices(spk, k=len(spk)) for r in by[s]]
        vals.append(stat(pick))
    vals.sort()
    return vals[int(0.025 * DRAWS)], vals[int(0.975 * DRAWS) - 1]


def pct(v):
    return (
        "-"
        if v is None or (isinstance(v, float) and math.isnan(v))
        else f"{100 * v:.1f}%"
    )


def quantile(xs, q):
    xs = sorted(xs)
    if not xs:
        return None
    i = q * (len(xs) - 1)
    lo = math.floor(i)
    return xs[lo] + (xs[min(lo + 1, len(xs) - 1)] - xs[lo]) * (i - lo)


def verdict(classes, cut=SNR_NOW):
    """(overall rate = mean of the scorable class rates, the class rates, pass)."""
    rs = {c: rate(rows, cut) for c, rows in classes.items() if len(rows) >= MIN_CLASS_N}
    if not rs:
        return float("nan"), rs, False
    overall = sum(rs.values()) / len(rs)
    return (
        overall,
        rs,
        overall <= OVERALL_MAX and all(v <= CLASS_MAX for v in rs.values()),
    )


def decide(classes):
    """The registered change: if the rule fails, the largest whole-dB limit from 14 down to 10 at which it passes; if none does,
    10 dB when that lowers the overall rate, else no change."""
    overall, rs, ok = verdict(classes)
    if ok:
        return {"pass": True, "cut": SNR_NOW, "overall": overall, "classes": rs}
    for c in range(SNR_NOW - 1, SNR_FLOOR - 1, -1):
        o, r, p = verdict(classes, c)
        if p:
            return {
                "pass": False,
                "cut": c,
                "passes_after": True,
                "overall": overall,
                "classes": rs,
                "overall_after": o,
                "classes_after": r,
            }
    o, r, _ = verdict(classes, SNR_FLOOR)
    cut = SNR_FLOOR if o < overall else SNR_NOW
    return {
        "pass": False,
        "cut": cut,
        "passes_after": False,
        "overall": overall,
        "classes": rs,
        "overall_after": o,
        "classes_after": r,
    }


def main():
    out_md, out_json, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    takes, cross = [], []
    for f in files:
        for line in open(f):
            if line.strip():
                r = json.loads(line)
                (cross if r.get("cross") else takes).append(r)
    classes = {c: [r for r in takes if r["group"] == c] for c in CLASSES}
    rng = random.Random(SEED)
    md = []
    res = {"classes": {}}

    md.append(
        "| Device class | Takes | Speakers | Not saved | 95% interval | "
        + " | ".join(REASONS)
        + " |"
    )
    md.append("|---" * (5 + len(REASONS)) + "|")
    for c in CLASSES:
        rows = classes[c]
        if not rows:
            md.append(f"| {LABEL[c]} | 0 | 0 | - | - |" + " - |" * len(REASONS))
            continue
        lo, hi = boot(rows, rate, rng)
        first = {k: 0 for k in REASONS}
        for r in rows:
            if r.get("error"):
                first["error"] += 1
            elif r["fatal"]:
                first[r["fatal"]] += 1
        n_spk = len({r["speaker"] for r in rows})
        md.append(
            f"| {LABEL[c]} | {len(rows)} | {n_spk} | {pct(rate(rows))} | {pct(lo)}-{pct(hi)} | "
            + " | ".join(str(first[k]) for k in REASONS)
            + " |"
        )
        res["classes"][c] = {
            "n": len(rows),
            "speakers": n_spk,
            "not_saved": rate(rows),
            "ci95": [lo, hi],
            "first_reason": first,
            "any_reason": {
                k: sum(k in r.get("fatals", []) for r in rows) for k in REASONS[:-1]
            },
        }
    allrows = [r for c in CLASSES for r in classes[c]]
    if allrows:
        lo, hi = boot(allrows, rate, rng)
        md.append(
            f"| All takes pooled | {len(allrows)} | {len({person(r) for r in allrows})} | {pct(rate(allrows))} | {pct(lo)}-{pct(hi)} |"
            + " |" * len(REASONS)
        )
        res["pooled"] = {
            "n": len(allrows),
            "not_saved": rate(allrows),
            "ci95": [lo, hi],
        }

    d = decide(classes)
    res["decision"] = d
    md.append("")
    md.append(
        f"Overall (mean of the class rates, classes with at least {MIN_CLASS_N} takes): **{pct(d['overall'])}** (limit {pct(OVERALL_MAX)}); "
        f"largest class: **{pct(max(d['classes'].values()) if d['classes'] else None)}** (limit {pct(CLASS_MAX)}). "
        + (
            "**Pass**: no change."
            if d["pass"]
            else f"**Fail**. Registered change: voice-over-noise limit {SNR_NOW} -> **{d['cut']} dB** "
            + (
                f"(passes: overall {pct(d['overall_after'])}, largest class {pct(max(d['classes_after'].values()))})."
                if d.get("passes_after")
                else f"(does not pass at any limit down to {SNR_FLOOR} dB: overall {pct(d['overall_after'])} at {SNR_FLOOR} dB; owner decision)."
            )
        )
    )

    md.append("")
    md.append(
        "Recount under other voice-over-noise limits (every other fatal reason unchanged):"
    )
    md.append("")
    md.append(
        "| Limit (dB) | " + " | ".join(LABEL[c] for c in CLASSES) + " | Overall |"
    )
    md.append("|---" * (len(CLASSES) + 2) + "|")
    res["by_cut"] = {}
    for cut in range(SNR_NOW, SNR_FLOOR - 1, -1):
        o, rs, _ = verdict(classes, cut)
        md.append(
            f"| {cut} | "
            + " | ".join(
                pct(rate(classes[c], cut)) if classes[c] else "-" for c in CLASSES
            )
            + f" | {pct(o)} |"
        )
        res["by_cut"][cut] = {"overall": o, "classes": rs}

    md.append("")
    md.append(
        "Voice over noise of the takes (the app's aligner-silence SNR, dB; every take where it was measured):"
    )
    md.append("")
    md.append(
        "| Device class | Measured | 10th pct | Median | 90th pct | Under 15 | 15-20 |"
    )
    md.append("|---|---|---|---|---|---|---|")
    for c in CLASSES:
        rows = classes[c]
        s = [r["snrDb"] for r in rows if r.get("snrDb") is not None]
        f = lambda q: "-" if quantile(s, q) is None else f"{quantile(s, q):.1f}"
        md.append(
            f"| {LABEL[c]} | {len(s)} of {len(rows)} | {f(0.1)} | {f(0.5)} | {f(0.9)} | {sum(v < 15 for v in s)} | {sum(15 <= v < 20 for v in s)} |"
        )
        res["classes"].setdefault(c, {})["snr"] = {
            "measured": len(s),
            "p10": quantile(s, 0.1),
            "p50": quantile(s, 0.5),
            "p90": quantile(s, 0.9),
        }

    md.append("")
    md.append(
        "Not compared, per measure (share of the saved takes; and of all takes, which counts a take that is not saved as not compared too):"
    )
    md.append("")
    md.append(
        "| Device class | Saved | "
        + " | ".join(f"{MEASURE_LABEL[m]} (saved / all)" for m in MEASURES)
        + " | Reasons |"
    )
    md.append("|---" * (3 + len(MEASURES)) + "|")
    for c in CLASSES:
        rows = classes[c]
        saved = [r for r in rows if not not_saved(r)]
        cells, reasons = [], {}
        for m in MEASURES:
            ex = [r for r in saved if m in (r.get("excluded") or {})]
            for r in ex:
                k = f"{MEASURE_LABEL[m]} {r['excluded'][m]}"
                reasons[k] = reasons.get(k, 0) + 1
            cells.append(
                f"{pct(len(ex) / len(saved)) if saved else '-'} / {pct((len(ex) + len(rows) - len(saved)) / len(rows)) if rows else '-'}"
            )
            res["classes"].setdefault(c, {}).setdefault("not_compared", {})[m] = {
                "of_saved": len(ex) / len(saved) if saved else None,
                "of_all": (len(ex) + len(rows) - len(saved)) / len(rows)
                if rows
                else None,
            }
        md.append(
            f"| {LABEL[c]} | {len(saved)} | "
            + " | ".join(cells)
            + " | "
            + (", ".join(f"{k} {v}" for k, v in sorted(reasons.items())) or "-")
            + " |"
        )
        res["classes"].setdefault(c, {})["not_compared_reasons"] = reasons

    md.append("")
    if cross:
        fat = [r for r in cross if r.get("fatal") or r.get("error")]
        by = {}
        for r in cross:
            by[r.get("fatal") or ("error" if r.get("error") else "saved")] = (
                by.get(r.get("fatal") or ("error" if r.get("error") else "saved"), 0)
                + 1
            )
        md.append(
            f"Wrong-text guard (VCTK mic1 Rainbow readings run as Storm, North Wind and Bakery): **{len(fat)} of {len(cross)} not saved** "
            f"({pct(len(fat) / len(cross))}); reasons: "
            + ", ".join(f"{k} {v}" for k, v in sorted(by.items())) + "."
        )
        res["cross"] = {"n": len(cross), "not_saved": len(fat), "reasons": by}
    open(out_md, "w").write("\n".join(md) + "\n")
    json.dump(res, open(out_json, "w"), indent=1, sort_keys=True)
    print("\n".join(md))


if __name__ == "__main__":
    main()
