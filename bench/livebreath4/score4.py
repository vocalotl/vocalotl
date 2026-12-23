"""Pooled tables of live breathiness round 4: python3 -I bench/livebreath4/score4.py rules SIM.jsonl | offset SIM_OR_OFFSET.jsonl [...]
Input: `vocalotl-breath4 sim` (offset: also `offset`) lines, one per speaker (private). Prints figures pooled over speakers only: a mean
or a median over speakers and the spread (SD) between them; a cell with fewer than MIN_N speakers is left out.
Every rule is read on what the app would show: nothing, "Too noisy" or a reading, each only after it has held for 1 s.
Per speaker and rule:
  flips   changes of what is shown, a minute, in steady rooms; blinks: only those to or from "Too noisy"
  wrong   of the updates that show a state, the share on the other side of 28 dB than check_audio of the whole steady stream; sure: only
          in rooms at least 3 dB from it
  noisy   of the updates that show a state, the share that shows "Too noisy"; shown: the share of all updates that show a state
  set, clear   seconds from the rise of the noise to "Too noisy", and from its fall to a reading (never: the time there was)
  late    set or clear later than LATE_S
  early, miss, stay   shares of the updates that show a state: noisy in the 30 s before the rise; a reading from 15 s after the rise to
          the fall; noisy from 15 s after the fall on
Room changes count for speakers whose stream reads at least 28 dB in the quiet room throughout and less in the louder one."""

import json, math, statistics as st, sys

KINDS = ["room", "babble", "hum", "tone"]
SNRS = ["30", "20", "15"]
SET_DB, SURE_DB, LATE_S, PART_S, UPDATE_S = 28.0, 3.0, 20.0, 60.0, 0.2
MIN_N = 10
BAND_DB = 2.6  # the app's breathiness band
# dB added to a live reading: the app's, and the one of criteria4.py
CALIBRATIONS = (1.36, 0.71)


def load(paths):
    out = []
    for p in paths:
        with open(p, encoding="utf-8") as f:
            out += [json.loads(l) for l in f if l.strip()]
    return out


def ratio(a, b):
    return a / b if b else None


def shown(r):
    return r["noisy"] + r["reading"]


def steady(u, rule, conds, sure=False):
    """(flips a minute, wrong share, blinks a minute) of one speaker over some steady conditions."""
    flips = blinks = n = seen = wrong = 0
    for c in conds:
        if c not in u["conds"]:
            continue
        x = u["conds"][c]
        t, r = x["truth"][0], x["rules"][rule]
        if t is None or (sure and abs(t - SET_DB) < SURE_DB):
            continue
        n += r["n"]
        seen += shown(r)
        flips += r["flips"]
        blinks += r["noisy_flips"]
        wrong += r["reading"] if t < SET_DB else r["noisy"]
    minutes = n * UPDATE_S / 60
    return ratio(flips, minutes), ratio(wrong, seen), ratio(blinks, minutes)


def change(u, rule, cond):
    x = u["conds"].get(cond)
    if x is None:
        return None
    lo, hi = x["truth"]
    if lo is None or hi is None or lo < SET_DB or hi >= SET_DB:
        return None
    r = x["rules"][rule]
    return {
        "set": PART_S if r["set_s"] is None else r["set_s"],
        "clear": PART_S if r["clear_s"] is None else r["clear_s"],
        **{k: ratio(*r[k]) for k in ("early", "miss", "stay")},
    }


def noisy_share(u, rule, cond):
    """The share of the shown updates that is noisy; None where nothing is shown, or the room is not surely quiet."""
    x = u["conds"].get(cond)
    if x is None or x["truth"][0] is None or x["truth"][0] < SET_DB + SURE_DB:
        return None
    return ratio(x["rules"][rule]["noisy"], shown(x["rules"][rule]))


def per_speaker(units, rule):
    """{measure: [value per speaker]}, measures named as printed."""
    out = {}

    def add(name, v):
        if v is not None:
            out.setdefault(name, []).append(v)

    for u in units:
        have = u["conds"]
        kinds = [k for k in [*KINDS, "place"] if f"{k} 30" in have]
        for k in kinds:
            for s in SNRS:
                f, w, b = steady(u, rule, [f"{k} {s}"])
                add(f"blinks {k} {s}", b)
                add(f"flips {k} {s}", f)
                add(f"wrong {k} {s}", w)
        for s in SNRS:
            conds = [f"{k} {s}" for k in KINDS]
            f, w, b = steady(u, rule, conds)
            add(f"blinks {s} dB", b)
            add(f"flips {s} dB", f)
            add(f"wrong {s} dB", w)
        add(
            "wrong sure",
            steady(u, rule, [f"{k} {s}" for k in KINDS for s in SNRS], True)[1],
        )
        for c in (
            "clean",
            "runon clean",
            "runon room 30",
            *(c for c in have if "breath " in c and "change" not in c),
        ):
            add(f"flips {c}", steady(u, rule, [c])[0])
            add(f"blinks {c}", steady(u, rule, [c])[2])
            add(f"noisy {c}", noisy_share(u, rule, c))
            add(
                f"shown {c}",
                ratio(shown(have[c]["rules"][rule]), have[c]["rules"][rule]["n"]),
            )
        for c in (c for c in have if "change" in c):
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


def show_recordings(units):
    """Real recordings apart, where at least MIN_N speakers have one: late sets and changes at 20 dB."""
    rules = list(next(iter(units[0]["conds"].values()))["rules"])
    for kind in ("room", "babble", "place"):
        by = {}
        for u in units:
            if f"{kind} 20" in u["conds"]:
                by.setdefault(u["conds"][f"{kind} 20"].get("rec", ""), []).append(u)
        for rec, us in sorted(by.items()):
            for r in rules:
                late = [
                    float(c["set"] > LATE_S)
                    for u in us
                    if (c := change(u, r, f"change {kind}"))
                ]
                blinks = [steady(u, r, [f"{kind} 20"])[2] for u in us]
                blinks = [b for b in blinks if b is not None]
                if rec and min(len(us), len(blinks)) >= MIN_N:
                    x = fmt(st.fmean(late)) if len(late) >= MIN_N else "-"
                    print(
                        f"recording {rec:9s} speakers {len(us)}  {r:36s} set late {x}  changes to or from noisy at 20 dB {fmt(st.fmean(blinks))}"
                    )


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
    by = sorted((p["(saved)"], p["live minus saved"]) for _, p in rows)
    cuts = [round(i * len(by) / 3) for i in range(4)]
    thirds = [by[a:b] for a, b in zip(cuts, cuts[1:])]
    if min(map(len, thirds)) >= MIN_N:
        print(
            "  live minus saved by thirds of saved, low to high: "
            + ", ".join(fmt(st.fmean(d for _, d in t)) for t in thirds)
        )
    for c in units[0]["conds"]:
        v = [u["conds"][c].get("live") for u in units]
        d = [
            x - u["offset"]["saved"]
            for x, u in zip(v, units)
            if x is not None and u["offset"]["saved"] is not None
        ]
        if (
            c.endswith((" 30", " 20", " 15"))
            and "breath" not in c
            and "runon" not in c
            and len(d) >= MIN_N
        ):
            print(
                f"  live minus saved in {c:12s} {st.fmean(d):+.3f} {st.stdev(d):.3f} (speakers {len(d)})"
            )
    s, d = [p["(saved)"] for _, p in rows], [p["live minus saved"] for _, p in rows]
    print(
        f"  slope of live minus saved on saved: {st.linear_regression(s, d).slope:+.3f}, r {st.correlation(s, d):+.2f}"
    )


if __name__ == "__main__":
    if sys.argv[1] == "rules":
        show_rules(load(sys.argv[2:]))
        show_recordings(load(sys.argv[2:]))
    else:
        for p in sys.argv[2:]:
            show_offset(load([p]), p.split("/")[-1])
