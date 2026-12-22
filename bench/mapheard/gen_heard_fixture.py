"""Expected one-take ranges of synthetic recordings from the Python reference (map_heard.py), with many draws, for
app/src/lib/heard.test.ts. No speaker's cues are read: the inputs are random draws around the shipped model's class means.

  python3 bench/mapheard/gen_heard_fixture.py

Only cases whose 5th and 95th percentile are clear of a band step by MARGIN (in share of draws) are kept, so that the app's
sampling must land on the same band. Three kinds: "edge" (a percentile close to a step: too few draws miss it), "correlated"
(without the correlations between the cues' errors the range differs) and "less" (with less-certain draws kept it differs).
"""

import json
import math
from pathlib import Path

import numpy as np

import map_heard as H

OUT = H.REPO / "app" / "src" / "lib" / "heard_range.fixture.json"
DRAWS = 100_000
SEED = 20261223
MARGIN, NEAR = (
    0.017,
    0.028,
)  # 3.5 and 5.7 standard errors of the 5th percentile's share at the app's 2000 draws
WANT = {"edge": 24, "correlated": 8, "less": 8}


def recording(model, rng):
    """(cues in model units, variance of ln s) of one synthetic recording, between or a little beyond the class means."""
    m, f = (np.array(model["classes"]["mu"][k]) for k in (1, 0))
    u = rng.uniform(-0.3, 1.3)
    x = m + u * (f - m) + rng.standard_normal(len(m)) * rng.uniform(0.3, 1.6)
    values = np.array(model["standardisation"]["center"]) + x * np.array(
        model["standardisation"]["scale"]
    )
    if rng.uniform() < 0.2:
        values[rng.choice([4, 5, 6])] = math.nan  # f2n, ln_speak or vdisp missing
    return values, float(rng.uniform(0, 4e-4))


def shares(fit, thr, values, v, noise, keep_less=False):
    """(lo, hi) as map_heard.one_take_range, plus how far the two percentiles are from the nearest band step (share of the kept
    draws, scaled down when draws are left out: fewer kept draws sample worse)."""
    n = len(noise)
    _, band, less = H.score(fit, thr, values + noise, np.full(n, v))
    kept = band[(band >= 0) & (keep_less | ~less)]
    if not len(kept):
        return -1, -1, 0.0
    below = np.cumsum(np.bincount(kept, minlength=5))[:4] / len(kept)
    margin = min(np.abs(below - 0.05).min(), np.abs(below - 0.95).min())
    lo = int(np.percentile(kept, 5, method="lower"))
    return (
        lo,
        int(np.percentile(kept, 95, method="higher")),
        float(margin * math.sqrt(len(kept) / n)),
    )


def main():
    model = json.loads((H.REPO / "bench" / "m3" / "m3_model.json").read_text())
    fit, thr = H.shipped_model(H.REPO / "bench" / "m3" / "m3_model.json")
    cov = np.array(
        json.loads((H.REPO / "bench" / "map_dimensions_frozen.json").read_text())[
            "sigma_e"
        ]
    )
    full = H.take_noise(cov, fit.scale, 1, draws=DRAWS)[0]
    apart = H.take_noise(np.diag(np.diag(cov)), fit.scale, 1, draws=DRAWS)[0]
    rng = np.random.default_rng(SEED)
    cases = []
    want = dict(WANT)
    for tries in range(20_000):
        if not any(want.values()):
            break
        values, v = recording(model, rng)
        lo, hi, margin = shares(
            fit, thr, values, v, full[:4000]
        )  # a cheap screen before the full count
        if lo < 0 or margin < MARGIN / 2:
            continue
        lo, hi, margin = shares(fit, thr, values, v, full)
        if margin < MARGIN:
            continue
        kind = None
        for name, noise, keep in (("less", full, True), ("correlated", apart, False)):
            if want[name]:
                a, b, other = shares(fit, thr, values, v, noise[:40_000], keep)
                if (a, b) != (lo, hi) and other >= MARGIN:
                    kind = name
                    break
        if kind is None and want["edge"] and margin <= NEAR:
            kind = "edge"
        if kind is None:
            continue
        want[kind] -= 1
        cases.append(
            dict(
                kind=kind,
                values={
                    c: None if math.isnan(x) else round(float(x), 10)
                    for c, x in zip(fit.cues, values)
                },
                v_ln_s=v,
                lo=lo,
                hi=hi,
            )
        )
        print(len(cases), "after", tries + 1, "tries:", kind, lo, hi)
    assert not any(want.values()), want
    OUT.write_text(
        json.dumps(
            {
                "source": "bench/mapheard/gen_heard_fixture.py",
                "draws": DRAWS,
                "cases": cases,
            },
            separators=(",", ":"),
        )
        + "\n"
    )
    print("wrote", OUT, len(cases))


if __name__ == "__main__":
    main()
