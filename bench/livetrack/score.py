"""Scores live_eval output against the takes' truth (docs/research/prereg-live-passage-tracking.md).
usage: python3 -I score.py TRUTH.json LIVE.tsv OUT.json [--cost-p95-ms X]   (rows of takes not in TRUTH are skipped: score a subset by
passing a subset of the truth)
Per config and condition: (1a) sentence-correct time on faithful + pauses, (1b) on skip + false start + go back; (2) delay p95 of in-order
readings (+ the computation p95 when given); (3) recovery p95 and share recovered after a skip or going back; (4) spurious episodes per
take on faithful + pauses; (5) agreement with the offline alignment on faithful + pauses; (7) word-correct time on faithful + pauses;
(8) sentence-correct time per text on faithful readings. Writes everything to OUT.json and prints a table."""

import json, sys
from collections import defaultdict

import numpy as np

TH = dict(
    c1a=0.95, c1b=0.90, c2=1.0, c3=3.0, c3rec=0.95, c4=0.2, c5=0.97, c7=0.90, c8=0.90
)
A = ("faithful", "pauses")
B = ("skip", "false_start", "go_back")


def unrle(s, n=None, fill=-9):
    v = []
    if s:
        for p in s.split(","):
            a, b = p.rsplit(":", 1)
            v += [int(a)] * int(b)
    if n is not None:
        v = (v + [fill] * n)[:n]
    return np.array(v, dtype=np.int64)


def truth_frames(t, na):
    """Per 10 ms frame: acceptable sentences (two columns, equal when one), previous reading's sentence, reading index or -1,
    acceptable words (lo, hi), frames since the reading started."""
    R = t["readings"]
    c = np.arange(na) * 160 + 80
    acc = np.zeros((na, 2), dtype=np.int64)
    prev = np.full(na, -9, dtype=np.int64)
    rid = np.full(na, -1, dtype=np.int64)
    wlo = np.full(na, -9, dtype=np.int64)
    whi = np.full(na, -9, dtype=np.int64)
    since = np.full(na, 10**9, dtype=np.int64)
    acc[:] = R[0]["s"]
    for q, r in enumerate(R):
        m = (c >= r["a"]) & (c < r["b"])
        acc[m] = r["s"]
        rid[m] = q
        prev[m] = R[q - 1]["s"] if q > 0 else r["s"]
        since[m] = (c[m] - r["a"]) // 160
        ws = r["words"]
        for k, (w, a, b) in enumerate(ws):
            mw = (c >= a) & (c < b)
            wlo[mw], whi[mw] = w - 1, w + 1
            if k + 1 < len(ws):
                mg = (c >= b) & (c < ws[k + 1][1])
                wlo[mg], whi[mg] = w, ws[k + 1][0]
        nxt = R[q + 1]["a"] if q + 1 < len(R) else 10**12
        mg = (c >= r["b"]) & (c < nxt)
        acc[mg, 0] = r["s"]
        acc[mg, 1] = R[q + 1]["s"] if q + 1 < len(R) else r["s"]
        prev[mg] = r["s"]
    return acc, prev, rid, wlo, whi, since


def main():
    truth = json.load(open(sys.argv[1]))
    rows = [l.rstrip("\n").split("\t") for l in open(sys.argv[2]) if l.strip()]
    cost = (
        float(sys.argv[sys.argv.index("--cost-p95-ms") + 1]) / 1000
        if "--cost-p95-ms" in sys.argv
        else 0.0
    )
    off = {r[0]: unrle(r[5]) for r in rows if r[1] == "OFF"}
    agg = defaultdict(lambda: defaultdict(list))
    cache = {}
    for tid, cfg, na, ds, dw, dec in rows:
        if cfg == "OFF" or tid not in truth:
            continue
        spk, text, sc, cond = tid.split("|")
        na = int(na)
        t = truth[tid]
        d = unrle(ds, na)
        w = unrle(dw, na)
        if (tid, na) not in cache:
            # a reading is its speech: from its first word's start to its last word's end (the sentence files keep some silence)
            for r in t["readings"]:
                r["a"], r["b"] = r["words"][0][1], r["words"][-1][2]
            cache.clear()
            cache[(tid, na)] = truth_frames(t, na)
        acc, prev, rid, wlo, whi, since = cache[(tid, na)]
        R = t["readings"]
        f0, f1 = R[0]["a"] // 160, R[-1]["b"] // 160
        reg = slice(f0, f1)
        ok = (
            (d == acc[:, 0]) | (d == acc[:, 1]) | ((d == prev) & (since < 100))
        )  # amended: the delay criterion 2 allows
        g = agg[(cfg, cond)]
        grp = "A" if sc in A else "B"
        g[f"ok_{grp}"].append((int(ok[reg].sum()), f1 - f0))
        if sc == "faithful":
            g[f"ok_text_{text}"].append((int(ok[reg].sum()), f1 - f0))
        for r in R:
            if r["follows"] not in ("order", "skip", "back"):
                continue
            o, e = r["a"] // 160, max(r["a"] // 160 + 1, r["b"] // 160)
            hit = np.nonzero(d[o:e] == r["s"])[0]
            dl = (hit[0] if len(hit) else e - o) * 0.01
            g["delay" if r["follows"] == "order" else "recov"].append(
                (dl, bool(len(hit)))
            )
        if grp == "A":
            # spurious: wrong and not the sentence just read (the lag is criterion 2)
            bad = (~ok) & (d != prev)
            bad[:f0] = False
            bad[f1:] = False
            ep = int(np.sum(bad[1:] & ~bad[:-1]) + bad[0])
            g["episodes"].append(ep)
            sp = rid >= 0
            if tid in off:
                o = off[tid]
                dd = unrle(dec)
                idx = np.nonzero(sp)[0] - 1
                idx = idx[(idx >= 0) & (idx < min(len(o), len(dd)))]
                g["agree"].append((int(np.sum(o[idx] == dd[idx])), len(idx)))
            wok = (w >= wlo) & (w <= whi) & sp
            g["word"].append((int(wok.sum()), int(sp.sum())))
    res = {}
    for (cfg, cond), g in sorted(agg.items()):
        frac = lambda k: (
            sum(a for a, _ in g[k]) / max(1, sum(b for _, b in g[k]))
        ) if g[k] else None
        dl = [x for x, _ in g["delay"]]
        rc = [x for x, _ in g["recov"]]
        r = dict(
            c1a=frac("ok_A"),
            c1b=frac("ok_B"),
            c2=(float(np.percentile(dl, 95)) + cost) if dl else None,
            c2_median=float(np.median(dl)) if dl else None,
            n_delay=len(dl),
            c3=float(np.percentile(rc, 95)) if rc else None,
            c3rec=(sum(h for _, h in g["recov"]) / len(rc)) if rc else None,
            n_recov=len(rc),
            c4=(sum(g["episodes"]) / len(g["episodes"])) if g["episodes"] else None,
            c5=frac("agree"),
            c7=frac("word"),
            texts={k[8:]: frac(k) for k in g if k.startswith("ok_text_")},
            n_takes=len(g["word"]) + 0,
        )
        res.setdefault(cfg, {})[cond] = r
    for cfg, cs in res.items():
        for cond, r in cs.items():
            p = {}
            for k in ("c1a", "c1b", "c5", "c7"):
                if r[k] is not None:
                    p[k] = bool(r[k] >= TH[k])
            for k in ("c2", "c3", "c4"):
                if r[k] is not None:
                    p[k] = bool(r[k] <= TH[k])
            if r["c3rec"] is not None:
                p["c3rec"] = bool(r["c3rec"] >= TH["c3rec"])
            if r["texts"]:
                p["c8"] = bool(all(v >= TH["c8"] for v in r["texts"].values()))
            r["pass"] = p
            r["n_pass_1_5"] = sum(
                p.get(k, False) for k in ("c1a", "c1b", "c2", "c3", "c3rec", "c4", "c5")
            )
    json.dump(
        dict(thresholds=TH, cost_p95_added_s=cost, results=res),
        open(sys.argv[3], "w"),
        indent=1,
    )
    f = lambda v, d=3: "-" if v is None else (
        f"{v:.{d}f}" if isinstance(v, float) else str(v)
    )
    print(
        "config | cond | 1a | 1b | 2 p95 s | 3 p95 s | 3 rec | 4 ep/take | 5 | 7 words | 8 texts | pass 1-5"
    )
    for cfg, cs in res.items():
        for cond, r in cs.items():
            print(
                " | ".join(
                    [
                        cfg,
                        cond,
                        f(r["c1a"]),
                        f(r["c1b"]),
                        f(r["c2"], 2),
                        f(r["c3"], 2),
                        f(r["c3rec"]),
                        f(r["c4"], 2),
                        f(r["c5"]),
                        f(r["c7"]),
                        " ".join(f"{k}={v:.3f}" for k, v in r["texts"].items()),
                        f"{r['n_pass_1_5']}/7",
                    ]
                )
            )


if __name__ == "__main__":
    main()
