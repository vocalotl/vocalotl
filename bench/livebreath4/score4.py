"""Pooled tables of live breathiness round 4: python3 -I bench/livebreath4/score4.py rules SIM.jsonl | offset TRACE_OR_OFFSET.jsonl [...]
Input: `vocalotl-breath4 sim` (offset: `trace` or `offset`) lines, one per speaker (private). Prints figures pooled over speakers only: a mean or a median
over speakers and the spread (SD) between them; a cell with fewer than MIN_N speakers is left out.
Per speaker and rule (updates = those at which the app would judge the noise):
  flips   changes of state a minute in steady rooms, one kind of noise at 30, 20 and 15 dB together (and clean speech alone)
  wrong   share of updates on the other side of 28 dB than check_audio of the whole steady stream; clear: only rooms at least 3 dB from it
  set, clear   seconds from the rise and from the fall of the noise to the first update in the new state (never: the time there was)
  late    set or clear later than LATE_S
  early, miss, stay   shares of updates: noisy in the 30 s before the rise; not noisy from 15 s after the rise to the fall; noisy from
          15 s after the fall on
Room changes count for speakers whose stream reads at least 28 dB in the quiet room throughout and less in the louder one."""

import json, math, statistics as st, sys

KINDS = ["room", "babble", "hum", "tone"]
SNRS = ["30", "20", "15"]
SET_DB, SURE_DB, LATE_S, PART_S, UPDATE_S = 28.0, 3.0, 15.0, 60.0, 0.2
MIN_N = 10
BAND_DB = 2.6  # the app's breathiness band
CALIBRATIONS = (
    1.36,
    0.8,
)  # dB added to a live reading: the app's, and near this study's explore figure


def load(paths):
    out = []
    for p in paths:
        with open(p, encoding="utf-8") as f:
            out += [json.loads(l) for l in f if l.strip()]
    return out


def ratio(a, b):
    return a / b if b else None


def steady(u, rule, conds, sure=False):
    """(flips a minute, wrong share, updates) of one speaker over some steady conditions."""
    flips = n = wrong = 0
    for c in conds:
        x = u["conds"][c]
        t, r = x["truth"][0], x["rules"][rule]
        if t is None or (sure and abs(t - SET_DB) < SURE_DB):
            continue
        n += r["n"]
        flips += r["flips"]
        wrong += r["n"] - r["noisy"] if t < SET_DB else r["noisy"]
    return ratio(flips, n * UPDATE_S / 60), ratio(wrong, n), n


def change(u, rule, cond):
    x = u["conds"][cond]
    lo, hi = x["truth"]
    if lo is None or hi is None or lo < SET_DB or hi >= SET_DB:
        return None
    r = x["rules"][rule]
    return {
        "set": PART_S if r["set_s"] is None else r["set_s"],
        "clear": PART_S if r["clear_s"] is None else r["clear_s"],
        **{k: ratio(*r[k]) for k in ("early", "miss", "stay")},
    }


def per_speaker(units, rule):
    """{measure: [value per speaker]}, measures named as printed."""
    out = {}

    def add(name, v):
        if v is not None:
            out.setdefault(name, []).append(v)

    for u in units:
        have = u["conds"]
        for k in KINDS:
            conds = [f"{k} {s}" for s in SNRS]
            f, w, _ = steady(u, rule, conds)
            add(f"flips {k}", f)
            add(f"wrong {k}", w)
            add(f"wrong clear {k}", steady(u, rule, conds, True)[1])
        for s in SNRS:
            f, w, _ = steady(u, rule, [f"{k} {s}" for k in KINDS])
            add(f"flips {s} dB", f)
            add(f"wrong {s} dB", w)
        for c in ("clean", "runon clean", "runon room 30"):
            f, w, _ = steady(u, rule, [c])
            add(f"flips {c}", f)
            add(f"wrong {c}", w)
            add(
                f"noisy {c}",
                ratio(have[c]["rules"][rule]["noisy"], have[c]["rules"][rule]["n"]),
            )
            add(f"judged {c}", ratio(have[c]["rules"][rule]["n"], have[c]["speech"]))
        for c in [f"change {k}" for k in KINDS] + ["runon change room"]:
            r = change(u, rule, c)
            if r is None:
                continue
            for k, v in r.items():
                add(f"{k} {c}", v)
            for k in ("set", "clear"):
                add(f"{k} late {c}", float(r[k] > LATE_S))
    return out


def fmt(v, d=2):
    return "-" if v is None else f"{v:.{d}f}"


def show_rules(units):
    rules = list(next(iter(units[0]["conds"].values()))["rules"])
    mis = sum(c["mismatch"] for u in units for c in u["conds"].values())
    print(f"speakers {len(units)}; updates whose figure differs from the app's: {mis}")
    figs = {r: per_speaker(units, r) for r in rules}
    names = list(figs[rules[0]])
    for name in names:
        n = len(figs[rules[0]][name])
        if n < MIN_N:
            print(f"\n{name}: under {MIN_N} speakers")
            continue
        med = name.split()[0] in ("set", "clear") and "late" not in name
        print(
            f"\n{name} (speakers {n}): mean, SD between speakers"
            + (", median" if med else "")
        )
        for r in rules:
            v = figs[r].get(name, [])
            if len(v) < MIN_N:
                continue
            m = f" {fmt(st.median(v), 1)}" if med else ""
            print(f"  {r:24s} {fmt(st.fmean(v), 3)} {fmt(st.stdev(v), 3)}{m}")


def parts(o):
    """The additive parts of live minus saved (dB, no calibration) of one speaker, and figures about them; None without both values."""
    keys = "saved live vowels inside outside pooled ungated share_outside share_gated_out".split()
    if any(o.get(k) is None or not math.isfinite(o[k]) for k in keys):
        return None
    out = {
        "live minus saved": o["live"] - o["saved"],
        "how it is measured": o["vowels"] - o["saved"],
        "vowel frames it leaves out": o["inside"] - o["vowels"],
        "voiced sounds that are no vowel token": o["pooled"] - o["inside"],
        "the 6 s window": o["live"] - o["pooled"],
        "(share of its frames outside the vowels)": o["share_outside"],
        "(those frames minus the vowel frames)": o["outside"] - o["inside"],
        "(live minus saved without the speech gate)": o["ungated"] - o["saved"],
        "(what the gate adds)": o["pooled"] - o["ungated"],
        "(share of frames the gate leaves out)": o["share_gated_out"],
        "(saved)": o["saved"],
    }
    for c in CALIBRATIONS:
        d = [v + c - o["saved"] for v in o["readings"]]
        out[f"(calibration {c}: readings over the band)"] = st.fmean(
            x > BAND_DB for x in d
        )
        out[f"(calibration {c}: readings under the band)"] = st.fmean(
            x < -BAND_DB for x in d
        )
    return out


def show_offset(units, name):
    rows = [(u["sex"], p) for u in units if (p := parts(u["offset"]))]
    print(
        f"\n{name}: speakers {len(rows)} of {len(units)}; mean, SD between speakers, median, mean F, mean M"
    )
    if len(rows) < MIN_N:
        return
    for k in rows[0][1]:
        v = [p[k] for _, p in rows]
        sx = [[p[k] for s, p in rows if s == x] for x in "FM"]
        m = [fmt(st.fmean(x)) if len(x) >= MIN_N else "-" for x in sx]
        print(
            f"  {k:46s} {st.fmean(v):+.3f} {st.stdev(v):.3f} {st.median(v):+.3f}  {m[0]} {m[1]}"
        )
    s, d = [p["(saved)"] for _, p in rows], [p["live minus saved"] for _, p in rows]
    print(
        f"  slope of live minus saved on saved: {st.linear_regression(s, d).slope:+.3f}, r {st.correlation(s, d):+.2f}"
    )


if __name__ == "__main__":
    if sys.argv[1] == "rules":
        show_rules(load(sys.argv[2:]))
    else:
        for p in sys.argv[2:]:
            show_offset(load([p]), p.split("/")[-1])
