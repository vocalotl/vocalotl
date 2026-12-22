"""Common Voice dev sessions: the registered ICC criterion of docs/research/prereg-voice-quality-comparison.md for the weight
candidates of docs/research/prereg-vq-device.md, and the diagnosis of what moves the reading between sessions.

    python3 -I cv_icc.py --phase explore|all [--measures h12,h12_lf,...] [--k 1] [--json OUT] sessions_dev_*_frames.jsonl

Inputs: the private per-session files with weight frames (release cv-sessions of vocalotl/vocalotl-data); keep them outside
the checkout. Files whose name contains 'locked' are refused. Speakers: the hash split of the original registration
(voice_quality_compare.split_speakers); `--phase explore` uses its explore 20% only; `all` uses every dev speaker (diagnosis
only, never a pass/fail result: the confirm 80% was scored once for the original measures). `--k K`: the projected ICC of a
mean of K sessions, not an observed one: the Spearman-Brown projection from the single-session variance components (k0 as
registered), with the speaker bootstrap. It assumes independent session errors of equal variance; Common Voice sessions are
gaps in clip numbers, not guaranteed separate days, so it can over-state what K takes on separate days give.
Prints aggregates only (counts, ICC, SD, SDC, intervals); no speaker id or per-speaker value."""

import argparse, json, math, os, sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, ".."))
import measures  # noqa: E402
import voice_quality_compare as vqc  # noqa: E402


def session_value(j, m):
    if j.get("status") != "ok" or not j.get("complete"):
        return None
    if m != "cpps" and not vqc.fin(
        ((j.get("dsp") or {}).get("f0") or {}).get("median_hz")
    ):
        return None
    return measures.reading(j, m)


def table(spk, ids, m):
    """As vqc.speaker_table: per speaker the up to 3 largest usable sessions, in session order: (value, f0_st, rate, idx, rank)."""
    rows = {}
    for k in ids:
        cand = []
        for idx, j in enumerate(spk[k]["sessions"]):
            v = session_value(j, m)
            if v is not None:
                cand.append(
                    (
                        -(j.get("n_clips_table") or 0),
                        idx,
                        v,
                        vqc.f0_st(j),
                        vqc.rate_key(j),
                    )
                )
        cand.sort(key=lambda c: (c[0], c[1]))
        top = [(c, r) for r, c in enumerate(cand[: vqc.MAX_SESSIONS])]
        top.sort(key=lambda t: t[0][1])
        if len(top) >= 2:
            rows[k] = [(c[2], c[3], c[4], c[1], r) for c, r in top]
    return rows


def icc_k(groups, k):
    icc, sb, sw = vqc.anova([np.array(g) for g in groups])
    if k == 1:
        return icc
    return sb**2 / (sb**2 + sw**2 / k) if sb > 0 else float("nan")


def analyse(rows, rng, k):
    out = vqc.analyse_sex(rows, rng)
    if k > 1 and "icc" in out:
        groups = [[s[0] for s in r] for r in rows]
        out["icc"] = icc_k(groups, k)
        out["icc_ci"] = vqc.boot_ci(lambda g: icc_k(g, k), groups, rng)
        # SDC of a mean of k sessions against the range of speaker means
        out["sdc"] = out["sdc"] / math.sqrt(k)
        out["sdc_over_range"] = out["sdc"] / out["range_p1090"]
    return out


def diagnose(spk, ids, m):
    """Between-session differences d (two largest sessions) split by what changed between them; RMS of d / sqrt(2) = within SD."""
    rows = table(spk, ids, m)
    cells = {}
    for k, r in rows.items():
        top2 = sorted((x for x in r if x[4] < 2), key=lambda x: x[3])
        a, b = top2
        d = b[0] - a[0]
        sex = spk[k]["sex"]
        keys = ["all", "rate change" if a[2] != b[2] else "same rate"]
        if a[1] is not None and b[1] is not None:
            keys.append("|dF0| >= 1 st" if abs(b[1] - a[1]) >= 1 else "|dF0| < 1 st")
            f = 100 * 2 ** (((a[1] + b[1]) / 2) / 12)
            keys.append(
                "F0 < 110 Hz"
                if f < 110
                else ("F0 110-150 Hz" if f < 150 else "F0 >= 150 Hz")
            )
        for key in keys:
            cells.setdefault((sex, key), []).append(d)
    return {
        f"{s}|{key}": (len(v), math.sqrt(float(np.mean(np.square(v))) / 2))
        for (s, key), v in sorted(cells.items())
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--phase", choices=["explore", "all"], required=True)
    ap.add_argument("--measures", default="h12,h12_lf,h12_tm,cpps")
    ap.add_argument("--k", type=int, default=1)
    ap.add_argument("--json")
    ap.add_argument("files", nargs="+")
    a = ap.parse_args()
    spk = vqc.load(a.files)
    split = vqc.split_speakers(spk)
    res = {}
    for m in a.measures.split(","):
        for sex in ("F", "M"):
            ids = [
                s
                for s, v in spk.items()
                if v["sex"] == sex and (a.phase == "all" or split[s] == "explore")
            ]
            rows = list(table(spk, ids, m).values())
            r = analyse(rows, np.random.default_rng(vqc.SEED), a.k)
            verdict, why = vqc.passes(r) if "icc" in r else ("not scorable", [])
            r["verdict"], r["why"] = verdict, why
            r["diagnosis"] = {
                k: v
                for k, v in diagnose(spk, ids, m).items()
                if k.startswith(sex + "|")
            }
            res[f"{m}|{sex}"] = r
            print(
                f"{m} {sex} k={a.k}: n {r['n']}, ICC {r.get('icc', float('nan')):.2f} "
                f"[{r.get('icc_ci', (float('nan'),) * 2)[0]:.2f}, {r.get('icc_ci', (float('nan'),) * 2)[1]:.2f}], "
                f"between {r.get('sd_between', float('nan')):.2f}, within {r.get('sd_within', float('nan')):.2f}, "
                f"SDC {r.get('sdc', float('nan')):.2f}, SDC/range {r.get('sdc_over_range', float('nan')):.2f}: {verdict} {'; '.join(why)}"
            )
            for key, (n, w) in r["diagnosis"].items():
                print(f"    {key.split('|', 1)[1]}: pairs {n}, within SD {w:.2f}")
    if a.json:
        json.dump(res, open(a.json, "w"), indent=1, default=float)


if __name__ == "__main__":
    main()
