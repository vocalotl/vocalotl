"""Heard-as result of every map voice from a model that was not fitted on it (docs/research/map-heard-oof.md).

  python3 bench/mapheard/map_heard.py --cv-table PRIVATE.jsonl [--out data/heard/map_heard.v1.json]

Five refits of the frozen M3 core model (bench/m3, same config and code), each without one dev fold; each LibriSpeech / VCTK map
voice is scored by the refit that did not see its fold, as app/src/lib/m3.ts scores a user: unknown device (offset 0 plus tau2),
missing cues marginalised, less certain when atypical for both classes. Each result is a position on the scale of
docs/design/heard-range-2.md: the log-likelihood ratio over the ratio a typical voice of that side gets with the same cues
measured (0: both sides fit equally; -1 and 1: typical voices). The one-take range adds one session's cross-session error
(Sigma_e, frozen in bench/map_dimensions_frozen.json) to the pooled cues. Dev folds only (bench/m3/data.load_rows, locked=False).
Prints pooled tables; writes the out-of-fold per-voice file (LibriSpeech and VCTK only, both CC BY 4.0). Common Voice speakers
enter the refits as they do the shipped fit and are never scored or written.
"""

import argparse
import json
import math
import sys
import tempfile
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.stats import chi2

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(REPO / "bench"))
sys.path.insert(0, str(REPO / "bench" / "m3"))
sys.path.insert(0, str(REPO / "bench" / "real"))

import lists  # noqa: E402
from export_app import BANDS, MIN_CORE_CUES  # noqa: E402
from m3 import data, features  # noqa: E402
from m3.model import F, M, Fit, class_loglik, fit_model  # noqa: E402

VERSION = "v3"
MAP_CORPORA = ("librispeech", "vctk")
ALL_CORPORA = (*MAP_CORPORA, "commonvoice")
DRAWS = 400
SEED = 20261222
BAND_NAMES = [
    "Masculine",
    "Leans masculine",
    "Either way",
    "Leans feminine",
    "Feminine",
]


def user_cues(row, cfg):
    """(cue values in model units, variance of ln s) as m3.ts cueVector: an unusable ln s interval makes ln s missing. Cues the
    project blanks for this voice (band-limited /s/, data/validation) are missing too."""
    c = row["cues"]
    num = features._num
    min_frames = cfg["min_uncensored_voiced_s"] / cfg["f0_frame_hop_s"]
    f0ok = num(c.get("f0g_uncensored_frames")) >= min_frames

    def f0(key):
        return num(c.get(key)) if f0ok else math.nan

    v = features.measurement_var_ln_s(c.get("scale"), c.get("scale_ci95"))
    ln_s = features._ln(c.get("scale"))
    s_ok = math.isfinite(ln_s) and math.isfinite(v)
    blank = row.get("_blanks", set())
    values = [
        f0("f0g_median_st_re100"),
        f0("f0g_p90_st_re100"),
        f0("f0g_sd_st"),
        ln_s if s_ok else math.nan,
        num(c.get("f2_norm_median")),
        math.nan
        if "s_peak_hz_median" in blank
        else features._ln(c.get("s_peak_hz_median")),
        num(c.get("vowel_dispersion")),
    ]
    return np.array(values), v if s_ok else 0.0


def score(fit, thr, values, v_ln_s):
    """Arrays over rows of `values` (n, 7): p(F), band (-1 = unusable), less certain, log-likelihood ratio (F over M)."""
    df = pd.DataFrame(values, columns=fit.cues)
    df["v_ln_s"] = v_ln_s
    df["corpus"] = "app"  # in no fit: offset 0 and tau2, as the app
    ll, maha, nobs = class_loglik(fit, df)
    p = 1 / (1 + np.exp(np.clip(ll[:, M] - ll[:, F], -700, 700)))
    dof = np.maximum(nobs, 1)
    less = (chi2.sf(maha[:, F], dof) < thr[F]) & (chi2.sf(maha[:, M], dof) < thr[M])
    band = np.searchsorted(BANDS, p, side="right")
    return p, np.where(nobs >= MIN_CORE_CUES, band, -1), less, ll[:, F] - ll[:, M]


def typical_llr(fit, values, v_ln_s):
    """(F, M): the expected |log-likelihood ratio| of a typical voice of each class, with the cues `values` has (7,) and this
    ln s variance: the Kullback-Leibler divergence of its Gaussian from the other's."""
    obs = np.flatnonzero(np.isfinite(values))
    extra = fit.tau2 * fit.effect_mask
    extra[fit.cues.index("ln_s")] += v_ln_s / fit.scale[fit.cues.index("ln_s")] ** 2
    cov = [fit.sigma[k][np.ix_(obs, obs)] + np.diag(extra[obs]) for k in (F, M)]
    out = []
    for k, o in ((F, M), (M, F)):
        d = fit.mu[k][obs] - fit.mu[o][obs]
        kl = np.trace(np.linalg.solve(cov[o], cov[k])) + d @ np.linalg.solve(cov[o], d)
        logdet = np.linalg.slogdet(cov[o])[1] - np.linalg.slogdet(cov[k])[1]
        out.append(0.5 * float(kl - len(obs) + logdet))
    return out[0], out[1]


def position(llr, typical):
    return llr / np.where(llr >= 0, typical[0], typical[1])


def one_take_range(fit, thr, values, v_ln_s, noise):
    """5th and 95th percentile position over the draws (values + noise), less-certain and unusable draws left out; None if none."""
    n = len(noise)
    _, band, less, llr = score(fit, thr, values + noise, np.full(n, v_ln_s))
    kept = llr[(band >= 0) & ~less]
    if not len(kept):
        return None
    lo, hi = np.percentile(position(kept, typical_llr(fit, values, v_ln_s)), [5, 95])
    return float(lo), float(hi)


def take_noise(sigma_e, scale, n_voices, draws=DRAWS, seed=SEED):
    """(n_voices, draws, 7) session errors in cue units. Sigma_e is in z units of the shipped model, whose scale is `scale`."""
    cov = np.asarray(sigma_e) * np.outer(scale, scale)
    rng = np.random.default_rng(seed)
    return (
        rng.standard_normal((n_voices, draws, len(scale))) @ np.linalg.cholesky(cov).T
    )


def shipped_model(path):
    """(Fit, thresholds) of the app's model file."""
    m = json.loads(Path(path).read_text())
    sd = np.array(m["classes"]["sigma"])
    tau2 = np.array(m["new_device_extra_var"])
    fit = Fit(
        np.array(m["classes"]["mu"]),
        sd,
        np.zeros((0, len(tau2))),
        tau2,
        np.array(m["standardisation"]["center"]),
        np.array(m["standardisation"]["scale"]),
        [],
        m["cues"],
        np.ones(len(tau2), dtype=bool),
    )
    t = m["typicality"]["thresholds"]
    return fit, (t["F"], t["M"])


def load_dev(paths, cv_table=None, corpora=ALL_CORPORA):
    """Dev-fold rows; all three corpora are the shipped model's training set. Common Voice rows need the table with the ids of the
    split files (cv_table, or the loader's name in the cues folder): the public table has other ids and cannot be joined."""
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(paths.cues)
        for c in corpora:
            name = "%s.speakers.%s.jsonl" % (c, VERSION)
            table = Path(cv_table) if cv_table and c == "commonvoice" else src / name
            if not table.exists():
                raise FileNotFoundError(
                    "%s: %s needs a private table (--cv-table, data/cues/README.md)"
                    % (table, c)
                    if c == "commonvoice"
                    else str(table)
                )
            (Path(tmp) / name).symlink_to(table.resolve())
        p = data.Paths(repo=paths.repo, m3_dir=paths.m3)
        p.cues = tmp
        return data.load_rows(VERSION, corpora=corpora, locked=False, paths=p)


def map_voices(rows):
    """The rows the map shows (app/scripts/prepare-data.mjs), in its order."""
    finite = features._num
    return [
        r
        for corpus in MAP_CORPORA
        for r in rows
        if r["corpus"] == corpus
        and math.isfinite(finite(r["cues"].get("f0g_median_hz")))
        and math.isfinite(finite(r["cues"].get("scale")))
    ]


def run(paths, cfg, model_json, sigma_e_json, draws=DRAWS, log=print, cv_table=None):
    """(voices, refits): per voice the in-sample (shipped model) and out-of-fold results."""
    rows = load_dev(paths, cv_table)
    df = features.build_features(rows, cfg)
    folds = df["fold"].to_numpy()
    voices = map_voices(rows)
    cues = [user_cues(r, cfg) for r in voices]
    X = np.array([c[0] for c in cues])
    V = np.array([c[1] for c in cues])
    shipped = shipped_model(model_json)
    sigma_e = json.loads(Path(sigma_e_json).read_text())["sigma_e"]
    noise = take_noise(sigma_e, shipped[0].scale, len(voices), draws)
    refits = {}
    for k in sorted(set(folds)):
        log("refit without fold %s: %d speakers" % (k, (folds != k).sum()))
        model = fit_model(df[folds != k], cfg, intervals=False)
        refits[k] = (model.fit, model.thr)
    out = [
        dict(
            key="%s/%s" % (r["corpus"], r["speaker"]),
            corpus=r["corpus"],
            label=r["meta"]["sex"],
            fold=r["_fold"],
        )
        for r in voices
    ]
    split = data.read_splits(paths, MAP_CORPORA)
    for o, r in zip(out, voices):
        o["label"] = split[(r["corpus"], str(r["speaker"]))]["label"]
    models = [("in", None)] + [("oof", k) for k in refits]
    for name, k in models:
        fit, thr = shipped if k is None else refits[k]
        idx = np.array([i for i, o in enumerate(out) if k is None or o["fold"] == k])
        if not len(idx):
            continue
        p, band, less, llr = score(fit, thr, X[idx], V[idx])
        for j, i in enumerate(idx):
            span = None
            if band[j] >= 0 and not less[j]:
                span = one_take_range(fit, thr, X[i], V[i], noise[i])
            at = position(llr[j], typical_llr(fit, X[i], V[i]))
            out[i][name] = dict(
                p=float(p[j]),
                band=int(band[j]),
                less=bool(less[j]),
                at=None if span is None else float(at),
                lo=None if span is None else span[0],
                hi=None if span is None else span[1],
            )
    return out, refits


# ---------- pooled tables ----------
def md(head, lines):
    return "\n".join(
        ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
        + ["| " + " | ".join(str(x) for x in ln) + " |" for ln in lines]
    )


def pct(a, n):
    return "%.1f%% (%d/%d)" % (100 * a / n, a, n) if n else "-"


def crosses_middle(r):
    return r["lo"] is not None and r["lo"] < 0 < r["hi"]


def same_range(a, b, tol=0.05):
    if a["lo"] is None or b["lo"] is None:
        return a["lo"] is b["lo"]
    return abs(a["lo"] - b["lo"]) <= tol and abs(a["hi"] - b["hi"]) <= tol


def report(voices):
    out = []
    labs = ("F", "M")
    by = {lab: [v for v in voices if v["label"] == lab] for lab in labs}
    head = ["result from all speech"] + [
        "%s %s" % (lab, m) for lab in labs for m in ("in-sample", "out-of-fold")
    ]
    lines = []
    for b in range(4, -1, -1):
        lines.append(
            [BAND_NAMES[b]]
            + [
                sum(v[m]["band"] == b and not v[m]["less"] for v in by[lab])
                for lab in labs
                for m in ("in", "oof")
            ]
        )
    lines.append(
        ["Less certain"]
        + [sum(v[m]["less"] for v in by[lab]) for lab in labs for m in ("in", "oof")]
    )
    lines.append(["total"] + [len(by[lab]) for lab in labs for _ in (0, 1)])
    out += ["Band by corpus label", md(head, lines), ""]

    def shares(vs, m):
        n = len(vs)
        own = sum(
            not v[m]["less"] and v[m]["band"] == (4 if v["label"] == "F" else 0)
            for v in vs
        )
        side = sum(
            not v[m]["less"]
            and (v[m]["band"] > 2 if v["label"] == "F" else 0 <= v[m]["band"] < 2)
            for v in vs
        )
        other = sum(
            not v[m]["less"]
            and (0 <= v[m]["band"] < 2 if v["label"] == "F" else v[m]["band"] > 2)
            for v in vs
        )
        return [
            pct(own, n),
            pct(side, n),
            pct(other, n),
            pct(sum(crosses_middle(v[m]) for v in vs), n),
        ]

    groups = [("all", voices), ("F", by["F"]), ("M", by["M"])]
    groups += [(c, [v for v in voices if v["corpus"] == c]) for c in MAP_CORPORA]
    listed = lists.locked_ids()
    groups.append(
        (
            "without bench/real list speakers",
            [v for v in voices if v["key"].split("/")[1] not in listed],
        )
    )
    lines = [
        [name, m] + shares(vs, k)
        for name, vs in groups
        for k, m in (("in", "in-sample"), ("oof", "out-of-fold"))
        if vs
    ]
    out += [
        "Shares",
        md(
            [
                "voices",
                "model",
                "label's end band",
                "label's side",
                "other side",
                "range crosses the middle",
            ],
            lines,
        ),
        "",
    ]

    lines = []
    for name, vs in groups:
        if not vs:
            continue
        n = len(vs)
        dp = np.array([abs(v["in"]["p"] - v["oof"]["p"]) for v in vs])
        lines.append(
            [
                name,
                pct(sum(v["in"]["band"] == v["oof"]["band"] for v in vs), n),
                pct(sum(v["in"]["less"] == v["oof"]["less"] for v in vs), n),
                pct(sum(same_range(v["in"], v["oof"]) for v in vs), n),
                "%.4f / %.3f" % (dp.mean(), dp.max()),
            ]
        )
    out += [
        "In-sample against out-of-fold",
        md(
            [
                "voices",
                "same band",
                "same less-certain",
                "range ends within 0.05",
                "P(F) change mean / max",
            ],
            lines,
        ),
        "",
    ]

    lines = []
    for lab in labs:
        ranged = [v["oof"] for v in by[lab] if v["oof"]["lo"] is not None]
        # share of the drawn scale, -1.5 to 1.5
        width = [
            (np.clip(r["hi"], -1.5, 1.5) - np.clip(r["lo"], -1.5, 1.5)) / 3
            for r in ranged
        ]
        lines.append(
            [lab]
            + ["%.0f%%" % (100 * q) for q in np.percentile(width, [5, 50, 95, 100])]
            + [
                sum(r["hi"] > 1.5 or r["lo"] < -1.5 for r in ranged),
                sum(r["lo"] > 1.5 or r["hi"] < -1.5 for r in ranged),
                len(by[lab]) - len(ranged),
            ]
        )
    out += [
        "Out-of-fold one-take range, share of the drawn scale",
        md(
            ["label", "5th", "median", "95th", "max", "past an end", "wholly", "none"],
            lines,
        ),
    ]
    return "\n".join(out)


def rounded(x):
    return None if x is None else round(x, 3) + 0.0  # no "-0.0"


def voice_file(voices):
    return {
        "schema": "vocalotl-map-heard/1",
        "source": "bench/mapheard/map_heard.py; data/cues/*.speakers.v3.jsonl (LibriSpeech, VCTK, CC BY 4.0), dev folds",
        "note": "Model estimate of how a voice is heard, from a model not fitted on that voice. Not the speaker's gender.",
        "order": "the rows of reference.json",
        "n": len(voices),
        "key": [v["key"] for v in voices],
        "less": [int(v["oof"]["less"]) for v in voices],
        "at": [rounded(v["oof"]["at"]) for v in voices],
        "lo": [rounded(v["oof"]["lo"]) for v in voices],
        "hi": [rounded(v["oof"]["hi"]) for v in voices],
    }


def frozen_gap(paths, cfg, frozen_json, cv_table=None):
    """Largest difference between a refit on all dev speakers and the frozen fit: shows the inputs are the shipped model's."""
    model = fit_model(
        features.build_features(load_dev(paths, cv_table), cfg), cfg, intervals=False
    )
    fr = json.loads(Path(frozen_json).read_text())
    pairs = [
        (model.fit.mu, fr["fit"]["mu"]),
        (model.fit.sigma, fr["fit"]["sigma"]),
        (model.fit.center, fr["fit"]["center"]),
        (model.fit.scale, fr["fit"]["scale"]),
        (model.fit.tau2, fr["fit"]["tau2"]),
        (model.thr, fr["thr"]),
    ]
    return max(float(np.max(np.abs(np.asarray(a) - np.asarray(b)))) for a, b in pairs)


def main(argv=None):
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--out", default=str(REPO / "data" / "heard" / "map_heard.v1.json"))
    ap.add_argument(
        "--cv-table",
        required=True,
        help="private: the Common Voice v3 table with the ids of the split files (data/cues/public_ids.py restore)",
    )
    a = ap.parse_args(argv)
    paths = data.Paths()
    m3 = Path(paths.m3)
    cfg = json.loads((m3 / "config.json").read_text())
    print(
        "refit on all dev folds, largest difference from frozen_params.json: %.2g"
        % frozen_gap(paths, cfg, m3 / "frozen_params.json", a.cv_table)
    )
    voices, _ = run(
        paths,
        cfg,
        m3 / "m3_model.json",
        REPO / "bench" / "map_dimensions_frozen.json",
        cv_table=a.cv_table,
    )
    print(report(voices))
    Path(a.out).write_text(json.dumps(voice_file(voices), separators=(",", ":")) + "\n")
    print("wrote", a.out, len(voices), "voices")


if __name__ == "__main__":
    main()
