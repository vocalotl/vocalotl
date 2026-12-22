"""Frozen settings from the explore score (docs/research/prereg-live-passage-tracking.md, procedure 1).
usage: python3 -I select.py score_explore.json RUN_ID [CANDIDATES] > frozen.json   (CANDIDATES: comma separated, default C1,C2)
Per candidate: the grid point passing the most of criteria 1-5 over both conditions; ties: higher mean of the four sentence-correct values
(1a, 1b x clean, phone); then lower cost (C1: longer R; C2: equal cost); round 2 (C3) then: fewer spurious episodes per take (mean of the
two conditions), shorter lag L, then the configuration text."""

import json, sys

res = json.load(open(sys.argv[1]))["results"]
K = ("c1a", "c1b", "c2", "c3", "c3rec", "c4", "c5")


def key(cfg):
    cs = res[cfg]
    npass = sum(cs[c]["pass"].get(k, False) for c in ("clean", "phone") for k in K)
    sc = sum(cs[c][k] for c in ("clean", "phone") for k in ("c1a", "c1b")) / 4
    r = float(cfg.split("R=")[1].split()[0]) if cfg.startswith("C1") else 0.0
    if cfg.startswith("C3"):
        ep = sum(cs[c]["c4"] for c in ("clean", "phone")) / 2
        lag = int(cfg.split("L=")[1].split()[0])
        return (npass, sc, r, -ep, -lag, [-ord(ch) for ch in cfg])
    return (npass, sc, r)


out = {
    "rule": " ".join(__doc__.split("\n")[2:]).strip(),
    "explore_run": sys.argv[2],
    "configs": {},
    "explore": {},
}
for cand in sys.argv[3].split(",") if len(sys.argv) > 3 else ("C1", "C2"):
    cfgs = sorted((c for c in res if c.startswith(cand)), key=key, reverse=True)
    best = cfgs[0]
    out["configs"][cand] = best
    out["explore"][cand] = {
        "passes_of_14": key(best)[0],
        "mean_sentence_correct": round(key(best)[1], 4),
        "runner_up": cfgs[1],
        "runner_up_passes": key(cfgs[1])[0],
        "runner_up_mean": round(key(cfgs[1])[1], 4),
    }
print(json.dumps(out, indent=1))
