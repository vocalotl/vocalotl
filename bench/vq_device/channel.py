"""How much each recording channel moves the weight and breathiness readings (docs/research/vq-device-diagnosis.md).

    python3 -I channel.py CUES.jsonl[.gz] [...] [--ref clean] [--measures h12,h24,h13,cpps,h12_lf,h12_tm] [--json OUT]

Speaker lines named `<take>~<condition>` (sim.py, daps_takes.py). Per condition, measure and sex: shift = condition minus the
reference condition of the same take; reported: takes, mean shift, SD of the shift, 95th percentile of |shift|, and the SD of
the shift divided by the between-take SD of the reference readings in that sex (the share of voice-to-voice spread a channel
adds; 1 = as large as the differences between voices). With --devices A,B,...: per take, the SD of the readings across those
conditions (the device-to-device spread), pooled as a root mean square. Prints Markdown, aggregates only."""

import argparse, gzip, json, math, os, statistics, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import measures  # noqa: E402


def lines(paths):
    for p in paths:
        op = gzip.open if p.endswith(".gz") else open
        with op(p, "rt", encoding="utf-8") as f:
            for l in f:
                d = json.loads(l)
                if d.get("kind") == "speaker":
                    yield d


def pct(v, q):
    v = sorted(v)
    if not v:
        return float("nan")
    k = q * (len(v) - 1)
    a = int(math.floor(k))
    return v[a] + (v[min(a + 1, len(v) - 1)] - v[a]) * (k - a)


def table(paths, ref, ms, devices=None):
    vals, sex = {}, {}
    for d in lines(paths):
        take, _, cond = d["speaker"].rpartition("~")
        sex[take] = (d.get("meta") or {}).get("sex", "?")
        for m in ms:
            v = measures.reading(d, m)
            if v is not None:
                vals.setdefault(m, {}).setdefault(cond, {})[take] = v
    out = {}
    for m in ms:
        conds = vals.get(m, {})
        r = conds.get(ref, {})
        for s in ("F", "M"):
            base = [v for t, v in r.items() if sex[t] == s]
            bsd = statistics.stdev(base) if len(base) > 2 else float("nan")
            for c in sorted(conds):
                if c == ref:
                    continue
                sh = [v - r[t] for t, v in conds[c].items() if t in r and sex[t] == s]
                if len(sh) < 3:
                    continue
                sd = statistics.stdev(sh)
                out.setdefault(m, []).append(
                    dict(
                        sex=s,
                        cond=c,
                        n=len(sh),
                        mean=statistics.mean(sh),
                        sd=sd,
                        p95=pct([abs(x) for x in sh], 0.95),
                        between_sd=bsd,
                        ratio=sd / bsd,
                    )
                )
            if devices:
                per = []
                for t in r:
                    if sex[t] != s:
                        continue
                    v = [conds[c][t] for c in devices if t in conds.get(c, {})]
                    if len(v) >= 2:
                        per.append(statistics.variance(v))
                if per:
                    out.setdefault(m + ":devices", []).append(
                        dict(
                            sex=s,
                            n=len(per),
                            rms_sd=math.sqrt(statistics.mean(per)),
                            between_sd=bsd,
                        )
                    )
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cues", nargs="+")
    ap.add_argument("--ref", default="clean")
    ap.add_argument("--measures", default="h12,h24,h13,cpps,h12_lf,h12_tm")
    ap.add_argument("--devices", default="")
    ap.add_argument("--json")
    a = ap.parse_args()
    ms = a.measures.split(",")
    res = table(a.cues, a.ref, ms, a.devices.split(",") if a.devices else None)
    for m in ms:
        print(f"\n#### {m} (dB), shift against {a.ref}\n")
        print(
            "| condition | sex | takes | mean shift | SD of shift | P95 abs shift | between-take SD (ref) | SD shift / between SD |"
        )
        print("|---|---|---|---|---|---|---|---|")
        for r in res.get(m, []):
            print(
                f"| {r['cond']} | {r['sex']} | {r['n']} | {r['mean']:+.2f} | {r['sd']:.2f} | {r['p95']:.2f} | {r['between_sd']:.2f} | {r['ratio']:.2f} |"
            )
        for r in res.get(m + ":devices", []):
            print(
                f"\nDevice-to-device spread ({r['sex']}, {r['n']} takes): RMS SD {r['rms_sd']:.2f} dB against between-take SD {r['between_sd']:.2f} dB"
            )
    if a.json:
        json.dump(res, open(a.json, "w"), indent=1)


if __name__ == "__main__":
    main()
