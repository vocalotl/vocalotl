"""Pooled figures of the exploratory study of unsmoothed live resonance (docs/research/live-resonance-raw.md). Standard library only.
    python3 -I bench/livevowel/raw_score.py OUT.json --clean F... --phone F... --free F... --held F... --synth F...
Input: vocalotl-resoraw lines (.jsonl or .jsonl.gz). Prints and writes pooled figures only: no speaker, clip or single dot.
A speaker's own level is the median of all their dots, so "scatter" is how far single dots stray for one steady speaker. Percent = 100 (e^x - 1)."""

import bisect, gzip, json, math, random, statistics as st, sys

V = ["AA", "AE", "AH", "AO", "EH", "ER", "IH", "IY", "UH", "UW"]
T0, T1, SEEN, LAB, TRUE, SHARE, POST, HZ, VAL, M0, HS, NF = range(12)
STEP = math.log(1.10)
OFF = math.log(1.05)
pc = lambda x: 100 * (math.exp(x) - 1)


def load(paths):
    out = []
    for p in paths:
        with gzip.open(p, "rt") if p.endswith(".gz") else open(p) as f:
            out += [json.loads(l) for l in f if l.strip()]
    return out


def q(x, p):
    x = sorted(x)
    if not x:
        return float("nan")
    i = p * (len(x) - 1)
    a = int(i)
    return x[a] + (x[min(a + 1, len(x) - 1)] - x[a]) * (i - a)


def mean(x):
    x = list(x)
    return st.fmean(x) if x else None


def rms(x):
    return math.sqrt(st.fmean(v * v for v in x)) if x else float("nan")


def rnd(d, n=3):
    if isinstance(d, dict):
        return {k: rnd(v, n) for k, v in d.items()}
    if isinstance(d, list):
        return [rnd(v, n) for v in d]
    return round(d, n) if isinstance(d, float) else d


def residuals(u, key="closed", keep=None, value=None):
    """[(dot, value minus the speaker's median)] in time order."""
    d = [x for x in u[key] if x[VAL] is not None and (keep is None or keep(x))]
    if len(d) < 8:
        return []
    f = value or (lambda x: x[VAL])
    v = [f(x) for x in d]
    m = st.median(v)
    return [(x, a - m) for x, a in zip(d, v)]


def offsets(units, key="closed"):
    """Mean residual per label over speakers (each speaker's mean weighs the same); 0 for a label few speakers have."""
    by = {}
    for u in units:
        r = residuals(u, key)
        for v in range(10):
            e = [a for x, a in r if x[LAB] == v]
            if len(e) >= 2:
                by.setdefault(v, []).append(st.fmean(e))
    return {
        v: st.fmean(e) if len(e) >= 4 else 0.0
        for v, e in ((v, by.get(v, [])) for v in range(10))
    }


def rate(units, key="closed", keep=None):
    n, dur, voiced, gaps, worst = 0, 0.0, 0.0, [], []
    for u in units:
        s = sorted(x[SEEN] for x in u[key] if keep is None or keep(x))
        n += len(s)
        dur += u["dur_s"]
        voiced += u["voiced_s"]
        g = [b - a for a, b in zip(s, s[1:])]
        gaps += g
        if g:
            worst.append(max(g))
    return {
        "per_s": n / dur,
        "per_voiced_s": n / voiced,
        "gap_p50": q(gaps, 0.5),
        "gap_p90": q(gaps, 0.9),
        "gap_p99": q(gaps, 0.99),
        "longest_gap_median_speaker": q(worst, 0.5),
        "longest_gap_worst_speaker": max(worst, default=float("nan")),
    }


def delay(units, key):
    a = [x[SEEN] - x[T0] for u in units for x in u[key]]
    b = [x[SEEN] - x[T1] for u in units for x in u[key]]
    return {
        "from_start_p50": q(a, 0.5),
        "from_start_p95": q(a, 0.95),
        "from_end_p50": q(b, 0.5),
        "from_end_p95": q(b, 0.95),
    }


def spread(e):
    return {
        "sd_pct": pc(rms(e)),
        "p10_pct": pc(q(e, 0.1)),
        "p90_pct": pc(q(e, 0.9)),
        "over_5": st.fmean(abs(v) > math.log(1.05) for v in e),
        "over_10": st.fmean(abs(v) > STEP for v in e),
        "over_20": st.fmean(abs(v) > math.log(1.2) for v in e),
    }


def last_k(r, k):
    return [
        st.median([a for _, a in r[i - k + 1 : i + 1]]) for i in range(k - 1, len(r))
    ]


def last_s(r, w):
    """Median of the dots that came on screen in the last w seconds, at each new dot."""
    t = [x[SEEN] for x, _ in r]
    return [
        st.median([a for _, a in r[bisect.bisect_right(t, t[i] - w) : i + 1]])
        for i in range(len(r))
    ]


def excursions(r, k=5, lim=OFF, long_s=2.0):
    """Times a minute that the median of the last k dots of a steady speaker stays beyond `lim` on one side for at least long_s."""
    m, n, i = last_k(r, k), 0, 0
    t = [x[SEEN] for x, _ in r[k - 1 :]]
    while i < len(m):
        if abs(m[i]) <= lim:
            i += 1
            continue
        j = i
        while j + 1 < len(m) and abs(m[j + 1]) > lim and (m[j + 1] > 0) == (m[i] > 0):
            j += 1
        n += t[min(j + 1, len(t) - 1)] - t[i] >= long_s
        i = j + 1
    return n


def runs_check(rs, seed=1):
    """Do dots stray together? Lag correlations, and long excursions of the median of 5 against the same dots in shuffled order."""
    out = {}
    for lag in (1, 2, 3, 5, 10):
        num = sum(r[i][1] * r[i + lag][1] for r in rs for i in range(len(r) - lag))
        den = sum(a * a for r in rs for _, a in r)
        out[f"corr_lag{lag}"] = num / den
    mins = sum(r[-1][0][SEEN] - r[0][0][SEEN] for r in rs) / 60
    rng = random.Random(seed)
    sh = []
    for r in rs:
        e = [a for _, a in r]
        rng.shuffle(e)
        sh.append([(x, a) for (x, _), a in zip(r, e)])
    out["excursions_per_min"] = sum(excursions(r) for r in rs) / mins
    out["excursions_per_min_shuffled"] = sum(excursions(r) for r in sh) / mins
    return out


def by_vowel(units):
    """Per label: share of dots, scatter, wrong labels, and the mean stray over speakers, with its spread between speakers."""
    out = {}
    tot = sum(len(residuals(u)) for u in units)
    for v in range(10):
        e, means, right, wrong, nv = [], [], [], [], 0
        for u in units:
            m = [(x, a) for x, a in residuals(u) if x[LAB] == v]
            e += [a for _, a in m]
            if len(m) >= 2:
                means.append(st.fmean(a for _, a in m))
            right += [a for x, a in m if x[TRUE] == v]
            wrong += [a for x, a in m if x[TRUE] != v]
            nv += sum(x[TRUE] < 0 for x, _ in m)
        if len(e) < 20 or len(means) < 4:
            continue
        out[V[v]] = {
            "share": len(e) / tot,
            "mean_pct": pc(st.fmean(means)),
            "sd_between_speakers_pct": pc(st.stdev(means)),
            "speakers_same_side": max(
                sum(m > 0 for m in means), sum(m < 0 for m in means)
            )
            / len(means),
            "sd_pct": pc(rms([a - st.fmean(e) for a in e])),
            "wrong": len(wrong) / len(e),
            "not_a_vowel": nv / len(e),
            "mean_right_pct": pc(st.fmean(right)) if right else None,
            "mean_wrong_pct": pc(st.fmean(wrong)) if len(wrong) > 9 else None,
        }
    return out


def parts(units):
    """Variance of single dots (shares of the total) by what it goes with, in this order: the vowel's offset common to all speakers (leaving
    the speaker out), the speaker's own offset per vowel, wrong labels (excess over right ones), and the rest; the rest within one vowel is
    measurement (150 ms pieces of the same vowel)."""
    tot, com, own, rest_r, rest_w = [], [], [], [], []
    for i, u in enumerate(units):
        r = residuals(u)
        off = offsets(units[:i] + units[i + 1 :])
        for v in range(10):
            e = [(x, a) for x, a in r if x[LAB] == v]
            if not e:
                continue
            m = st.fmean(a - off[v] for _, a in e)
            # the speaker's own offset is itself measured from few dots: take out what chance would give
            s2 = (
                st.pvariance([a for _, a in e]) / max(len(e) - 1, 1)
                if len(e) > 2
                else m * m
            )
            for x, a in e:
                tot.append(a * a)
                com.append(a * a - (a - off[v]) ** 2)
                own.append(m * m - s2)
                (rest_r if x[TRUE] == v else rest_w).append((a - off[v] - m) ** 2)
    T = sum(tot)
    n = len(rest_r) + len(rest_w)
    base = st.fmean(rest_r)
    piece = []
    for u in units:
        d = [x for x in u["open"] if x[VAL] is not None]
        piece += [
            (b[VAL] - a[VAL]) ** 2 / 2
            for a, b in zip(d, d[1:])
            if a[LAB] == b[LAB]
            and abs(a[T1] - b[T0]) < 1e-6
            and a[TRUE] == b[TRUE] == a[LAB]
        ]
    return {
        "vowel_common": sum(com) / T,
        "vowel_own": sum(own) / T,
        "wrong_labels": sum(v - base for v in rest_w) / T,
        "rest": 1 - (sum(com) + sum(own) + sum(v - base for v in rest_w)) / T,
        "wrong_share": len(rest_w) / n,
        "not_a_vowel_share": sum(x[TRUE] < 0 for u in units for x, _ in residuals(u))
        / n,
        "sd_right_pct": pc(math.sqrt(base)),
        "sd_wrong_pct": pc(math.sqrt(st.fmean(rest_w))) if rest_w else None,
        "sd_two_pieces_of_a_vowel_pct": pc(math.sqrt(st.fmean(piece)))
        if piece
        else None,
    }


def fixes(units):
    """Simple filters and corrections: rate kept, scatter of single dots and of the median of 5, steady-speaker excursions."""
    bias = offsets(units)
    worst = sorted(range(10), key=lambda v: -abs(bias[v]))[:3]
    loso = {id(u): offsets([w for w in units if w is not u]) for u in units}
    F = {
        "as is": {},
        "posterior over 0.7": {"keep": lambda x: x[POST] >= 0.7},
        "posterior over 0.85": {"keep": lambda x: x[POST] >= 0.85},
        "at least 80 ms": {"keep": lambda x: x[T1] - x[T0] >= 0.0799},
        "at least 100 ms": {"keep": lambda x: x[T1] - x[T0] >= 0.0999},
        "without " + " ".join(V[v] for v in worst): {
            "keep": lambda x: x[LAB] not in worst
        },
        "without ER UH UW": {"keep": lambda x: V[x[LAB]] not in ("ER", "UH", "UW")},
        "halves within 15 %": {"keep": AGREE},
        "halves within 15 %, vowel offsets": {"keep": AGREE, "off": True},
        "halves within 15 %, without AO UW": {
            "keep": lambda x: AGREE(x) and V[x[LAB]] not in ("AO", "UW")
        },
        "formants only": {"value": lambda x: x[M0] if x[M0] is not None else x[VAL]},
        "harmonics only": {"value": lambda x: x[HS]},
        "vowel offsets": {"off": True},
        "drop beyond 25 % of the last 15": {"clip": True},
        "vowel offsets, 70 ms, drop beyond 25 %": {
            "off": True,
            "clip": True,
            "keep": lambda x: x[T1] - x[T0] >= 0.0699,
        },
        "oracle labels": {"key": "oracle"},
    }
    out = {}
    n0 = sum(len(u["closed"]) for u in units)
    for name, f in F.items():
        rs = []
        for u in units:
            o = loso[id(u)] if f.get("off") else None
            val = f.get("value") or ((lambda x, o=o: x[VAL] - o[x[LAB]]) if o else None)
            r = residuals(u, f.get("key", "closed"), f.get("keep"), val)
            if f.get("clip"):
                kept, seen = [], []
                for x, a in r:
                    if len(seen) < 5 or abs(a - st.median(seen[-15:])) < math.log(1.25):
                        kept.append((x, a))
                    seen.append(a)
                r = kept
            if len(r) >= 8:
                rs.append(r)
        e = [a for r in rs for _, a in r]
        m5 = [a for r in rs for a in last_k(r, 5)]
        c = runs_check(rs)
        out[name] = {
            "kept": len(e) / n0,
            "sd_pct": pc(rms(e)),
            "over_10": spread(e)["over_10"],
            "med5_sd_pct": pc(rms(m5)),
            "med5_over_5": spread(m5)["over_5"],
            "med5_over_10": spread(m5)["over_10"],
            "corr_lag1": c["corr_lag1"],
            "excursions_per_min": c["excursions_per_min"],
        }
    return out


def AGREE(x):
    return x[M0] is not None and abs(x[M0] - x[HS]) < math.log(1.15)


def shift(us, same, keep, col):
    """Mean over speakers of the move of the median, for one half of the value or for the dots `keep` lets through."""
    m = []
    for s, u in us.items():
        a, b = (
            [
                x[col]
                for x in w["closed"]
                if x[col] is not None and (keep is None or keep(x))
            ]
            for w in (same.get(s, {"closed": []}), u)
        )
        if len(a) > 7 and len(b) > 7:
            m.append(st.median(b) - st.median(a))
    return pc(st.fmean(m)) if m else None


def above(us, same, keep):
    n = k = 0
    for s, u in us.items():
        a = [x[VAL] for x in same.get(s, {"closed": []})["closed"] if keep(x)]
        if len(a) > 7:
            b = [x[VAL] for x in u["closed"] if keep(x)]
            n += len(b)
            k += sum(v > st.median(a) for v in b)
    return k / n if n else None


def pairs(units):
    """What a text that leans on one vowel does: one speaker's level on vowel b minus vowel a (`sd` without the noise of the two means)."""
    out = {}
    groups = {
        "ee": (7,),
        "ih eh": (4, 6),
        "ah": (0, 2),
        "a": (1,),
        "aw": (3,),
        "oo": (9,),
    }
    for a, b in (
        ("ah", "ee"),
        ("ah", "oo"),
        ("ee", "oo"),
        ("aw", "oo"),
        ("a", "ee"),
        ("ih eh", "ee"),
    ):
        d, noise = [], []
        for u in units:
            r = residuals(u)
            x, y = ([v for w, v in r if w[LAB] in groups[g]] for g in (a, b))
            if len(x) > 3 and len(y) > 3:
                d.append(st.fmean(y) - st.fmean(x))
                noise.append(st.variance(x) / len(x) + st.variance(y) / len(y))
        if len(d) > 5:
            out[f"{a} to {b}"] = {
                "n": len(d),
                "mean_pct": pc(st.fmean(d)),
                "sd_pct": pc(math.sqrt(max(0.0, st.variance(d) - st.fmean(noise)))),
                "over_7": st.fmean(abs(v) > math.log(1.07) for v in d),
            }
    return out


def moves(all_units):
    """Copies against the same recordings: how far the dots' median moves, per speaker; and the time a 10 % step takes to show."""
    by = {}
    for u in all_units:
        if u["variant"]:
            by.setdefault(u["variant"], {})[u["id"]] = u
    med = lambda u: st.median(
        [x[VAL] for x in u["closed"] if x[VAL] is not None]
    ) if len(u["closed"]) > 7 else None
    out, same = {}, by.get("same", {})
    for var, us in sorted(by.items()):
        if var in ("same", "step"):
            continue
        d = [
            med(u) - med(same[s])
            for s, u in us.items()
            if s in same and med(u) is not None and med(same[s]) is not None
        ]
        e = [a for u in us.values() for _, a in residuals(u)]
        if len(d) > 3:
            r, r0 = rate(us.values()), rate([same[s] for s in us if s in same])
            out[var] = {
                "n": len(d),
                "shift_pct": pc(st.fmean(d)),
                "sd_shift_pct": pc(st.stdev(d)),
                "sd_pct": pc(rms(e)),
                "dots_kept": r["per_s"] / r0["per_s"],
                # how often one dot lies above the person's own level before the change (a steady voice: half)
                "dots_above_start": above(us, same, lambda x: True),
                "shift_agree_pct": shift(us, same, AGREE, VAL),
                "shift_formants_pct": shift(us, same, None, M0),
                "shift_harmonics_pct": shift(us, same, None, HS),
            }
    same_e = [a for u in same.values() for _, a in residuals(u)]
    if same_e:
        out["same"] = {"n": len(same), "sd_pct": pc(rms(same_e))}
    steps = {f"last{k}": [] for k in (1, 3, 5, 9)}
    first, never = [], {k: 0 for k in steps}
    for s, u in by.get("step", {}).items():
        d = [x for x in u["closed"] if x[VAL] is not None]
        t = u["utts"][len(u["utts"]) // 2]
        a, b = [x[VAL] for x in d if x[T0] < t], [x for x in d if x[T0] >= t]
        if len(a) < 5 or len(b) < 5:
            continue
        # counted from the first voice after the change, so the pause before it is not part of the delay
        v0 = b[0][T0]
        first.append(b[0][SEEN] - v0)
        lo, hi = st.median(a), st.median([x[VAL] for x in b])
        i0 = len(d) - len(b)
        for k in (1, 3, 5, 9):
            hit = next(
                (
                    d[i][SEEN] - v0
                    for i in range(i0, len(d))
                    if i >= k - 1
                    and st.median([x[VAL] for x in d[i - k + 1 : i + 1]])
                    >= (lo + hi) / 2
                ),
                None,
            )
            if hit is None:
                never[f"last{k}"] += 1
            else:
                steps[f"last{k}"].append(hit)
    if first:
        out["step"] = {
            "n": len(first),
            "first_dot_p50": q(first, 0.5),
            "first_dot_p90": q(first, 0.9),
            **{
                k: {"half_p50": q(v, 0.5), "half_p90": q(v, 0.9), "never": never[k]}
                for k, v in steps.items()
            },
        }
    return out


def pitch_slope(units):
    """Within speakers: change of a dot (%) per 10 % higher pitch, pooled least squares."""
    sx = sy = sxy = 0.0
    for u in units:
        r = [(math.log(x[HZ]), a) for x, a in residuals(u) if x[HZ]]
        if len(r) < 8:
            continue
        mx, my = st.fmean(a for a, _ in r), st.fmean(b for _, b in r)
        sxy += sum((a - mx) * (b - my) for a, b in r)
        sx += sum((a - mx) ** 2 for a, _ in r)
        sy += sum((b - my) ** 2 for _, b in r)
    return {
        "pct_per_10pct_pitch": pc(sxy / sx * STEP),
        "r": sxy / math.sqrt(sx * sy),
        "pitch_sd_pct": pc(math.sqrt(sx / sum(len(residuals(u)) for u in units))),
    }


def arm(all_units):
    units = [u for u in all_units if not u["variant"] and len(residuals(u)) >= 8]
    rs = [residuals(u) for u in units]
    e = [a for r in rs for _, a in r]
    sm = {f"last {k}": spread([a for r in rs for a in last_k(r, k)]) for k in (3, 5, 9)}
    sm |= {
        f"last {w} s": spread([a for r in rs for a in last_s(r, w)]) for w in (1, 2, 3)
    }
    saved = [
        st.median([x[VAL] for x in u["closed"] if x[VAL] is not None]) - u["saved"]
        for u in units
        if u["saved"] is not None
    ]
    return {
        "speakers": len(units),
        "minutes": sum(u["dur_s"] for u in units) / 60,
        "dots": len(e),
        "rate": rate(units),
        "rate_open": rate(units, "open"),
        "delay": delay(units, "closed"),
        "delay_open": delay(units, "open"),
        "vowel_ms": {
            "p10": 1e3 * q([x[T1] - x[T0] for u in units for x in u["closed"]], 0.1),
            "p50": 1e3 * q([x[T1] - x[T0] for u in units for x in u["closed"]], 0.5),
            "p90": 1e3 * q([x[T1] - x[T0] for u in units for x in u["closed"]], 0.9),
        },
        "single": spread(e),
        "sd_by_speaker_pct": {
            p: pc(q([rms([a for _, a in r]) for r in rs], v))
            for p, v in (("p10", 0.1), ("p50", 0.5), ("p90", 0.9))
        },
        "smoothed": sm,
        "median_minus_saved": {
            "mean_pct": pc(st.fmean(saved)),
            "sd_pct": pc(st.stdev(saved)),
        }
        if len(saved) > 3
        else None,
        "together": runs_check(rs),
        "parts": parts(units),
        "vowels": by_vowel(units),
        "pairs": pairs(units),
        "pitch": pitch_slope(units),
        "fixes": fixes(units),
        "moves": moves(all_units),
    }


def hold(u):
    """The last utterance of a unit (the hold), with times counted from its start."""
    t = u["utts"][-1]
    cut = lambda k: [
        [x[T0] - t, x[T1] - t, x[SEEN] - t, *x[LAB:]] for x in u[k] if x[T0] >= t - 0.02
    ]
    return u | {
        "dur_s": u["dur_s"] - t - 0.3,
        "open": cut("open"),
        "oracle_open": cut("oracle_open"),
    }


def held(units):
    """Held vowels: what is drawn during one hold, and what a change of vowel, of pitch and of resonance does."""
    want = {"a": ("AA", "AO", "AH"), "i": ("IY", "IH"), "u": ("UW", "UH")}
    out, med = {}, {}
    units = [hold(u) for u in units]
    for u in units:
        # the known vowel, so that every hold is compared, whatever the labeller made of it
        d = [x for x in u["oracle_open"] if x[VAL] is not None]
        if len(d) >= 3:
            med.setdefault(u["variant"], {})[u["id"]] = st.median([x[VAL] for x in d])
    for var in sorted({u["variant"] for u in units}):
        us = [u for u in units if u["variant"] == var]
        ds = [[x for x in u["open"] if x[VAL] is not None] for u in us]
        jump = [
            abs(b[VAL] - a[VAL])
            for d in ds
            for a, b in zip(d, d[1:])
            if a[LAB] != b[LAB]
        ]
        stay = [
            abs(b[VAL] - a[VAL])
            for d in ds
            for a, b in zip(d, d[1:])
            if a[LAB] == b[LAB]
        ]
        first, last = [d[0][SEEN] for d in ds if d], []
        for d in ds:
            if len(d) >= 6:
                k = len(d) // 3
                last.append(
                    st.median(x[VAL] for x in d[-k:]) - st.median(x[VAL] for x in d[:k])
                )
        lab = [x[LAB] for d in ds for x in d]
        by_s = [
            sum(x[T1] - x[T0] for d in ds for x in d if k <= x[T0] < k + 1)
            / max(1e-9, sum(min(1.0, max(0.0, u["dur_s"] - k)) for u in us))
            for k in range(8)
        ]
        kept = [[x for x in u["oracle_open"] if x[VAL] is not None] for u in us]
        out[var] = {
            "holds": len(us),
            "no_dot": sum(not d for d in ds),
            "drawn_share": sum(x[T1] - x[T0] for d in ds for x in d)
            / sum(u["dur_s"] for u in us),
            "drawn_by_second": by_s,
            "first_dot_p50": q(first, 0.5),
            "first_dot_p90": q(first, 0.9),
            "expected_label": st.fmean(V[v] in want[var[0]] for v in lab)
            if lab
            else None,
            "labels": {
                V[v]: lab.count(v) / len(lab)
                for v in range(10)
                if lab.count(v) > 0.02 * len(lab)
            },
            "flips_per_10_s": 10 * len(jump) / sum(u["dur_s"] for u in us),
            "holds_with_a_flip": mean(len({x[LAB] for x in d}) > 1 for d in ds if d),
            "jump_at_flip_p50_pct": pc(q(jump, 0.5)),
            "jump_at_flip_p90_pct": pc(q(jump, 0.9)),
            "step_same_label_p50_pct": pc(q(stay, 0.5)),
            "sd_within_pct": pc(
                rms(
                    [
                        x[VAL] - st.median([y[VAL] for y in d])
                        for d in ds
                        if len(d) > 2
                        for x in d
                    ]
                )
            ),
            "known_vowel_sd_within_pct": pc(
                rms(
                    [
                        x[VAL] - st.median([y[VAL] for y in d])
                        for d in kept
                        if len(d) > 2
                        for x in d
                    ]
                )
            ),
            "last_minus_first_third_pct": pc(st.fmean(last)) if last else None,
            "last_minus_first_third_sd_pct": pc(st.stdev(last))
            if len(last) > 2
            else None,
        }
    diff = {}
    for a, b in (
        ("a_n", "i_n"),
        ("a_n", "u_n"),
        ("i_n", "u_n"),
        ("a_n", "a_n_up"),
        ("i_n", "i_n_up"),
        ("u_n", "u_n_up"),
    ):
        x = [med[b][s] - med[a][s] for s in med.get(a, {}) if s in med.get(b, {})]
        if len(x) > 3:
            diff[f"{a} to {b}"] = {
                "n": len(x),
                "mean_pct": pc(st.fmean(x)),
                "sd_pct": pc(st.stdev(x)),
                "p10_pct": pc(q(x, 0.1)),
                "p90_pct": pc(q(x, 0.9)),
            }
    return {"holds": out, "same_speaker_other_vowel": diff}


def main(a):
    paths, cur = {}, None
    for v in a[1:]:
        if v.startswith("--"):
            cur = paths.setdefault(v[2:], [])
        else:
            cur.append(v)
    out = {k: arm(load(paths[k])) for k in ("clean", "phone", "free") if paths.get(k)}
    if paths.get("held"):
        out["held"] = held(load(paths["held"]))
    if paths.get("synth"):
        out["synth"] = {
            u["variant"]: {
                "dots_per_min": 60 * len(u["open"]) / u["dur_s"],
                "voiced_share": u["voiced_s"] / u["dur_s"],
            }
            for u in load(paths["synth"])
        }
    with open(a[0], "w") as f:
        json.dump(rnd(out), f, indent=1)
    print(json.dumps(rnd(out), indent=1))


if __name__ == "__main__":
    main(sys.argv[1:])
