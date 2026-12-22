"""Scoring of the band-limit study (docs/research/prereg-band-limit.md). Pooled rates only: no take, clip or speaker id is written.
python3 -I score.py OUT.md OUT.json BANDS.jsonl [BANDS.jsonl ...]

Input lines: bench/bandlimit/bands.mjs output (one per version of a take, with the rule before and after the change)."""

import json, math, random, sys

CLASSES = ["vctk_mic1", "vctk_mic2", "libri_dev-clean", "libri_dev-other", "cv"]
LABEL = {
    "vctk_mic1": "VCTK mic1",
    "vctk_mic2": "VCTK mic2",
    "libri_dev-clean": "LibriSpeech dev-clean",
    "libri_dev-other": "LibriSpeech dev-other",
    "cv": "Common Voice",
}
VARIANTS = ["clean16", "tel16", "lp4_16", "lp5_16", "clean48", "lp7_48", "link16_48"]
VLABEL = {
    "clean16": "clean, 16 kHz",
    "tel16": "telephone band 300-3400 Hz, 16 kHz",
    "lp4_16": "8 kHz link (4 kHz), 16 kHz",
    "lp5_16": "5 kHz low-pass, 16 kHz",
    "clean48": "clean, own rate (32 kHz or more)",
    "lp7_48": "7 kHz low-pass, own rate",
    "link16_48": "16 kHz link (8 kHz), own rate",
}
BAND_MEASURE_HZ, BAND_NOTE_HZ = 5000, 8000  # app/src/lib/quality.ts RECORDING_RULE
MIN_N = 20
FP_MAX, CATCH_MIN = 0.05, 0.95
# criterion per variant: (outcome, direction, limit)
CRITERIA = {
    "clean16": ("flagged", "max", FP_MAX),
    "tel16": ("excluded", "min", CATCH_MIN),
    "lp4_16": ("excluded", "min", CATCH_MIN),
    "lp5_16": ("flagged", "min", CATCH_MIN),
    "lp7_48": ("note", "min", CATCH_MIN),
}
DRAWS, SEED = 2000, 20261222


def ran(f):
    return f["status"] in ("pass", "suspect")


def outcome(f, kind):
    """flagged: a band-limit finding (any edge); excluded: an edge under 5 kHz (resonance and weight Not compared · No high sounds);
    note: an edge from 5 to 8 kHz (the information note)."""
    if f["status"] != "suspect":
        return False
    v = f["value"] if f["value"] is not None else float("nan")
    if kind == "flagged":
        return True
    if kind == "excluded":
        return v < BAND_MEASURE_HZ
    return BAND_MEASURE_HZ <= v < BAND_NOTE_HZ


def rate(rows, rule, kind):
    r = [x for x in rows if ran(x[rule])]
    return sum(outcome(x[rule], kind) for x in r) / len(r) if r else float("nan")


def boot(rows, stat, rng):
    by = {}
    for r in rows:
        by.setdefault(r["speaker"], []).append(r)
    spk = sorted(by)
    vals = sorted(
        stat([r for s in rng.choices(spk, k=len(spk)) for r in by[s]])
        for _ in range(DRAWS)
    )
    vals = [v for v in vals if not math.isnan(v)]
    return (
        (vals[int(0.025 * len(vals))], vals[int(0.975 * len(vals)) - 1])
        if vals
        else (float("nan"), float("nan"))
    )


def pct(v):
    return (
        "-"
        if v is None or (isinstance(v, float) and math.isnan(v))
        else f"{100 * v:.1f}%"
    )


def verdict(cells):
    """cells[(variant, class)] = {"n_ran", "after": {kind: rate}}; True when every registered criterion holds in every class with
    at least MIN_N versions on which the check ran."""
    checks = []
    for v, (kind, d, lim) in CRITERIA.items():
        for c in CLASSES:
            cell = cells.get((v, c))
            if not cell or cell["n_ran"] < MIN_N:
                continue
            r = cell["after"][kind]
            checks.append(
                {
                    "variant": v,
                    "class": c,
                    "kind": kind,
                    "rate": r,
                    "limit": lim,
                    "ok": r <= lim if d == "max" else r >= lim,
                }
            )
    return bool(checks) and all(x["ok"] for x in checks), checks


def main():
    out_md, out_json, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    rows = [json.loads(l) for f in files for l in open(f) if l.strip()]
    rng = random.Random(SEED)
    cells, md = {}, []
    md.append(
        "| Version | Class | Versions | Check ran | Flagged before | Flagged after | Edge < 5 kHz before | after | Note 5-8 kHz before | after |"
    )
    md.append("|---" * 10 + "|")
    for v in VARIANTS:
        for c in CLASSES:
            g = [r for r in rows if r["variant"] == v and r["group"] == c]
            if not g:
                continue
            n_ran = sum(ran(r["after"]) for r in g)
            cell = {
                "n": len(g),
                "n_ran": n_ran,
                "n_ran_before": sum(ran(r["before"]) for r in g),
                "speakers": len({r["speaker"] for r in g}),
                "errors": sum(
                    r["after"]["status"] == "error" or r["before"]["status"] == "error"
                    for r in g
                ),
            }
            for rule in ("before", "after"):
                cell[rule] = {
                    k: rate(g, rule, k) for k in ("flagged", "excluded", "note")
                }
            if v in CRITERIA:
                kind = CRITERIA[v][0]
                cell["ci95_after"] = boot(g, lambda s: rate(s, "after", kind), rng)
            cells[(v, c)] = cell
            b, a = cell["before"], cell["after"]
            md.append(
                f"| {VLABEL[v]} | {LABEL[c]} | {len(g)} | {pct(n_ran / len(g))} | {pct(b['flagged'])} | {pct(a['flagged'])} | "
                f"{pct(b['excluded'])} | {pct(a['excluded'])} | {pct(b['note'])} | {pct(a['note'])} |"
            )
    ok, checks = verdict(cells)
    md.append("")
    md.append(
        "Registered criteria (after the change; classes with at least %d versions on which the check ran):"
        % MIN_N
    )
    md.append("")
    md.append("| Version | Class | Outcome | Rate | 95% interval | Limit | Holds |")
    md.append("|---|---|---|---|---|---|---|")
    for x in checks:
        lo, hi = cells[(x["variant"], x["class"])]["ci95_after"]
        md.append(
            f"| {VLABEL[x['variant']]} | {LABEL[x['class']]} | {x['kind']} | {pct(x['rate'])} | {pct(lo)}-{pct(hi)} | "
            f"{'<=' if CRITERIA[x['variant']][1] == 'max' else '>='} {pct(x['limit'])} | {'yes' if x['ok'] else '**no**'} |"
        )
    md.append("")
    md.append(
        f"**{'Pass' if ok else 'Fail'}**"
        + ("" if checks else " (no scorable class)")
        + "."
    )
    open(out_md, "w").write("\n".join(md) + "\n")
    json.dump(
        {
            "pass": ok,
            "checks": checks,
            "cells": {f"{v}|{c}": cell for (v, c), cell in cells.items()},
        },
        open(out_json, "w"),
        indent=1,
        sort_keys=True,
    )
    print("\n".join(md))


if __name__ == "__main__":
    main()
