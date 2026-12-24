"""Scoring of the narrow-band Heard as study (docs/research/prereg-band-heard.md).

    python3 -I score.py OUT.md OUT.json ROWS.jsonl [ROWS.jsonl ...]        # rows of measure.mjs

One take per speaker and length, so a take is a person here. Only pooled figures leave this script. Counts of people are rounded
down to tens; a share is printed only when at least 10 people are in it and at least 10 are not."""

import json, math, os, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")

FULL = "full"
UNDER5 = ["3.4 phone", "3.4 gentle", "3.9 link", "3.9 gentle", "4.7 steep"]
TO8 = ["5.5 steep", "5.5 gentle", "7 steep", "7 gentle"]
VARIANTS = [FULL, *UNDER5, *TO8, "8 bluetooth"]
ARMS = ["all", "no s", "no s, resonance", "no s, resonance, brightness", "pitch only"]
LEFT_OUT = {
    "all": set(),
    "no s": {"ln_speak"},
    "no s, resonance": {"ln_speak", "ln_s"},
    "no s, resonance, brightness": {"ln_speak", "ln_s", "f2n"},
    "pitch only": {"ln_speak", "ln_s", "f2n", "vdisp"},
}
LENGTHS = ["long", "short"]
# noise band of each measurement, in the model's units (app/src/lib/perception.ts NOISE_BAND)
BANDS = {
    "f0_med": 3.8,
    "f0_p90": 6.8,
    "f0_sd": 2.6,
    "ln_s": math.log(1.076),
    "f2n": 0.11,
    "ln_speak": math.log(1.24),
    "vdisp": 0.14,
}
END, MIDDLE = 1.5, 0.2  # app/src/lib/heard.ts SCALE_END and the middle of place()
INSIDE, INSIDE_LOW = 0.90, 0.85  # criterion 1
PUSH = 0.10  # criterion 2
CROSS_ALL, CROSS_GROUP = 0.02, 0.04  # criterion 3
MIXED_GAP, MIXED_INSIDE, MIXED_MIN = 0.75, 0.80, 50  # criterion 4
CUE_INSIDE, CUE_PUSH = 0.95, 0.25  # measurement rule
SMALL = 10
DRAWS, SEED = 2000, 20261223


def wilson(k, n, z=1.959964):
    p, d = k / n, 1 + z * z / n
    m = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return m - h, m + h


def median_ci(d):
    """95% interval of the median, resampling people (the same draws for the same number of people)."""
    d = np.asarray(d)
    i = np.random.default_rng(SEED).integers(0, len(d), (DRAWS, len(d)))
    lo, hi = np.percentile(np.median(d[i], axis=1), [2.5, 97.5])
    return float(np.median(d)), float(lo), float(hi)


def tens(n):
    return "under 10" if n < 10 else str(n // 10 * 10)


def share(k, n):
    """Whole per cent, or a dash when either part is under 10 people."""
    return f"{100 * k / n:.0f} %" if k >= SMALL and n - k >= SMALL else "–"


def labels():
    out = {}
    for name in ("m3_speakers", "m3_speakers_commonvoice"):
        for s in json.load(open(os.path.join(ROOT, f"data/splits/{name}.json")))[
            "speakers"
        ]:
            if str(s["fold"]) in "01234":
                out[(s["corpus"], str(s["speaker"]))] = s["label"]
    return out


CORPUS = {"libri": "librispeech", "vctk": "vctk", "cv": "commonvoice"}


def people(rows, label):
    """{(corpus, speaker, length): {"label", variant: row}} of the takes with a usable full-band version."""
    by = {}
    for r in rows:
        by.setdefault((r["corpus"], r["speaker"], r["length"]), {})[r["variant"]] = r
    kept, dropped = {}, {
        "full-band take not accepted": 0,
        "full-band take less certain": 0,
        "own band under 7.5 kHz": 0,
    }
    for key, v in by.items():
        full = v[FULL]
        if full["fatal"]:
            dropped["full-band take not accepted"] += 1
        elif full["band"]["status"] == "suspect" and full["band"]["edge"] < 7500:
            dropped["own band under 7.5 kHz"] += 1
        elif "at" not in full["arms"]["all"]:
            dropped["full-band take less certain"] += 1
        else:
            kept[key] = {"label": label[(CORPUS[key[0]], key[1])], **v}
    return kept, dropped


clamp = lambda x: max(-END, min(END, x))
side = lambda x: 0 if abs(x) <= MIDDLE else math.copysign(1, x)


def result(p, variant, arm):
    """The estimate of one version, or None: not accepted, less certain."""
    r = p[variant]
    if arm is None or r["fatal"] or "at" not in r["arms"][arm]:
        return None
    return r["arms"][arm]


def group_cell(ps, variant, arm_of):
    """Figures of one label group; arm_of(person) names the arm (None: no estimate)."""
    d, outside, cross, covered, lost = [], 0, 0, 0, 0
    for p in ps:
        full, now = p[FULL]["arms"]["all"], result(p, variant, arm_of(p))
        if now is None:
            lost += 1
            continue
        a, b = clamp(full["at"]), clamp(now["at"])
        d.append(b - a)
        outside += not clamp(full["lo"]) <= b <= clamp(full["hi"])
        cross += side(a) * side(b) < 0
        covered += clamp(now["lo"]) <= a <= clamp(now["hi"])
    n = len(d)
    c = {"n": n, "lost": lost, "outside": outside, "cross": cross, "covered": covered}
    if n >= 20:
        c["push"] = median_ci(d)
        c["inside_low"] = wilson(n - outside, n)[0]
    return c


def judge(cells):
    """Criteria 1 to 3 over {"F": cell, "M": cell} of one length."""
    if any("push" not in c for c in cells.values()):
        return {"judged": False, "ok": False}
    inside = all(
        1 - c["outside"] / c["n"] >= INSIDE and c["inside_low"] >= INSIDE_LOW
        for c in cells.values()
    )
    push = all(
        max(abs(c["push"][1]), abs(c["push"][2])) <= PUSH for c in cells.values()
    )
    n = sum(c["n"] for c in cells.values())
    if n * CROSS_ALL < SMALL or any(
        c["n"] * CROSS_GROUP < SMALL for c in cells.values()
    ):
        # criterion 3 cannot be judged; a set that fails 1 or 2 has failed all the same (Amendment 1)
        return {
            "judged": not (inside and push),
            "inside": inside,
            "push": push,
            "ok": False,
        }
    cross = sum(c["cross"] for c in cells.values()) / n <= CROSS_ALL and all(
        c["cross"] / c["n"] <= CROSS_GROUP for c in cells.values()
    )
    return {
        "judged": True,
        "inside": inside,
        "push": push,
        "cross": cross,
        "ok": inside and push and cross,
    }


def mixed(p):
    """Pitch and vowel measurements put the voice in different places on the full-band take."""
    a, b = p[FULL]["atPitch"], p[FULL]["atVowels"]
    return a is not None and b is not None and abs(clamp(a) - clamp(b)) >= MIXED_GAP


def cell(ps, variant, arm):
    of = lambda _: arm
    cells = {
        g: group_cell([p for p in ps if p["label"] == g], variant, of) for g in "FM"
    }
    v = judge(cells)
    m = group_cell([p for p in ps if mixed(p)], variant, of)
    v["mixed_judged"] = m["n"] >= MIXED_MIN
    v["mixed"] = v["mixed_judged"] and 1 - m["outside"] / m["n"] >= MIXED_INSIDE
    v["pass"] = v["ok"] and (v["mixed"] or (arm == "all" and not v["mixed_judged"]))
    return {"groups": cells, "mixed": m, "verdict": v}


def cue_ok(ps, variant, cue):
    """The measurement rule: (passes, {group: (n, share inside, median push in bands)})."""
    ok, out = True, {}
    for g in "FM":
        d = [
            (p[variant]["values"][cue] - p[FULL]["values"][cue]) / BANDS[cue]
            for p in ps
            if p["label"] == g
            and not p[variant]["fatal"]
            and p[variant]["values"][cue] is not None
            and p[FULL]["values"][cue] is not None
        ]
        if len(d) < 20:
            return False, {}
        inside = sum(abs(x) <= 1 for x in d)
        med, lo, hi = median_ci(d)
        out[g] = (len(d), inside, med)
        # judged on 95 %, but never on fewer than 10 people outside
        ok &= len(d) - inside < max(SMALL, (1 - CUE_INSIDE) * len(d))
        ok &= max(abs(lo), abs(hi)) <= CUE_PUSH
    return bool(ok), out


def choose(cells, cues, variants):
    """The arm for a class of edges: the first (most measurements) that leaves out every failing one and passes everywhere."""
    failing = {
        c for c in BANDS for v in variants for l in LENGTHS if not cues[(v, l, c)][0]
    }
    for arm in ARMS:
        if failing - LEFT_OUT[arm]:
            continue
        if all(
            cells[(v, l, arm)]["verdict"]["pass"] for v in variants for l in LENGTHS
        ):
            return arm, sorted(failing)
    return None, sorted(failing)


def found(p, variant):
    """What the app's check says of a version."""
    b = p[variant]["band"]
    if b["status"] == "suspect" and b["edge"] < 5000:
        return "under 5"
    if b["status"] == "suspect" and b["edge"] < 8000:
        return "5 to 8"
    return "none" if b["status"] in ("pass", "suspect") else "not checked"


def widen(ps, variants, arm):
    """The least factor (steps of 0.05, from 1) on the shown range around the position that holds the full-band position for 90 %
    of one half of the people, and the share it holds in the other half."""
    halves = [[], []]
    for p in ps:
        for v in variants:
            r = result(p, v, arm)
            if r is None:
                continue
            a = p[FULL]["arms"]["all"]["at"]
            w = (r["hi"] - r["at"]) if a >= r["at"] else (r["at"] - r["lo"])
            halves[p["half"]].append(abs(a - r["at"]) / max(w, 1e-9))
    if min(map(len, halves)) < 100:
        return None
    k = max(1.0, math.ceil(float(np.quantile(halves[0], 0.9)) * 20) / 20)
    return k, float(np.mean(np.array(halves[1]) <= k))


def fmt_push(c):
    return "{:+.2f} [{:+.2f}, {:+.2f}]".format(*c["push"]) if "push" in c else "–"


def main():
    out_md, out_json, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    rows = [json.loads(l) for f in files for l in open(f) if l.strip()]
    kept, dropped = people(rows, labels())
    order = sorted({k[:2] for k in kept})
    np.random.default_rng(SEED).shuffle(order)
    half = {tuple(k): i % 2 for i, k in enumerate(order)}
    for k, p in kept.items():
        p["half"] = half[k[:2]]
    by = {l: [p for k, p in sorted(kept.items()) if k[2] == l] for l in LENGTHS}
    cells = {
        (v, l, a): cell(by[l], v, a) for v in VARIANTS for l in LENGTHS for a in ARMS
    }
    cues = {
        (v, l, c): cue_ok(by[l], v, c) for v in VARIANTS for l in LENGTHS for c in BANDS
    }
    rule = {"under 5": choose(cells, cues, UNDER5), "5 to 8": choose(cells, cues, TO8)}

    md = ["## Takes", "", "| Length | Corpus | Female | Male |", "|---|---|---|---|"]
    for l in LENGTHS:
        for c in CORPUS:
            n = [
                sum(
                    k[0] == c and k[2] == l and p["label"] == g for k, p in kept.items()
                )
                for g in "FM"
            ]
            md.append(f"| {l} | {CORPUS[c]} | {tens(n[0])} | {tens(n[1])} |")
    dropped["versions with an error"] = sum(r["fatal"] == "error" for r in rows)
    md += [
        "",
        "Left out: " + "; ".join(f"{k}: {tens(n)}" for k, n in dropped.items()) + ".",
        "",
    ]

    md += [
        "## Shift against the same take at full band",
        "",
        "| Version | Length | Left out | Female: median shift | Female: inside | Male: median shift | Male: inside | Changes side | Mixed voices: inside | Passes |",
        "|" + "---|" * 10,
    ]
    for v in VARIANTS:
        for l in LENGTHS:
            for a in ARMS:
                c = cells[(v, l, a)]
                F, M, X = c["groups"]["F"], c["groups"]["M"], c["mixed"]
                n = F["n"] + M["n"]
                ins = lambda q: share(q["n"] - q["outside"], q["n"]) if q["n"] else "–"
                ok = c["verdict"]
                md.append(
                    f"| {v} | {l} | {a} | {fmt_push(F)} | {ins(F)} | {fmt_push(M)} | {ins(M)} | "
                    f"{share(F['cross'] + M['cross'], n) if n else '–'} | {ins(X) if X['n'] >= MIXED_MIN else 'too few'} | "
                    f"{'yes' if ok['pass'] else 'no' if ok['judged'] else 'too few'} |"
                )
    md += [
        "",
        "## Each measurement against its own noise band",
        "",
        "Median push, female / male, in noise bands; bold: fails the rule.",
        "",
        "| Version | Length | " + " | ".join(BANDS) + " |",
        "|" + "---|" * (2 + len(BANDS)),
    ]
    for v in VARIANTS[1:]:
        for l in LENGTHS:
            row = []
            for c in BANDS:
                ok, o = cues[(v, l, c)]
                t = f"{o['F'][2]:+.2f} / {o['M'][2]:+.2f}" if o else "too few"
                row.append(t if ok else f"**{t}**")
            md.append(f"| {v} | {l} | " + " | ".join(row) + " |")

    md += [
        "",
        "## The rule",
        "",
        "| The app finds a band end | Left out | Measurements that fail |",
        "|---|---|---|",
    ]
    for k, (arm, bad) in rule.items():
        md.append(f"| {k} kHz | {arm or 'no estimate'} | {', '.join(bad) or 'none'} |")

    md += [
        "",
        "## What the app's check finds, and the result under the rule",
        "",
        "| Version | Length | Under 5 kHz | 5 to 8 kHz | Nothing | Could not check | Female: median shift | Male: median shift | Changes side | No estimate |",
        "|" + "---|" * 10,
    ]
    arm_for = lambda v: lambda p: {
        "under 5": rule["under 5"][0],
        "5 to 8": rule["5 to 8"][0],
    }.get(found(p, v), "all")
    ends = {}
    for v in VARIANTS:
        for l in LENGTHS:
            ps = by[l]
            k = {
                f: sum(found(p, v) == f for p in ps)
                for f in ("under 5", "5 to 8", "none", "not checked")
            }
            e = {
                g: group_cell([p for p in ps if p["label"] == g], v, arm_for(v))
                for g in "FM"
            }
            ends[f"{v}/{l}"] = {
                **judge(e),
                "found": {f: share(x, len(ps)) for f, x in k.items()},
            }
            n = sum(c["n"] for c in e.values())
            md.append(
                f"| {v} | {l} | "
                + " | ".join(share(x, len(ps)) for x in k.values())
                + f" | {fmt_push(e['F'])} | {fmt_push(e['M'])} | {share(sum(c['cross'] for c in e.values()), n) if n else '–'} | "
                f"{share(sum(c['lost'] for c in e.values()), len(ps))} |"
            )

    wide = {}
    md += [
        "",
        "## The shown range",
        "",
        "| Band end | Left out | Length | Factor | Holds, other half |",
        "|---|---|---|---|---|",
    ]
    for name, vs in (("under 5", UNDER5), ("5 to 8", TO8)):
        for a in ARMS:
            for l in LENGTHS:
                w = widen(by[l], vs, a)
                wide[f"{name}/{a}/{l}"] = w
                md.append(
                    f"| {name} kHz | {a} | {l} | "
                    + (f"{w[0]:.2f} | {100 * w[1]:.0f} % |" if w else "– | – |")
                )

    open(out_md, "w").write("\n".join(md) + "\n")
    json.dump(
        {
            "rule": rule,
            "passes": {"/".join(k): c["verdict"]["pass"] for k, c in cells.items()},
            "push": {
                "/".join(k): {g: c["groups"][g].get("push") for g in "FM"}
                for k, c in cells.items()
            },
            "end_to_end": {
                k: {"found": e["found"], "ok": e["ok"]} for k, e in ends.items()
            },
            "widen": wide,
        },
        open(out_json, "w"),
        indent=1,
    )


if __name__ == "__main__":
    main()
