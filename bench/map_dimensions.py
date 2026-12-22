#!/usr/bin/env python3
"""Analysis of docs/research/prereg-map-dimensions.md: the core model's cue space as the map.

  python3 -I bench/map_dimensions.py --phase explore|confirm --emb EMB.jsonl ... --out OUT.md --json OUT.json \
      [--frozen bench/map_dimensions_frozen.json] sessions_dev_*.jsonl

Inputs: the private Common Voice dev session files (release cv-sessions; never a '.locked.' file), the reference speaker rows of the
v3 cue tables through bench/m3/data.load_rows (dev folds only; Common Voice folds 0-3), and speaker embeddings (bench/m3/EMBEDDINGS.md).
Output: aggregates only. No speaker id, per-speaker value or embedding is printed or written.
`--phase confirm` needs the frozen file of the registration's Amendment 1 and refuses to overwrite an existing output (scored once)."""

import argparse
import hashlib
import json
import math
import re
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import voice_quality_compare as V  # noqa: E402
from m3 import data as m3data  # noqa: E402

SEED = 20261221
SPLIT_SALT = "20261221:mapdims:"
EXPLORE_FRAC = 0.20
K = 10
CUES = ["f0_med", "f0_p90", "f0_sd", "ln_s", "f2n", "ln_speak", "vdisp"]
F0_IDX, LNS_IDX, SPEAK_IDX = (0, 1, 2), 3, 5
STABLE_IDX = [
    0,
    1,
    3,
    4,
    5,
]  # (a3): the model space without F0 variability and dispersion (Amendment 1)
CV_FOLDS = {"0", "1", "2", "3"}
S_CUES = (
    "s_peak_hz_median",
    "s_cog_hz_median",
    "s_peak_edge_frac",
)  # blanked together for band-limited speakers (bench/m3/features.py)
REF_CORPORA = ("librispeech", "vctk")
SECONDARY = [
    "syllable rate",
    "creak share",
    "ln /s/ centre of gravity",
    "ln vowel hull area",
]
HELD_OUT = ["creak share", "syllable rate", "H1*-H2*", "CPPS (vowels)"]
R_MIN, R_LOW_MIN, DISP_MAX = 0.70, 0.60, 0.55
OVERLAP_FAITHFUL, SPEARMAN_FAITHFUL = 0.5, 0.8
COVERAGE = (0.90, 0.99)


def fin(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def ln(x):
    return math.log(x) if fin(x) and x > 0 else float("nan")


def num(x):
    return float(x) if fin(x) else float("nan")


# ---------------------------------------------------------------- model and positions


def sym_power(a, p):
    w, v = np.linalg.eigh(a)
    return (v * w**p) @ v.T


class Model:
    """The shipped core model's parameters (bench/m3/m3_model.json) and the frozen corpus offsets (frozen_params.json fit.delta)."""

    def __init__(self, model_json, frozen_json):
        m = json.load(open(model_json))
        fz = json.load(open(frozen_json))["fit"]
        assert m["cues"] == CUES and fz["cues"] == CUES
        self.center = np.array(m["standardisation"]["center"])
        self.scale = np.array(m["standardisation"]["scale"])
        assert np.allclose(self.center, fz["center"]) and np.allclose(
            self.scale, fz["scale"]
        )
        self.mu = np.array(m["classes"]["mu"])  # (F, M) x 7
        self.sigma = np.array(m["classes"]["sigma"])
        self.tau2 = np.array(m["new_device_extra_var"])
        self.delta = {c: np.array(d) for c, d in zip(fz["corpora"], fz["delta"])}
        self.f0_min_frames = m["f0_min_voiced_s"] / 0.01
        self.min_cues = m["min_core_cues"]
        self.sw = (self.sigma[0] + self.sigma[1]) / 2
        self.W = sym_power(self.sw, -0.5)
        d = self.W @ (self.mu[0] - self.mu[1])
        self.dhat = d / np.linalg.norm(d)
        v2 = self.W @ np.eye(7)[LNS_IDX]
        v2 = v2 - (v2 @ self.dhat) * self.dhat
        self.v2 = v2 / np.linalg.norm(v2)
        self.Wc = sym_power(self.sw[np.ix_([0, LNS_IDX], [0, LNS_IDX])], -0.5)
        self.W3 = sym_power(self.sw[np.ix_(STABLE_IDX, STABLE_IDX)], -0.5)

    def z(self, raw):
        return (np.asarray(raw, float) - self.center) / self.scale

    def fill(self, z, extra):
        """(completed z, conditional variance per cue (0 where observed), P(F)) or None with fewer than min_cues observed.
        Missing cues: conditional mean given the observed ones, mixed over the classes by the posterior on the observed cues;
        each class with covariance Sigma_c + diag(extra)."""
        obs = np.isfinite(z)
        if obs.sum() < self.min_cues:
            return None
        o, mi = np.flatnonzero(obs), np.flatnonzero(~obs)
        logp, means, vars_ = [], [], []
        for c in range(2):
            S = self.sigma[c] + np.diag(extra)
            Soo = S[np.ix_(o, o)]
            r = z[o] - self.mu[c][o]
            sol = np.linalg.solve(Soo, r)
            logp.append(-0.5 * (r @ sol + np.linalg.slogdet(Soo)[1]))
            full = z.copy()
            var = np.zeros(7)
            if len(mi):
                Smo = S[np.ix_(mi, o)]
                full[mi] = self.mu[c][mi] + Smo @ sol
                var[mi] = np.diag(S[np.ix_(mi, mi)] - Smo @ np.linalg.solve(Soo, Smo.T))
            means.append(full)
            vars_.append(var)
        lp = np.array(logp)
        p = np.exp(lp - lp.max())
        p /= p.sum()
        mean = p[0] * means[0] + p[1] * means[1]
        var = (
            p[0] * vars_[0] + p[1] * vars_[1] + p[0] * p[1] * (means[0] - means[1]) ** 2
        )
        return mean, var, float(p[0])

    def shrink(self, z, pf, sigma_e):
        m = pf * self.mu[0] + (1 - pf) * self.mu[1]
        A = self.sw @ np.linalg.inv(self.sw + sigma_e)
        return m + A @ (z - m)


def raw_cues(line, blanks, f0_min_frames):
    """The 7 model cues of a session or speaker line (NaN where missing or blanked)."""
    c = line.get("cues") or {}
    f0_ok = num(c.get("f0g_uncensored_frames")) >= f0_min_frames
    f0 = lambda k: num(c.get(k)) if f0_ok else float("nan")
    s_ok = not (set(blanks) & set(S_CUES))
    return [
        f0("f0g_median_st_re100"),
        f0("f0g_p90_st_re100"),
        f0("f0g_sd_st"),
        ln(c.get("scale")),
        num(c.get("f2_norm_median")),
        ln(c.get("s_peak_hz_median")) if s_ok else float("nan"),
        num(c.get("vowel_dispersion")),
    ]


def extra_measures(line, blanks):
    """Secondary and held-out measures of a line: {name: value or NaN}."""
    c = line.get("cues") or {}
    q = line.get("quality") or {}
    w = (line.get("dsp") or {}).get("weight") or {}
    speech = num(q.get("speech_s"))
    nv = num(q.get("n_vowel_intervals"))
    s_ok = not (set(blanks) & set(S_CUES))
    return {
        "syllable rate": nv / speech if speech > 0 else float("nan"),
        "creak share": num(c.get("f0g_creak_frac")),
        "ln /s/ centre of gravity": ln(c.get("s_cog_hz_median"))
        if s_ok
        else float("nan"),
        "ln vowel hull area": ln(c.get("vowel_hull_area")),
        "H1*-H2*": num(w.get("h1h2_star_db")),
        "CPPS (vowels)": num(w.get("cpps_praat_vowels_db")),
    }


class Pos:
    """One placed line: raw z, completed z (with the corpus offset removed for references), conditional variance, P(F)."""

    def __init__(self, model, line, blanks, corpus=None, extra=None):
        self.zraw = model.z(raw_cues(line, blanks, model.f0_min_frames))
        off = model.delta[corpus] if corpus else np.zeros(7)
        f = model.fill(self.zraw - off, model.tau2 if extra is None else extra)
        self.ok = f is not None
        if self.ok:
            self.z, self.var, self.pf = f
        self.f0_st = num((line.get("cues") or {}).get("f0g_median_st_re100"))
        self.extra = extra_measures(line, blanks)


def coords(model, z, space, y="y1", v1=None):
    if space == "c":
        return model.Wc @ z[[0, LNS_IDX]]
    if space == "a3":
        return model.W3 @ z[STABLE_IDX]
    u = model.W @ z
    if space in ("a", "a2"):
        return u
    x = u @ model.dhat
    return np.array([x, u @ (v1 if y == "y1" else model.v2)])


def pc1_complement(model, zs):
    """First principal component of the part of u orthogonal to the discriminant; sign: positive correlation with ln s."""
    U = np.array([model.W @ z for z in zs])
    R = U - np.outer(U @ model.dhat, model.dhat)
    R = R - R.mean(0)
    _, _, vt = np.linalg.svd(R, full_matrices=False)
    v = vt[0] - (vt[0] @ model.dhat) * model.dhat
    v /= np.linalg.norm(v)
    if np.corrcoef(U @ v, [z[LNS_IDX] for z in zs])[0, 1] < 0:
        v = -v
    return v


# ---------------------------------------------------------------- data


def split_of(corpus, speaker):
    return hashlib.sha256(f"{SPLIT_SALT}{corpus}:{speaker}".encode()).hexdigest()


def assign_phase(keys_by_group):
    """{key: phase}: within each group, the first 20% by hash are explore."""
    out = {}
    for keys in keys_by_group.values():
        ks = sorted(keys, key=lambda k: split_of(*k))
        n = round(EXPLORE_FRAC * len(ks))
        for i, k in enumerate(ks):
            out[k] = "explore" if i < n else "confirm"
    return out


def band_limited(repo):
    p = Path(repo) / "data" / "validation" / "band_limited_commonvoice.json"
    if not p.exists():
        return set(), []
    d = json.load(open(p))
    return {k.split("/", 1)[1] for k in d["speakers"]}, d["cues"]


SESSION_FILE = re.compile(r"^sessions_dev_[a-z]+-[0-9a-f]{8}_\d+of\d+\.jsonl$")


def check_inputs(paths, frozen):
    """Only the dev session files of the per-session pass (no '.locked.', no other outputs of the release); on confirm, exactly the
    files and contents frozen in Amendment 1."""
    for p in paths:
        if not SESSION_FILE.match(Path(p).name):
            sys.exit(
                f"refusing an input that is not a dev session file (locked or other output): {Path(p).name}"
            )
    if frozen:
        got = {
            Path(p).name: hashlib.sha256(Path(p).read_bytes()).hexdigest()
            for p in paths
        }
        if got != frozen["inputs_sha256"]:
            sys.exit("confirm inputs differ from the frozen session files")


def load_sessions(paths, repo):
    spk = V.load(paths)
    split = m3data.read_splits(m3data.Paths(repo=repo), ["commonvoice"])
    keep = {}
    for k, v in spk.items():
        s = split.get(("commonvoice", k))
        if v["sex"] in ("F", "M") and s is not None and str(s["fold"]) in CV_FOLDS:
            keep[k] = v
    return keep, len(spk) - len(keep)


def load_refs(repo, emb_paths):
    rows = m3data.load_rows(
        "v3",
        corpora=("librispeech", "vctk", "commonvoice"),
        paths=m3data.Paths(repo=repo),
    )
    rows = [r for r in rows if r["corpus"] != "commonvoice" or r["_fold"] in CV_FOLDS]
    split = m3data.read_splits(
        m3data.Paths(repo=repo), ["librispeech", "vctk", "commonvoice"]
    )
    for r in rows:
        r["_sex"] = split[(r["corpus"], str(r["speaker"]))]["label"]
    rows = [r for r in rows if r["_sex"] in ("F", "M")]
    allowed = {(r["corpus"], str(r["speaker"])) for r in rows}
    emb = {}
    for p in emb_paths:
        for line in open(p):
            e = json.loads(line)
            k = (e["corpus"], str(e["speaker"]))
            if k in allowed:
                emb[k] = np.array(e["embedding"], float)
    for r in rows:
        r["_emb"] = emb.get((r["corpus"], str(r["speaker"])))
    return rows


# ---------------------------------------------------------------- statistics


def group_stats(speakers):
    """Per speaker: session count, mean vector and within sum of squares vector, of (n_i x d) arrays."""
    n = np.array([len(s) for s in speakers], float)
    means = np.array([s.mean(0) for s in speakers])
    ss = np.array([((s - s.mean(0)) ** 2).sum(0) for s in speakers])
    return n, means, ss


def components(n, means, ss):
    """Between variance components and within variances per dimension (one-way ANOVA, unbalanced)."""
    a, N = len(n), n.sum()
    grand = (n[:, None] * means).sum(0) / N
    msb = (n[:, None] * (means - grand) ** 2).sum(0) / (a - 1)
    msw = ss.sum(0) / (N - a)
    k0 = (N - (n**2).sum() / N) / (a - 1)
    return np.maximum(0.0, (msb - msw) / k0), msw


def reliability(speakers, rng=None):
    """Multivariate reliability R = sum of between components / (sum of between + within) over the dimensions of a list of
    per-speaker (n_i x d) arrays; with rng, also its speaker-bootstrap 95% interval."""
    n, means, ss = group_stats(speakers)

    def r(idx):
        b, w = components(n[idx], means[idx], ss[idx])
        return float(b.sum() / (b.sum() + w.sum()))

    point = r(np.arange(len(n)))
    if rng is None:
        return point
    reps = V.boot_ci.__defaults__[0]
    vals = [r(rng.integers(0, len(n), len(n))) for _ in range(reps)]
    return point, (float(np.percentile(vals, 2.5)), float(np.percentile(vals, 97.5)))


def boot(stat, items, rng):
    return V.boot_ci(stat, items, rng)


def displacement_ratio(pairs):
    """median cross-session distance of a speaker / median distance between the first positions of two speakers."""
    within = np.median([np.linalg.norm(b - a) for a, b in pairs])
    P = np.array([a for a, _ in pairs])
    D = np.sqrt(((P[:, None, :] - P[None, :, :]) ** 2).sum(-1))
    between = np.median(D[np.triu_indices(len(P), 1)])
    return float(within / between)


def knn(X, Q, k, exclude_self=False):
    """Indices of the k nearest rows of X for each row of Q (Euclidean), in chunks."""
    out = []
    for i0 in range(0, len(Q), 512):
        q = Q[i0 : i0 + 512]
        D = ((q[:, None, :] - X[None, :, :]) ** 2).sum(-1)
        if exclude_self:
            D[np.arange(len(q)), np.arange(i0, i0 + len(q))] = np.inf
        out.append(np.argsort(D, axis=1)[:, :k])
    return np.vstack(out)


def trustworthiness(Xh, Xl, k):
    n = len(Xh)
    nl = knn(Xl, Xl, k, exclude_self=True)
    t = 0.0
    for i0 in range(0, n, 256):
        D = ((Xh[i0 : i0 + 256, None, :] - Xh[None, :, :]) ** 2).sum(-1)
        D[np.arange(D.shape[0]), np.arange(i0, i0 + D.shape[0])] = -1
        ranks = np.argsort(np.argsort(D, axis=1), axis=1)  # 0 = self
        for r, i in enumerate(range(i0, i0 + D.shape[0])):
            t += np.maximum(ranks[r, nl[i]] - k, 0).sum()
    return float(1 - 2.0 / (n * k * (2 * n - 3 * k - 1)) * t)


def spearman(a, b):
    ra = np.argsort(np.argsort(a))
    rb = np.argsort(np.argsort(b))
    return float(np.corrcoef(ra, rb)[0, 1])


# ---------------------------------------------------------------- report helpers

f = V.f
ci = V.ci


def table(lines, head, rows):
    lines.append("| " + " | ".join(head) + " |")
    lines.append("|" + "---|" * len(head))
    for r in rows:
        lines.append("| " + " | ".join(str(x) for x in r) + " |")
    lines.append("")


# ---------------------------------------------------------------- run


def session_rows(spk, ids, value_of):
    """Per speaker: up to 3 largest complete sessions with a finite value (table size, ties to the earlier), as tuples for
    V.analyse_sex: (value, f0_st, rate key, session index, size rank). Speakers with fewer than 2 are left out."""
    rows = {}
    for k in ids:
        cand = []
        for idx, j in enumerate(spk[k]["sessions"]):
            if j.get("status") != "ok" or not j.get("complete"):
                continue
            v = value_of(k, idx)
            if v is None or (np.ndim(v) == 0 and not math.isfinite(v)):
                continue
            cand.append(
                (
                    -(j.get("n_clips_table") or 0),
                    idx,
                    v,
                    num((j.get("cues") or {}).get("f0g_median_st_re100")),
                    V.rate_key(j),
                )
            )
        cand.sort(key=lambda c: (c[0], c[1]))
        top = [(c, rank) for rank, c in enumerate(cand[: V.MAX_SESSIONS])]
        top.sort(key=lambda t: t[0][1])
        if len(top) >= 2:
            rows[k] = [
                (c[2], c[3] if math.isfinite(c[3]) else None, c[4], c[1], rank)
                for c, rank in top
            ]
    return rows


def run(args):
    rng = np.random.default_rng(SEED)
    model = Model(args.model, args.frozen_params)
    frozen = json.load(open(args.frozen)) if args.frozen else None
    if args.phase == "confirm":
        if frozen is None:
            sys.exit("confirm needs --frozen (Amendment 1 of the registration)")
        if "## Amendment 1" not in Path(args.prereg).read_text():
            sys.exit("confirm needs Amendment 1 committed in the registration")
    check_inputs(args.files, frozen if args.phase == "confirm" else None)
    spk, n_other_fold = load_sessions(args.files, args.repo)
    bl, bl_cues = band_limited(args.repo)
    refs = load_refs(args.repo, args.emb or [])
    ph_cv = assign_phase(
        {
            sex: [("commonvoice", k) for k, v in spk.items() if v["sex"] == sex]
            for sex in ("F", "M")
        }
    )
    groups = {}
    for r in refs:
        groups.setdefault((r["corpus"], r["_sex"]), []).append(
            (r["corpus"], str(r["speaker"]))
        )
    ph_ref = assign_phase(groups)
    ids = {
        sex: [
            k
            for k, v in spk.items()
            if v["sex"] == sex and ph_cv[("commonvoice", k)] == args.phase
        ]
        for sex in ("F", "M")
    }
    out = {"phase": args.phase, "counts": {}}
    L = [
        f"# Map dimensions, {args.phase} phase",
        "",
        f"Registration `docs/research/prereg-map-dimensions.md`. Seed {SEED}. Aggregates only.",
        "",
    ]

    # -- positions of every session (new device) and every reference speaker (known corpus, offset removed)
    pos = {}
    for k in spk:
        blanks = bl_cues if k in bl else []
        for idx, j in enumerate(spk[k]["sessions"]):
            pos[(k, idx)] = Pos(model, j, blanks)
    rpos = [
        (r, Pos(model, r, r["_blanks"], corpus=r["corpus"], extra=np.zeros(7)))
        for r in refs
    ]
    rpos = [(r, p) for r, p in rpos if p.ok]
    ref_ph = [
        (r, p)
        for r, p in rpos
        if ph_ref[(r["corpus"], str(r["speaker"]))] == args.phase
    ]
    out["counts"] = {
        "cv_speakers": {
            s: sum(v["sex"] == s for v in spk.values()) for s in ("F", "M")
        },
        "cv_phase": {s: len(ids[s]) for s in ("F", "M")},
        "cv_dropped_other_fold": n_other_fold,
        "cv_band_limited_speakers_in_phase": sum(k in bl for s in ids for k in ids[s]),
        "refs": {
            c: sum(r["corpus"] == c for r, _ in ref_ph)
            for c in ("librispeech", "vctk", "commonvoice")
        },
        "refs_with_blank_cue": sum(bool(np.isnan(p.zraw).any()) for _, p in ref_ph),
        "refs_with_embedding": sum(r["_emb"] is not None for r, _ in ref_ph),
    }
    phase_sessions = [
        (k, i) for s in ids for k in ids[s] for i in range(len(spk[k]["sessions"]))
    ]
    out["counts"]["sessions_missing_speak"] = sum(
        1 for key in phase_sessions if np.isnan(pos[key].zraw[SPEAK_IDX])
    )
    out["counts"]["sessions_missing_f0"] = sum(
        1 for key in phase_sessions if np.isnan(pos[key].zraw[0])
    )
    out["counts"]["sessions_no_position"] = sum(
        1 for key in phase_sessions if not pos[key].ok
    )

    # -- frozen choices: Sigma_e and y (estimated on explore; read from the frozen file on confirm)
    explore_ref_z = [
        p.z for r, p in rpos if ph_ref[(r["corpus"], str(r["speaker"]))] == "explore"
    ]
    v1 = pc1_complement(model, explore_ref_z)
    if frozen:
        sigma_e = np.array(frozen["sigma_e"])
        assert np.allclose(v1, frozen["y1_direction"], atol=1e-9), (
            "y1 direction differs from the frozen one"
        )
    else:
        dev, dof = np.zeros((7, 7)), 0
        for s in ids:
            for k in ids[s]:
                Z = [
                    pos[(k, i)].zraw
                    for i in range(len(spk[k]["sessions"]))
                    if spk[k]["sessions"][i].get("complete")
                    and spk[k]["sessions"][i].get("status") == "ok"
                    and not np.isnan(pos[(k, i)].zraw).any()
                ]
                if len(Z) >= 2:
                    Z = np.array(Z)
                    R = Z - Z.mean(0)
                    dev += R.T @ R
                    dof += len(Z) - 1
        sigma_e = dev / dof
    out["sigma_e"] = sigma_e.tolist()
    out["y1_direction"] = v1.tolist()
    out["y2_direction"] = model.v2.tolist()
    out["x_direction"] = model.dhat.tolist()

    def space_value(space, y):
        def val(k, idx):
            p = pos[(k, idx)]
            if not p.ok:
                return None
            z = model.shrink(p.z, p.pf, sigma_e) if space == "a2" else p.z
            return coords(model, z, "a" if space == "a2" else space, y, v1)

        return val

    # ---------------- T5 first on explore: the y choice
    def t5(pairs, y):
        Z = np.array([p.z for _, p in pairs])
        A = np.array([coords(model, z, "a") for z in Z])
        res = {}
        for name, X in (
            ("b", np.array([coords(model, z, "b", y, v1) for z in Z])),
            ("c", np.array([coords(model, z, "c") for z in Z])),
        ):
            na, nb = knn(A, A, K, True), knn(X, X, K, True)
            overlap = float(np.mean([len(set(a) & set(b)) / K for a, b in zip(na, nb)]))
            n = len(Z)
            prs = rng.integers(0, n, (min(200000, n * (n - 1) // 2), 2))
            prs = prs[prs[:, 0] != prs[:, 1]]
            sp = spearman(
                np.linalg.norm(A[prs[:, 0]] - A[prs[:, 1]], axis=1),
                np.linalg.norm(X[prs[:, 0]] - X[prs[:, 1]], axis=1),
            )
            res[name] = {
                "overlap": overlap,
                "spearman": sp,
                "trust": trustworthiness(A, X, K),
                "n": n,
            }
        return res

    t5res = {y: t5(ref_ph, y) for y in ("y1", "y2")}
    if frozen:
        ychoice = frozen["y"]
    else:
        o1, o2 = t5res["y1"]["b"]["overlap"], t5res["y2"]["b"]["overlap"]
        ychoice = "y2" if o2 > o1 + 0.01 else "y1"
    out["y"] = ychoice
    out["t5"] = t5res

    # ---------------- T1 stability
    L += ["## Counts", "", "```", json.dumps(out["counts"], indent=1), "```", ""]
    L += ["## T1 Stability across sessions (Common Voice dev, within sex)", ""]
    coord_defs = [
        (c, (lambda i: (lambda k, idx: pos[(k, idx)].zraw[i]))(i))
        for i, c in enumerate(CUES)
    ]
    coord_defs.append(
        (
            "x (discriminant)",
            lambda k, idx: (lambda v: v[0] if v is not None else None)(
                space_value("b", "y1")(k, idx)
            ),
        )
    )
    coord_defs.append(
        (
            "y1 (PC1 of the rest)",
            lambda k, idx: (lambda v: v[1] if v is not None else None)(
                space_value("b", "y1")(k, idx)
            ),
        )
    )
    coord_defs.append(
        (
            "y2 (resonance beyond x)",
            lambda k, idx: (lambda v: v[1] if v is not None else None)(
                space_value("b", "y2")(k, idx)
            ),
        )
    )
    for name in SECONDARY:
        coord_defs.append(
            (name, (lambda n: (lambda k, idx: pos[(k, idx)].extra[n]))(name))
        )
    t1 = {}
    rows_md = []
    for name, fn in coord_defs:
        res = {}
        for sex in ("F", "M"):
            rows = session_rows(spk, ids[sex], fn)
            res[sex] = V.analyse_sex(list(rows.values()), rng)
            res[sex]["_rows"] = rows
        verd = {s: V.passes(res[s]) for s in res}
        t1[name] = {
            s: {k: v for k, v in res[s].items() if k != "_rows"}
            | {"verdict": verd[s][0], "why": verd[s][1]}
            for s in res
        }
        t1[name]["_res"] = res
        cell = lambda s: (
            f"{res[s]['n']}; {f(res[s].get('icc'))} {ci(res[s].get('icc_ci') or (None, None))}; "
            f"{f(res[s].get('sdc_over_range'))}; dev.chg {res[s].get('device_change', {}).get('n', 0)}/"
            f"{f(res[s].get('device_change', {}).get('icc'))}; {verd[s][0]}"
        )
        overall = "pass" if all(v[0] == "pass" for v in verd.values()) else "fail"
        rows_md.append([name, cell("F"), cell("M"), f"**{overall}**"])
    L.append(
        "Per coordinate: speakers; ICC(1,1) [95%]; SDC / 10th-90th range; device-change pairs n / ICC; verdict."
    )
    L.append("")
    table(L, ["coordinate", "F", "M", "both sexes"], rows_md)

    spaces = [
        ("a", "(a) model space 7-D", "y1"),
        ("a2", "(a2) model space, shrunk 7-D", "y1"),
        ("a3", "(a3) model space without F0 variability and dispersion, 5-D", "y1"),
        ("b", f"(b) drawing x, {ychoice}", ychoice),
        ("c", "(c) pitch x resonance", "y1"),
    ]
    t1s = {}
    md = []
    for sp, label, y in spaces:
        val = space_value(sp, y)
        res = {}
        for sex in ("F", "M"):
            rows = session_rows(spk, ids[sex], val)
            arrs = [np.array([s[0] for s in r]) for r in rows.values()]
            pairs = []
            for r in rows.values():
                top2 = sorted((s for s in r if s[4] < 2), key=lambda s: s[3])
                pairs.append((top2[0][0], top2[1][0]))
            n = len(arrs)
            if n < 5:
                res[sex] = {"n": n}
                continue
            R, Rci = reliability(arrs, rng)
            disp = displacement_ratio(pairs)
            within_med = float(np.median([np.linalg.norm(b - a) for a, b in pairs]))
            per_dim_between, per_dim_within = components(*group_stats(arrs))
            why = []
            if n < V.MIN_SPEAKERS:
                verdict, why = "not scorable", [f"fewer than {V.MIN_SPEAKERS} speakers"]
            else:
                if not R >= R_MIN:
                    why.append(f"R {R:.2f} < {R_MIN}")
                if not Rci[0] >= R_LOW_MIN:
                    why.append(f"R lower bound {Rci[0]:.2f} < {R_LOW_MIN}")
                if not disp <= DISP_MAX:
                    why.append(f"displacement ratio {disp:.2f} > {DISP_MAX}")
                verdict = "pass" if not why else "fail"
            res[sex] = {
                "n": n,
                "R": R,
                "R_ci": Rci,
                "disp": disp,
                "within_median": within_med,
                "verdict": verdict,
                "why": why,
                "within_sd_per_dim": [math.sqrt(x) for x in per_dim_within],
                "between_sd_per_dim": [math.sqrt(x) for x in per_dim_between],
                "_pairs": pairs,
                "_rows": rows,
            }
        overall = (
            "pass"
            if all(res[s].get("verdict") == "pass" for s in ("F", "M"))
            else "fail"
        )
        t1s[sp] = res
        cell = lambda s: (
            f"{res[s]['n']}; R {f(res[s].get('R'))} {ci(res[s].get('R_ci') or (None, None))}; disp {f(res[s].get('disp'))}; "
            f"{res[s].get('verdict', 'n/a')}"
            + (f" ({'; '.join(res[s]['why'])})" if res[s].get("why") else "")
        )
        md.append([label, cell("F"), cell("M"), f"**{overall}**"])
    L += [
        "Per space: speakers; multivariate reliability R [95%]; displacement ratio; verdict.",
        "",
    ]
    table(L, ["space", "F", "M", "both sexes"], md)
    L += [
        "Within-speaker (cross-session) SD per coordinate of each space, F / M (position uncertainty of one 12-clip session):",
        "",
    ]
    for sp, label, _ in spaces:
        if "within_sd_per_dim" in t1s[sp].get("F", {}) and "within_sd_per_dim" in t1s[
            sp
        ].get("M", {}):
            L.append(
                f"- {label}: F {', '.join(f(x) for x in t1s[sp]['F']['within_sd_per_dim'])}; between {', '.join(f(x) for x in t1s[sp]['F']['between_sd_per_dim'])}. "
                f"M {', '.join(f(x) for x in t1s[sp]['M']['within_sd_per_dim'])}; between {', '.join(f(x) for x in t1s[sp]['M']['between_sd_per_dim'])}"
            )
    L.append("")

    # neighbour stability among the phase's LibriSpeech + VCTK reference voices
    pool = [(r, p) for r, p in ref_ph if r["corpus"] in REF_CORPORA]
    L += [
        "Neighbour stability: share of the 10 nearest reference voices (this phase's LibriSpeech + VCTK) in common between a speaker's two largest sessions:",
        "",
    ]
    md = []
    out["neighbour_stability"] = {}
    for sp, label, y in spaces:
        X = np.array(
            [coords(model, p.z, "a" if sp == "a2" else sp, y, v1) for _, p in pool]
        )
        row = [label]
        for sex in ("F", "M"):
            pairs = t1s[sp][sex].get("_pairs")
            if not pairs or not len(X):
                row.append("n/a")
                continue
            A = knn(X, np.array([a for a, _ in pairs]), K)
            B = knn(X, np.array([b for _, b in pairs]), K)
            sh = [len(set(a) & set(b)) / K for a, b in zip(A, B)]
            c = boot(lambda it: float(np.mean(it)), sh, rng)
            out["neighbour_stability"][f"{sp}/{sex}"] = (float(np.mean(sh)), c)
            row.append(f"{f(np.mean(sh))} {ci(c)} (n {len(sh)})")
        md.append(row)
    table(L, ["space", "F", "M"], md)

    # ---------------- T2 corpus shift
    L += [
        "## T2 Corpus shift (Common Voice sessions against dev reference speakers; CV between-speaker SD units; strata sex x F0 tercile)",
        "",
    ]
    md = []
    out["t2"] = {}
    shift_coords = (
        [(c, i) for i, c in enumerate(CUES)]
        + [("x (discriminant)", "x"), (f"{ychoice}", "y")]
        + [(n, n) for n in SECONDARY]
    )
    for name, key in shift_coords:
        tname = (
            name
            if key not in ("x", "y")
            else (
                "x (discriminant)"
                if key == "x"
                else (
                    "y1 (PC1 of the rest)"
                    if ychoice == "y1"
                    else "y2 (resonance beyond x)"
                )
            )
        )
        for corrected in (False, True):
            if corrected and key in SECONDARY:
                continue

            def value(p, corpus):
                if isinstance(key, int):
                    off = (
                        model.delta[corpus.removesuffix("-session")][key]
                        if corrected
                        else 0.0
                    )
                    return p.zraw[key] - off
                if key in SECONDARY:
                    return p.extra[key]
                if not p.ok:
                    return float("nan")
                z = p.z
                # references were placed with their offset removed; the raw variant puts it back; CV sessions get delta_cv when corrected
                if corpus != "commonvoice-session":
                    z = z if corrected else z + model.delta[corpus]
                elif corrected:
                    z = z - model.delta["commonvoice"]
                b = coords(model, z, "b", ychoice, v1)
                return b[0] if key == "x" else b[1]

            cv = []
            for sex in ("F", "M"):
                for k in ids[sex]:
                    vals = [
                        value(pos[(k, i)], "commonvoice-session")
                        for i in range(len(spk[k]["sessions"]))
                        if spk[k]["sessions"][i].get("complete")
                        and spk[k]["sessions"][i].get("status") == "ok"
                    ]
                    fs = [
                        pos[(k, i)].f0_st
                        for i in range(len(spk[k]["sessions"]))
                        if math.isfinite(pos[(k, i)].f0_st)
                    ]
                    vals = [v for v in vals if math.isfinite(v)]
                    if vals and fs:
                        cv.append((sex, float(np.mean(fs)), float(np.mean(vals))))
            for corp in REF_CORPORA:
                ref = [
                    (r["_sex"], p.f0_st, value(p, corp))
                    for r, p in rpos
                    if r["corpus"] == corp
                ]
                ref = [t for t in ref if math.isfinite(t[1]) and math.isfinite(t[2])]
                oks, cells = [], []
                for sex in ("F", "M"):
                    sb = t1[tname]["_res"][sex].get("sd_between")
                    s = V.shift(cv, ref, sex, rng, sb) if sb else None
                    oks.append(V.shift_ok(s))
                    cells.append(
                        "n/a" if s is None else f"{f(s['shift'])} {ci(s['ci'])}"
                    )
                    out["t2"][
                        f"{name}/{'offsets removed' if corrected else 'raw'}/{corp}/{sex}"
                    ] = s
                md.append(
                    [
                        name,
                        "offsets removed" if corrected else "raw",
                        corp,
                        cells[0],
                        cells[1],
                        "met" if all(oks) else "not met",
                    ]
                )
    table(
        L,
        [
            "coordinate",
            "variant",
            "reference",
            "F shift [95%]",
            "M shift [95%]",
            "rule in both sexes",
        ],
        md,
    )
    # shift vector length in (a), offsets removed, descriptive
    L += [
        "Length of the stratified median shift vector in (a), offsets removed, in units of the root mean between-speaker variance per dimension:",
        "",
    ]
    for corp in REF_CORPORA:
        cells = []
        for sex in ("F", "M"):
            cvp = []
            for k in ids[sex]:
                P = [
                    pos[(k, i)]
                    for i in range(len(spk[k]["sessions"]))
                    if pos[(k, i)].ok and math.isfinite(pos[(k, i)].f0_st)
                ]
                if P:
                    cvp.append(
                        (
                            np.mean([p.f0_st for p in P]),
                            np.mean(
                                [
                                    model.W @ (p.z - model.delta["commonvoice"])
                                    for p in P
                                ],
                                axis=0,
                            ),
                        )
                    )
            rp = [
                (p.f0_st, model.W @ p.z)
                for r, p in rpos
                if r["corpus"] == corp and r["_sex"] == sex and math.isfinite(p.f0_st)
            ]
            bsd = t1s["a"][sex].get("between_sd_per_dim")
            if len(cvp) < 15 or len(rp) < 15 or not bsd:
                cells.append("n/a")
                continue
            edges = np.percentile([a for a, _ in cvp + rp], [100 / 3, 200 / 3])
            tot, wsum = np.zeros(7), 0
            for lo, hi in ((-1e9, edges[0]), (edges[0], edges[1]), (edges[1], 1e9)):
                a = [u for fz, u in cvp if lo <= fz < hi]
                b = [u for fz, u in rp if lo <= fz < hi]
                if len(a) >= 5 and len(b) >= 5:
                    tot += len(a) * (np.median(a, axis=0) - np.median(b, axis=0))
                    wsum += len(a)
            norm = (
                float(np.linalg.norm(tot / wsum) / math.sqrt(np.mean(np.square(bsd))))
                if wsum
                else float("nan")
            )
            cells.append(f(norm))
        L.append(f"- {corp}: F {cells[0]}, M {cells[1]}")
    L.append("")

    # ---------------- T3 missing cues
    L += ["## T3 Missing cues", ""]
    cov, ratio, disp = [], [], []
    cov_f0 = {i: [] for i in F0_IDX}
    disp_f0 = []
    for key in phase_sessions:
        p = pos[key]
        if not p.ok or np.isnan(p.zraw).any():
            continue
        z = p.zraw.copy()
        zb = z.copy()
        zb[SPEAK_IDX] = np.nan
        r = model.fill(zb, model.tau2)
        if r:
            m, v, _ = r
            sd = math.sqrt(v[SPEAK_IDX])
            cov.append(abs(z[SPEAK_IDX] - m[SPEAK_IDX]) <= 1.96 * sd)
            ratio.append(sd / math.sqrt(model.sw[SPEAK_IDX, SPEAK_IDX]))
            disp.append(np.linalg.norm(model.W @ (m - z)))
        zb = z.copy()
        zb[list(F0_IDX)] = np.nan
        r = model.fill(zb, model.tau2)
        if r:
            m, v, _ = r
            for i in F0_IDX:
                cov_f0[i].append(abs(z[i] - m[i]) <= 1.96 * math.sqrt(v[i]))
            disp_f0.append(np.linalg.norm(model.W @ (m - z)))
    cross = (
        np.median(
            [
                t1s["a"][s]["within_median"]
                for s in ("F", "M")
                if "within_median" in t1s["a"][s]
            ]
        )
        if t1s["a"]
        else float("nan")
    )
    out["t3"] = {
        "n": len(cov),
        "coverage_speak": float(np.mean(cov)) if cov else None,
        "sd_ratio_speak": float(np.median(ratio)) if ratio else None,
        "disp_speak_over_cross_session": float(np.median(disp) / cross)
        if disp
        else None,
        "coverage_f0": {
            CUES[i]: float(np.mean(cov_f0[i])) if cov_f0[i] else None for i in F0_IDX
        },
        "disp_f0_over_cross_session": float(np.median(disp_f0) / cross)
        if disp_f0
        else None,
    }
    t3ok = (
        out["t3"]["coverage_speak"] is not None
        and COVERAGE[0] <= out["t3"]["coverage_speak"] <= COVERAGE[1]
    )
    L += [
        f"Sessions with all 7 cues observed: {len(cov)}. /s/ peak blanked and filled: coverage of the 95% interval {f(out['t3']['coverage_speak'])} "
        f"(criterion {COVERAGE[0]}-{COVERAGE[1]}: {'met' if t3ok else 'not met'}); conditional SD / pooled within-gender SD {f(out['t3']['sd_ratio_speak'])}; "
        f"median displacement in (a) / median cross-session displacement {f(out['t3']['disp_speak_over_cross_session'])}.",
        f"Three F0 cues blanked and filled (descriptive): coverage {', '.join(f'{k} {f(v)}' for k, v in out['t3']['coverage_f0'].items())}; "
        f"displacement / cross-session displacement {f(out['t3']['disp_f0_over_cross_session'])}.",
        "",
    ]

    # ---------------- T4 similarity
    L += [
        "## T4 Similarity: embedding cosine of the 10 nearest voices (same corpus, both sexes)",
        "",
    ]
    md, md_held, out["t4"] = [], [], {}
    for corp in ("librispeech", "vctk", "commonvoice"):
        P = [
            (r, p)
            for r, p in ref_ph
            if r["corpus"] == corp
            and r["_emb"] is not None
            and not np.isnan(p.zraw).any()
        ]
        if len(P) < 3 * K:
            md.append([corp, len(P), "n/a", "", "", "", "", ""])
            continue
        E = np.array([r["_emb"] for r, _ in P])
        E = E / np.linalg.norm(E, axis=1, keepdims=True)
        S = E @ E.T
        np.fill_diagonal(S, np.nan)
        n = len(P)
        rand = np.nanmean(S, axis=1)
        Sc = np.where(np.isnan(S), -np.inf, S)
        ceil = np.sort(Sc, axis=1)[:, -K:].mean(1)
        sims, nns = {}, {}
        sets = {
            "a": [coords(model, p.z, "a") for _, p in P],
            "a3": [coords(model, p.z, "a3") for _, p in P],
            "b": [coords(model, p.z, "b", ychoice, v1) for _, p in P],
            "c": [coords(model, p.z, "c") for _, p in P],
        }
        for name in SECONDARY:
            vals = np.array([p.extra[name] for _, p in P])
            ok = np.isfinite(vals)
            sdw = np.nanstd(vals)
            if ok.all() and sdw > 0:
                sets[f"a+{name}"] = [
                    np.append(a, v / sdw) for a, v in zip(sets["a"], vals)
                ]
        for sp, X in sets.items():
            X = np.array(X)
            nn = knn(X, X, K, True)
            nns[sp] = nn
            sims[sp] = np.array([np.nanmean(S[i, nn[i]]) for i in range(n)])
        gap = lambda s: float((s.mean() - rand.mean()) / (ceil.mean() - rand.mean()))
        dac = sims["a"] - sims["c"]
        dbc = sims["b"] - sims["c"]
        cac, cbc = boot(lambda it: float(np.mean(it)), list(dac), rng), boot(
            lambda it: float(np.mean(it)), list(dbc), rng
        )
        out["t4"][corp] = {
            "n": n,
            "random": float(rand.mean()),
            "ceiling": float(ceil.mean()),
            **{f"sim_{k}": float(v.mean()) for k, v in sims.items()},
            **{f"gap_{k}": gap(v) for k, v in sims.items()},
            "a_minus_c": (float(dac.mean()), cac),
            "b_minus_c": (float(dbc.mean()), cbc),
        }
        md.append(
            [
                corp,
                n,
                f"{f(rand.mean(), 3)} / {f(ceil.mean(), 3)}",
                f"{f(sims['a'].mean(), 3)} ({f(gap(sims['a']))})",
                f"{f(sims['b'].mean(), 3)} ({f(gap(sims['b']))})",
                f"{f(sims['c'].mean(), 3)} ({f(gap(sims['c']))})",
                f"{f(dac.mean(), 4)} {ci(cac, 4)}",
                f"{f(dbc.mean(), 4)} {ci(cbc, 4)}",
            ]
        )
        d3 = sims["a3"] - sims["c"]
        out["t4"][corp]["a3_minus_c"] = (
            float(d3.mean()),
            boot(lambda it: float(np.mean(it)), list(d3), rng),
        )
        out["t4"][corp]["gap_a3"] = gap(sims["a3"])
        for sp in [s for s in sims if s.startswith("a+")]:
            d = sims[sp] - sims["a"]
            c = boot(lambda it: float(np.mean(it)), list(d), rng)
            out["t4"][corp][f"{sp}_minus_a"] = (float(d.mean()), c)
        # held-out descriptors
        for h in HELD_OUT:
            vals = np.array([p.extra[h] for _, p in P])
            sd = np.nanstd(vals)
            if not sd > 0:
                continue
            diff = {}
            for sp in ("a", "c"):
                diff[sp] = np.array(
                    [
                        np.nanmean(np.abs(vals[nns[sp][i]] - vals[i])) / sd
                        if math.isfinite(vals[i])
                        else np.nan
                        for i in range(n)
                    ]
                )
            dd = diff["a"] - diff["c"]
            dd = dd[np.isfinite(dd)]
            c = boot(lambda it: float(np.mean(it)), list(dd), rng)
            out["t4"][corp][f"held_{h}"] = (
                float(np.nanmean(diff["a"])),
                float(np.nanmean(diff["c"])),
                float(dd.mean()),
                c,
            )
            md_held.append(
                [
                    corp,
                    h,
                    f(np.nanmean(diff["a"])),
                    f(np.nanmean(diff["c"])),
                    f"{f(dd.mean(), 3)} {ci(c, 3)}",
                ]
            )
        if corp == "librispeech":
            iu = np.triu_indices(n, 1)
            A = np.array(sets["a"])
            Dm = np.sqrt(((A[:, None, :] - A[None, :, :]) ** 2).sum(-1))[iu]
            Sm = S[iu]
            qs = np.percentile(Dm, np.arange(0, 101, 10))
            dec = []
            for i in range(10):
                m = (Dm >= qs[i]) & (Dm <= qs[i + 1])
                dec.append((float(qs[i]), float(qs[i + 1]), float(Sm[m].mean())))
            out["t4"][corp]["deciles"] = dec
    table(
        L,
        [
            "pool",
            "n",
            "random / ceiling",
            "(a) sim (gap share)",
            "(b) sim (gap share)",
            "(c) sim (gap share)",
            "(a) - (c) [95%]",
            "(b) - (c) [95%]",
        ],
        md,
    )
    for corp, v in out["t4"].items():
        if "a3_minus_c" in v:
            L.append(
                f"- {corp}: (a3) sim {f(v['sim_a3'], 3)} (gap share {f(v['gap_a3'])}); (a3) - (c) {f(v['a3_minus_c'][0], 4)} {ci(v['a3_minus_c'][1], 4)}"
            )
        adds = [
            f"{k[:-8]} {f(x[0], 4)} {ci(x[1], 4)}"
            for k, x in v.items()
            if k.startswith("a+") and k.endswith("_minus_a")
        ]
        if adds:
            L.append(
                f"- {corp}, secondary measure added to (a), minus (a): "
                + "; ".join(adds)
            )
    L.append("")
    L += [
        "Held-out descriptors: mean |difference| to the 10 neighbours in pool SD units ((a), (c), (a) - (c) [95%]; negative = (a) neighbours closer):",
        "",
    ]
    table(L, ["pool", "measure", "(a)", "(c)", "(a) - (c)"], md_held)
    if "deciles" in out["t4"].get("librispeech", {}):
        L += ["LibriSpeech: mean embedding cosine by decile of (a) distance:", ""]
        table(
            L,
            ["(a) distance", "cosine"],
            [
                [f"{f(a)}-{f(b)}", f(c, 3)]
                for a, b, c in out["t4"]["librispeech"]["deciles"]
            ],
        )

    # ---------------- T5 drawing
    L += [
        f"## T5 Drawing faithfulness (this phase's reference voices, all corpora, offsets removed; chosen y: {ychoice})",
        "",
    ]
    md = []
    for y in ("y1", "y2"):
        for name in ("b", "c"):
            r = t5res[y][name]
            if name == "c" and y == "y2":
                continue
            faithful = (
                r["overlap"] >= OVERLAP_FAITHFUL and r["spearman"] >= SPEARMAN_FAITHFUL
            )
            md.append(
                [
                    f"(b) x, {y}" if name == "b" else "(c) pitch x resonance",
                    r["n"],
                    f(r["overlap"]),
                    f(r["spearman"]),
                    f(r["trust"]),
                    "faithful" if faithful else "projection",
                ]
            )
    table(
        L,
        [
            "drawing",
            "n",
            "10-NN overlap with (a)",
            "Spearman of distances",
            "trustworthiness k=10",
            "verdict",
        ],
        md,
    )

    L += [
        "## Frozen quantities",
        "",
        f"Sigma_e (cross-session covariance of z, explore): {json.dumps([[round(x, 4) for x in r] for r in sigma_e.tolist()])}",
        f"x direction (in u): {json.dumps([round(x, 4) for x in model.dhat.tolist()])}; y1: {json.dumps([round(x, 4) for x in v1.tolist()])}; "
        f"y2: {json.dumps([round(x, 4) for x in model.v2.tolist()])}",
        "",
    ]
    for k in list(t1):
        t1[k].pop("_res", None)
    for sp in t1s:
        for s in t1s[sp]:
            t1s[sp][s].pop("_pairs", None)
            t1s[sp][s].pop("_rows", None)
    out["t1"] = t1
    out["t1_spaces"] = t1s
    Path(args.out).write_text("\n".join(L) + "\n")
    if args.json:
        Path(args.json).write_text(
            json.dumps(
                out,
                indent=1,
                default=lambda o: o.tolist() if hasattr(o, "tolist") else str(o),
            )
        )
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--phase", choices=["explore", "confirm"], required=True)
    ap.add_argument("--repo", default=str(HERE.parent))
    ap.add_argument("--model", default=str(HERE / "m3" / "m3_model.json"))
    ap.add_argument("--frozen-params", default=str(HERE / "m3" / "frozen_params.json"))
    ap.add_argument(
        "--frozen",
        help="Amendment 1 file (Sigma_e, y, y1 direction); required for confirm",
    )
    ap.add_argument(
        "--prereg",
        default=str(HERE.parent / "docs" / "research" / "prereg-map-dimensions.md"),
    )
    ap.add_argument("--emb", action="append", help="speaker embedding jsonl files")
    ap.add_argument("--out", required=True)
    ap.add_argument("--json")
    ap.add_argument("files", nargs="+")
    a = ap.parse_args()
    if a.phase == "confirm" and Path(a.out).exists():
        sys.exit("confirm is scored once: output exists")
    run(a)


if __name__ == "__main__":
    main()
