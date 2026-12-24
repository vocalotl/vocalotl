"""Scoring of part 2: Heard as on noisy recordings and on recordings with few vowels (docs/research/prereg-band-heard-2.md).

    python3 -I score2.py OUT.md OUT.json ROWS.jsonl [ROWS.jsonl ...]        # rows of measure.mjs on noisy.py

Limits, sets and criteria are those of score.py. Only pooled figures leave this script."""

import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score as S  # noqa: E402

KINDS = ("white", "pink", "talk")
LEVELS = (12, 15, 18)
RANGES = {"11 to 15 dB": (11, 15, 13), "15 to 20 dB": (15, 20, 17.5)}
COUNTS = {"10 to 19 vowels": (10, 20), "under 10 vowels": (1, 10)}
NOISE = [f"{k}, {r}" for k in KINDS for r in RANGES]
WITHOUT_RESONANCE = [a for a in S.ARMS if "ln_s" in S.LEFT_OUT[a]]


def rejected(r, why):
    """The app takes the recording, and its page leaves resonance out for this reason."""
    return not r["fatal"] and r["excluded"].get("scale") == why


def usable(r):
    return not r["fatal"] and "at" in r["arms"]["all"]


def people(rows):
    """{class: {length: [person]}}; a person holds the reference as "full" and one version per cell the app rejects."""
    by, label = {}, S.labels()
    for r in rows:
        by.setdefault((r["corpus"], r["speaker"]), {}).setdefault(r["length"], {})[
            r["variant"]
        ] = r
    order = sorted(by)
    S.np.random.default_rng(S.SEED).shuffle(order)
    out = {"noise": {n: [] for n in S.LENGTHS}, "few": {"any": []}}
    for i, key in enumerate(map(tuple, order)):
        takes = by[key]
        base = {
            "label": label[(S.CORPUS[key[0]], key[1])],
            "private": key[0] == "cv",
            "half": i % 2,
        }
        for length in S.LENGTHS:
            v = takes.get(length)
            if not v or not usable(v["full"]) or v["full"]["snr"] is None:
                continue
            if v["full"]["snr"] < 20 or v["full"]["excluded"].get("scale") == "band":
                continue
            p = {**base, "full": v["full"]}
            for kind in KINDS:
                for name, (lo, hi, mid) in RANGES.items():
                    fit = [
                        v[f"{kind} {db}"]
                        for db in LEVELS
                        if rejected(v[f"{kind} {db}"], "noise")
                        and lo <= v[f"{kind} {db}"]["snr"] < hi
                    ]
                    if fit:
                        p[f"{kind}, {name}"] = min(
                            fit, key=lambda r: abs(r["snr"] - mid)
                        )
            out["noise"][length].append(p)
        ref = takes.get("long", {}).get("full")
        if not ref or not usable(ref) or ref["excluded"].get("scale"):
            continue
        p = {**base, "full": ref}
        for name, (lo, hi) in COUNTS.items():
            for length in ("short", "8s", "5s"):  # the longest that falls in the range
                r = takes.get(length, {}).get("full")
                if r and rejected(r, "few-vowels") and lo <= r["vowels"] < hi:
                    p[name] = r
                    break
        out["few"]["any"].append(p)
    return out


def decide(cells, cues, arms):
    """(the first set that passes everywhere, or None; whether a set failed only for want of people)"""
    failing = {c for (_, _, c), (ok, _) in cues.items() if not ok}
    short = False
    for arm in arms:
        if failing - S.LEFT_OUT[arm]:
            continue
        v = [c["verdict"] for (_, _, a), c in cells.items() if a == arm]
        if all(x["pass"] for x in v):
            return arm, short
        short |= all(x["pass"] or not x["judged"] for x in v)
    return None, short


def main():
    out_md, out_json, files = sys.argv[1], sys.argv[2], sys.argv[3:]
    ps = people([json.loads(l) for f in files for l in open(f) if l.strip()])
    md, js, told = [], {}, 0
    for cls, title, variants in (
        ("noise", "Too noisy (11 to 20 dB)", NOISE),
        ("few", "Few vowels (under 20)", list(COUNTS)),
    ):
        cells, cues = {}, {}
        md += [
            f"## {title}",
            "",
            "| Version | Length | Female | Male | Left out | Female: median shift | Female: inside | Male: median shift | Male: inside | Changes side | Mixed voices: inside | Passes |",
            "|" + "---|" * 12,
        ]
        wide = []
        for length, group in ps[cls].items():
            for v in variants:
                here = [p for p in group if v in p]
                for c in S.BANDS:
                    cues[(v, length, c)] = S.cue_ok(here, v, c)
                for a in S.ARMS:
                    c = cells[(v, length, a)] = S.cell(here, v, a)
                    F, M, X = c["groups"]["F"], c["groups"]["M"], c["mixed"]
                    ok = c["verdict"]
                    told += S.told_by_verdict(c)
                    tens = lambda q: S.P.tens(
                        q["n"] - q["private"]["n"], q["private"]["n"]
                    )
                    ins = lambda q: S.of([q], "outside", but=True)
                    md.append(
                        f"| {v} | {length} | {tens(F)} | {tens(M)} | {a} | {S.fmt_push(F)} | {ins(F)} | "
                        f"{S.fmt_push(M)} | {ins(M)} | {S.of([F, M], 'cross')} | "
                        f"{ins(X) if X['n'] >= S.MIXED_MIN else 'too few'} | "
                        f"{'yes' if ok['pass'] else 'no' if ok['judged'] else 'too few'} |"
                    )
            for a in S.ARMS:
                w = S.widen(
                    [{**{v: BLANK for v in variants}, **p} for p in group], variants, a
                )
                wide.append(
                    f"| {a} | {length} | "
                    + (f"{w[0]:.2f} | {100 * w[1]:.0f} % |" if w else "– | – |")
                )
        md += [
            "",
            "Each measurement on its own: median push, female / male, in noise bands; bold: fails.",
            "",
            "| Version | Length | " + " | ".join(S.BANDS) + " |",
            "|" + "---|" * (2 + len(S.BANDS)),
        ]
        for length in ps[cls]:
            for v in variants:
                row = []
                for c in S.BANDS:
                    ok, o = cues[(v, length, c)]
                    t = f"{o['F'][2]:+.2f} / {o['M'][2]:+.2f}" if o else "too few"
                    row.append(t if ok else f"**{t}**")
                md.append(f"| {v} | {length} | " + " | ".join(row) + " |")
        md += [
            "",
            "| Left out | Length | Range factor | Holds, other half |",
            "|---|---|---|---|",
            *wide,
            "",
        ]
        first, short1 = decide(cells, cues, S.ARMS)
        none_s, short2 = decide(cells, cues, WITHOUT_RESONANCE)
        say = lambda arm, short: arm or (
            "not settled: too few people" if short else "no estimate"
        )
        md += [
            f"First set that passes: **{say(first, short1)}**. First one without resonance: **{say(none_s, short2)}**.",
            "",
        ]
        js[cls] = {
            "first": say(first, short1),
            "without_resonance": say(none_s, short2),
            "failing": sorted({c for (_, _, c), (ok, _) in cues.items() if not ok}),
            "passes": {"/".join(k): c["verdict"]["pass"] for k, c in cells.items()},
        }
    print("verdicts that say more than under 10:", told)
    with open(out_md, "w") as f:
        f.write("\n".join(md))
    with open(out_json, "w") as f:
        json.dump(js, f, indent=1)


# stands for a version a person does not have
BLANK = {"fatal": "absent"}

if __name__ == "__main__":
    main()
