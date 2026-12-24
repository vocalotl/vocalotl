"""Positions and one-take ranges of synthetic recordings from the Python reference (map_heard.py), for
app/src/lib/heard.test.ts. No speaker's cues are read: the inputs are random draws around the shipped model's class means.

  python3 bench/mapheard/gen_heard_fixture.py

The takes are drawn with a port of the app's seeded generator (app/src/lib/heard.ts), so both compute on the same numbers
and have to agree closely. Kinds: "full" (all cues), "missing" (some cues unmeasured: the divisor changes), "past" (an end
beyond the drawn scale), and two where a shortcut would show: "correlated" (without the correlations between the cues'
errors an end moves) and "less" (the same with the less-certain draws kept).
"""

import json
import math

import numpy as np

import map_heard as H

OUT = H.REPO / "app" / "src" / "lib" / "heard_range.fixture.json"
DRAWS, APP_SEED = 2000, 20261222  # heard.ts DRAWS, SEED
SEED = 20261223  # of the synthetic recordings
MOVED = 0.1  # how far a shortcut has to move an end for its case to count
WANT = {"full": 10, "missing": 10, "past": 6, "correlated": 6, "less": 6}


def app_normals(seed, n):
    """heard.ts normals: mulberry32 and Box-Muller."""
    a = seed & 0xFFFFFFFF

    def imul(x, y):
        return (x * y) & 0xFFFFFFFF

    def uniform():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = imul(a ^ (a >> 15), a | 1)
        t ^= (t + imul(t ^ (t >> 7), t | 61)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296

    out = []
    for _ in range(0, n, 2):
        r = math.sqrt(-2 * math.log(1 - uniform()))
        t = 2 * math.pi * uniform()
        out += [r * math.cos(t), r * math.sin(t)]
    return np.array(out[:n])


def recording(model, rng):
    """(cues in model units, variance of ln s) of one synthetic recording, between or beyond the class means."""
    m, f = (np.array(model["classes"]["mu"][k]) for k in (1, 0))
    u = rng.uniform(-0.6, 1.6)
    x = m + u * (f - m) + rng.standard_normal(len(m)) * rng.uniform(0.3, 1.6)
    values = np.array(model["standardisation"]["center"]) + x * np.array(
        model["standardisation"]["scale"]
    )
    if rng.uniform() < 0.3:
        drop = [[4], [5], [6], [4, 6], [0, 1, 2], [0, 1, 2, 3]][rng.integers(6)]
        values[drop] = math.nan
    return values, float(rng.uniform(0, 4e-4))


def kept_less(fit, thr, values, v, noise):
    """The range with less-certain draws kept."""
    _, band, _, llr = H.score(fit, thr, values + noise, np.full(len(noise), v))
    typical = H.typical_llr(fit, values, v)
    return np.percentile(H.position(llr[band >= 0], typical), [5, 95])


def main():
    model = json.loads((H.REPO / "bench" / "m3" / "m3_model.json").read_text())
    fit, thr = H.shipped_model(H.REPO / "bench" / "m3" / "m3_model.json")
    cov = np.array(
        json.loads((H.REPO / "bench" / "map_dimensions_frozen.json").read_text())[
            "sigma_e"
        ]
    )
    z = app_normals(APP_SEED, DRAWS * len(fit.cues)).reshape(DRAWS, -1)
    full = z @ np.linalg.cholesky(cov).T * fit.scale
    apart = z @ np.sqrt(np.diag(np.diag(cov))) * fit.scale
    rng = np.random.default_rng(SEED)
    cases = []
    want = dict(WANT)

    def moved(a, b):
        return max(abs(a[0] - b[0]), abs(a[1] - b[1])) > MOVED

    for _ in range(20_000):
        if not any(want.values()):
            break
        values, v = recording(model, rng)
        _, band, less, llr = H.score(fit, thr, values[None], np.array([v]))
        if band[0] < 0 or less[0]:
            continue
        span = H.one_take_range(fit, thr, values, v, full)
        if span is None:
            continue
        kind = None
        if want["less"] and moved(span, kept_less(fit, thr, values, v, full)):
            kind = "less"
        elif want["correlated"] and moved(
            span, H.one_take_range(fit, thr, values, v, apart)
        ):
            kind = "correlated"
        elif want["past"] and (span[0] < -1.6 or span[1] > 1.6):
            kind = "past"
        elif want["missing"] and np.isnan(values).any():
            kind = "missing"
        elif want["full"] and not np.isnan(values).any():
            kind = "full"
        if kind is None:
            continue
        want[kind] -= 1
        lo, hi = span[:2]
        at = H.position(llr[0], H.typical_llr(fit, values, v))
        cases.append(
            dict(
                kind=kind,
                values={
                    c: None if math.isnan(x) else round(float(x), 10)
                    for c, x in zip(fit.cues, values)
                },
                v_ln_s=v,
                at=round(float(at), 8),
                lo=round(lo, 8),
                hi=round(hi, 8),
            )
        )
    assert not any(want.values()), want
    OUT.write_text(
        json.dumps(
            {
                "source": "bench/mapheard/gen_heard_fixture.py",
                "cases": cases,
            },
            separators=(",", ":"),
        )
        + "\n"
    )
    print("wrote", OUT, len(cases))


if __name__ == "__main__":
    main()
