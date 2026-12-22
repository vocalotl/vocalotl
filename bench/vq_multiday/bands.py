"""Multi-day noise bands (docs/research/prereg-vq-multiday.md). Standard library only.

    python3 -I bands.py SPEAKERS.json CUES.jsonl [CUES.jsonl ...] [--json OUT.json]

CUES: vocalotl-cues output whose speaker lines are named `<speaker>-<chapter>` (libri_days.py). Chapters are taken in the order of
SPEAKERS.json (ascending LibriVox chapter id) and stand in for days. Per measure, as the app (voicequality.ts): the usable readings
in order; baseline = mean of the first 3; e = reading 4 minus baseline, dropped when reading 4 is more than 3.8 st from the
baseline pitch (mean of the baseline takes' median pitch in st). band = 1.96 * SD(e); speaker bootstrap (2,000 draws, percentile 95%).
Secondary: pair d = reading 2 minus reading 1 (same gate), SDC = 1.96 * SD(d), and its baseline-of-3 equivalent SDC * sqrt(2/3);
day 5 = reading 5 minus baseline. Prints Markdown tables of aggregates only."""

import argparse, json, math, os, random, statistics

import importlib.util

# The same-day study's reading rules (the app's usable-value rules), loaded by path: both scripts are called analyze/bands.
_spec = importlib.util.spec_from_file_location(
    "vq_sameday_analyze",
    os.path.join(
        os.path.dirname(os.path.abspath(__file__)), "..", "vq_sameday", "analyze.py"
    ),
)
_sd = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_sd)
value, f0_st, pct, robust_sdc, F0_GATE_ST, MEASURES = (
    _sd.value,
    _sd.f0_st,
    _sd.pct,
    _sd.robust_sdc,
    _sd.F0_GATE_ST,
    _sd.MEASURES,
)

SEED = 20261221
DRAWS = 2000
MIN_N = 30
BASELINE_N = 3
CURRENT = {"weight": 10.9, "breath": 2.74}  # app VQ_BAND_DB before this study
# Same-day LibriSpeech pair SDCs (docs/research/vq-sameday-results.md): rule 2 needs the multi-day pair SDC above them.
SAMEDAY = {"weight": {"F": 2.73, "M": 2.28}, "breath": {"F": 1.63, "M": 2.21}}
GATED = ("weight", "breath")


def load(speakers_path, cue_paths):
    lst = json.load(open(speakers_path))["speakers"]
    lines = {}
    for p in cue_paths:
        for l in open(p, encoding="utf-8"):
            d = json.loads(l)
            if d.get("kind") != "speaker":
                continue
            spk, ch = d["speaker"].rsplit("-", 1)
            lines.setdefault(spk, {})[ch] = d
    rows = {}
    for spk, info in lst.items():
        got = lines.get(spk, {})
        rows[spk] = {
            "sex": info["sex"],
            "subset": info["subset"],
            "takes": [
                (ch, info["project"][ch], got[ch])
                for ch in info["chapters"]
                if ch in got
            ],
        }
    return rows


def readings(row, measure):
    """[(chapter, project, value, pitch st or None)] of the usable takes, in day order."""
    out = []
    for ch, proj, line in row["takes"]:
        v = value(line, measure)
        if v is not None:
            out.append((ch, proj, v, f0_st(line)))
    return out


def gated(measure, base_f0s, f0):
    if measure not in GATED or f0 is None:
        return False
    fs = [x for x in base_f0s if x is not None]
    return bool(fs) and abs(f0 - statistics.fmean(fs)) > F0_GATE_ST


def unit(row, measure):
    """The app's comparisons of one speaker: {'e', 'e5', 'd', 'same_project', status flags}."""
    r = readings(row, measure)
    out = {"usable": len(r), "takes": len(row["takes"])}
    if len(r) >= 2:
        if gated(measure, [r[0][3]], r[1][3]):
            out["pair_gated"] = True
        else:
            out["d"] = r[1][2] - r[0][2]
    if len(r) > BASELINE_N:
        base = r[:BASELINE_N]
        m = statistics.fmean(x[2] for x in base)
        f0s = [x[3] for x in base]
        t = r[BASELINE_N]
        if gated(measure, f0s, t[3]):
            out["gated"] = True
        else:
            out["e"] = t[2] - m
            out["same_project"] = len({x[1] for x in base + [t]}) == 1
        if len(r) > BASELINE_N + 1 and not gated(measure, f0s, r[BASELINE_N + 1][3]):
            out["e5"] = r[BASELINE_N + 1][2] - m
    return out


def band_of(xs):
    return 1.96 * statistics.stdev(xs) if len(xs) >= 2 else float("nan")


def boot(xs, fn, rng):
    vals = [fn([xs[rng.randrange(len(xs))] for _ in xs]) for _ in range(DRAWS)]
    return pct(vals, 0.025), pct(vals, 0.975)


def stats(xs, rng, measure):
    out = {"n": len(xs), "scorable": len(xs) >= MIN_N}
    if len(xs) >= 2:
        out["band"] = band_of(xs)
        out["band_ci"] = boot(xs, band_of, rng)
        out["robust"] = robust_sdc(xs)
        out["mean"] = statistics.fmean(xs)
        out["mean_ci"] = boot(xs, statistics.fmean, rng)
        out["abs_p95"] = pct([abs(x) for x in xs], 0.95)
        if measure in CURRENT:
            out["out_current"] = sum(abs(x) > CURRENT[measure] for x in xs) / len(xs)
    return out


def cell(units, measure, rng):
    es = [u["e"] for u in units if "e" in u]
    ds = [u["d"] for u in units if "d" in u]
    c = {
        "speakers": len(units),
        "four_usable": sum(u["usable"] > BASELINE_N for u in units),
        "gated": sum(bool(u.get("gated")) for u in units),
        "primary": stats(es, rng, measure),
    }
    c["pair"] = stats(ds, rng, measure)
    if "band" in c["pair"]:
        c["pair"]["as_baseline3"] = c["pair"]["band"] * math.sqrt(2 / 3)
    c["day5"] = stats([u["e5"] for u in units if "e5" in u], rng, measure)
    c["same_project"] = stats(
        [u["e"] for u in units if u.get("same_project")], rng, measure
    )
    c["mixed_project"] = stats(
        [u["e"] for u in units if "e" in u and not u.get("same_project")], rng, measure
    )
    return c


def analyse(rows):
    rng = random.Random(SEED)
    res = {}
    for m, _, _ in MEASURES:
        units = {spk: unit(r, m) for spk, r in rows.items()}
        res[m] = {"all": cell(list(units.values()), m, rng)}
        for s in ("F", "M"):
            res[m][s] = cell(
                [units[k] for k, r in rows.items() if r["sex"] == s], m, rng
            )
        for sub in ("train-clean-360", "train-other-500"):
            for s in ("F", "M"):
                res[m][f"{sub} {s}"] = cell(
                    [
                        units[k]
                        for k, r in rows.items()
                        if r["sex"] == s and r["subset"] == sub
                    ],
                    m,
                    rng,
                )
    return res


def decide(res, measure):
    """Registered rules 1-4 (prereg-vq-multiday.md)."""
    r = res[measure]
    if not r["all"]["primary"]["scorable"]:
        return {"rule": 1, "band": None, "provisional": True}
    above = {
        s: r[s]["pair"].get("band", float("nan")) > SAMEDAY[measure][s]
        for s in ("F", "M")
    }
    if not all(above.values()):
        return {"rule": 2, "band": None, "provisional": True, "above_sameday": above}
    ups = [
        r[k]["primary"]["band_ci"][1]
        for k in ("all", "F", "M")
        if r[k]["primary"]["scorable"]
    ]
    b = math.ceil(max(ups) * 10 - 1e-9) / 10
    agree = {}
    for s in ("F", "M"):
        a, c = r[f"train-clean-360 {s}"]["pair"], r[f"train-other-500 {s}"]["pair"]
        agree[s] = (
            a["scorable"]
            and c["scorable"]
            and max(a["band"], c["band"]) <= 1.5 * min(a["band"], c["band"])
        )
    ok = all(agree.values()) and all(r[s]["primary"]["scorable"] for s in ("F", "M"))
    return {
        "rule": 4 if ok else 3,
        "band": b,
        "provisional": not ok,
        "above_sameday": above,
        "subsets_agree": agree,
    }


def f(x, nd=2):
    return (
        "n/a"
        if x is None or (isinstance(x, float) and math.isnan(x))
        else f"{x:.{nd}f}"
    )


def row_md(name, st, extra=""):
    ci, mci = st.get("band_ci", (None, None)), st.get("mean_ci", (None, None))
    oc = st.get("out_current")
    return (
        f"| {name} | {st['n']}{'' if st['scorable'] else ' (not scorable)'} | {f(st.get('band'))} [{f(ci[0])}, {f(ci[1])}]"
        f" | {f(st.get('robust'))} | {f(st.get('mean'))} [{f(mci[0])}, {f(mci[1])}] | {f(st.get('abs_p95'))}"
        f" | {'-' if oc is None else f'{100 * oc:.0f}%'} |{extra}"
    )


def markdown(res):
    out = []
    for m, label, unit_ in MEASURES:
        out.append(f"#### {label} ({unit_})\n")
        out.append(
            "| cell | speakers | 4+ usable | pitch-gated | e: n | band = 1.96 SD(e) [95% CI] | robust | mean e [95% CI] | 95th pct of abs e | abs e above current band |"
        )
        out.append("|---|---|---|---|---|---|---|---|---|---|")
        for k, c in res[m].items():
            p = c["primary"]
            r = row_md(k, p).split(" | ", 1)[1]
            out.append(
                f"| {k} | {c['speakers']} | {c['four_usable']} | {c['gated'] if m in GATED else '-'} | {r}"
            )
        out.append("")
        out.append(
            "| cell (secondary) | n | statistic [95% CI] | robust | mean [95% CI] | 95th pct of abs | above current band | pair SDC x sqrt(2/3) |"
        )
        out.append("|---|---|---|---|---|---|---|---|")
        for k, c in res[m].items():
            out.append(
                row_md(
                    f"{k} pair (reading 2 - 1)",
                    c["pair"],
                    f" {f(c['pair'].get('as_baseline3'))} |",
                )
            )
            out.append(row_md(f"{k} day 5 - baseline", c["day5"], " - |"))
            out.append(row_md(f"{k} e, one project", c["same_project"], " - |"))
            out.append(row_md(f"{k} e, mixed projects", c["mixed_project"], " - |"))
        out.append("")
    return "\n".join(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("speakers")
    ap.add_argument("cues", nargs="+")
    ap.add_argument("--json")
    a = ap.parse_args()
    res = analyse(load(a.speakers, a.cues))
    print(markdown(res))
    dec = {m: decide(res, m) for m in GATED}
    print("Decision:", json.dumps(dec))
    if a.json:
        json.dump({"results": res, "decision": dec}, open(a.json, "w"), indent=1)


if __name__ == "__main__":
    main()
