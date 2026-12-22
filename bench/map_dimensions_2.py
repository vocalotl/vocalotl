#!/usr/bin/env python3
"""Analysis of docs/research/prereg-map-dimensions-2.md: the model's cue space as the map, with a user's position averaged over
k = 1, 2, 3 sessions and judged between two DISJOINT sets of k sessions per speaker.

  python3 -I bench/map_dimensions_2.py --phase counts|explore|confirm [--emb EMB.jsonl ...] --out OUT.md --json OUT.json \
      [--frozen2 bench/map_dimensions_2_frozen.json] sessions_dev_*.jsonl

Reuses the frozen round-1 quantities (bench/map_dimensions_frozen.json: Sigma_e, y1 direction, the sha256 of the 19 dev session
files) and round-1 code (bench/map_dimensions.py). Nothing is fitted here. Inputs as round 1: private Common Voice dev session files
(never a '.locked.' or other file), reference rows through bench/m3/data.load_rows (dev folds; Common Voice folds 0-3), ECAPA
embeddings. Output: aggregates only; no speaker id, per-speaker value or embedding.
`counts` reports only how many speakers have enough usable sessions (no cue statistic). `confirm` needs Amendment 1 of the
registration and the round-2 frozen file (embedding hashes), and is refused if a confirm result exists (scored once)."""

import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import map_dimensions as MD  # noqa: E402
import voice_quality_compare as V  # noqa: E402

SEED = 20261222
KS = (1, 2, 3)
NS = [0, 1, 2, 3, 4, 6]  # the 7 cues without the /s/ peak
NS3 = [
    0,
    1,
    3,
    4,
]  # (a3) without the /s/ peak: F0 median, F0 upper range, ln s, normalised F2
S_PEAK = "s_peak_hz_median"
K = MD.K
SPACES = [
    ("a", "(a) model space 7-D"),
    ("a2", "(a2) model space, shrunk 7-D"),
    ("a3", "(a3) 5-D (no F0 variability, dispersion)"),
    ("as", "(a-s) model space without /s/ peak 6-D"),
    ("a2s", "(a2-s) shrunk, without /s/ peak 6-D"),
    ("a3s", "(a3-s) 4-D: F0 median, upper range, ln s, F2"),
    ("b1", "(x, y1) drawing"),
    ("b2", "(x, y2) drawing"),
    ("c", "(c) pitch x resonance"),
    ("x", "x alone (model gender direction)"),
]
LABEL = dict(SPACES)
MODEL_ORDER = (
    "as",
    "a2s",
    "a3s",
)  # candidates for the map, in the registered order of preference
SIM_SPACES = (
    "a",
    "a3",
    "as",
    "a3s",
    "b1",
    "b2",
)  # compared with (c) on reference voices
REF_SPACE = {"a2": "a", "a2s": "as"}
SHRUNK = (
    "a2",
    "a2s",
)  # use the frozen Sigma_e, estimated on the round-1 explore speakers' sessions  # references (long recordings) are not shrunk (round 1)
CHANNEL = ["SNR", "hum level", "native rate"]
RESULTS_DOC = "docs/research/map-dimensions-2-results.md"
CONFIRM_MARKER = (
    "Confirm runs (scored once):"
)  # the results document records the confirm run id(s) after this text


class Geometry:
    """Positions in every space from the mean completed z of a set of sessions (with the /s/ peak, zf; without it, zs)."""

    def __init__(self, model, sigma_e, v1):
        self.m = model
        self.se = np.asarray(sigma_e)
        self.v1 = v1
        sw = model.sw
        self.Wns = MD.sym_power(sw[np.ix_(NS, NS)], -0.5)
        self.W3s = MD.sym_power(sw[np.ix_(NS3, NS3)], -0.5)

    def shrink(self, z, pf, idx, k):
        m = pf * self.m.mu[0][idx] + (1 - pf) * self.m.mu[1][idx]
        sw = self.m.sw[np.ix_(idx, idx)]
        return m + sw @ np.linalg.solve(sw + self.se[np.ix_(idx, idx)] / k, z[idx] - m)

    def pos(self, space, zf, pff, zs, pfs, k=1, ref=False):
        m = self.m
        space = REF_SPACE.get(space, space) if ref else space
        if space == "a":
            return m.W @ zf
        if space == "a2":
            return m.W @ self.shrink(zf, pff, list(range(7)), k)
        if space == "a3":
            return m.W3 @ zf[MD.STABLE_IDX]
        if space == "as":
            return self.Wns @ zs[NS]
        if space == "a2s":
            return self.Wns @ self.shrink(zs, pfs, NS, k)
        if space == "a3s":
            return self.W3s @ zs[NS3]
        if space == "c":
            return m.Wc @ zf[[0, MD.LNS_IDX]]
        u = m.W @ zf
        x = u @ m.dhat
        if space == "x":
            return np.array([x])
        return np.array([x, u @ (self.v1 if space == "b1" else m.v2)])


class Placed:
    """A line placed twice: all 7 cues (p) and with the /s/ peak blanked (s)."""

    def __init__(self, model, line, blanks, corpus=None, extra=None):
        self.p = MD.Pos(model, line, blanks, corpus=corpus, extra=extra)
        self.s = MD.Pos(model, line, set(blanks) | {S_PEAK}, corpus=corpus, extra=extra)
        self.ok = (
            self.p.ok
            and self.s.ok
            and math.isfinite(self.p.zraw[0])
            and math.isfinite(self.p.zraw[MD.LNS_IDX])
        )

    def at(self, geo, space, ref=False):
        return geo.pos(space, self.p.z, self.p.pf, self.s.z, self.s.pf, 1, ref)


def set_pos(geo, space, items, k):
    """Position of the mean of a set of sessions (completed z averaged, P(F) averaged)."""
    zf = np.mean([s.p.z for s in items], axis=0)
    zs = np.mean([s.s.z for s in items], axis=0)
    return geo.pos(
        space,
        zf,
        float(np.mean([s.p.pf for s in items])),
        zs,
        float(np.mean([s.s.pf for s in items])),
        k,
    )


def t1_pair(geo, space, d, k):
    """(A, B) positions of one speaker for T1. A is the k-session mean; B is one session. Both go through the same linear map: for
    the shrunk spaces the shrinkage of a k-mean (Sigma_e / k), also applied to B. Shrinking B as a single session (k = 1) made
    R_k a one-session reliability, flat in k (erratum 2026-12-21)."""
    return set_pos(geo, space, d[0], k), set_pos(geo, space, d[1], k)


def usable_sessions(spk, k, placed):
    """Usable sessions of a speaker in session (time) order: status ok, complete (12 clips), a position with and without the /s/
    peak, F0 tracked and ln s finite."""
    return [
        placed[(k, i)]
        for i, j in enumerate(spk[k]["sessions"])
        if j.get("status") == "ok" and j.get("complete") and placed[(k, i)].ok
    ]


def k_vs_1(sessions, k):
    """The last k + 1 usable sessions: A = the earlier k, B = the last one; None if fewer than k + 1."""
    if len(sessions) < k + 1:
        return None
    last = sessions[-(k + 1) :]
    return last[:k], last[k:]


def rel_kv1(pairs, rng=None):
    """Reliability of the k-mean A, with B an independent later session: sum over dimensions of cov(A, B) / sum of var(A), across
    speakers (ddof 1); with rng, also the speaker-bootstrap 95% interval."""
    A = np.array([a for a, _ in pairs], float)
    B = np.array([b for _, b in pairs], float)

    def r(idx):
        a, b = A[idx], B[idx]
        ac, bc = a - a.mean(0), b - b.mean(0)
        return float((ac * bc).sum() / (ac * ac).sum())

    point = r(np.arange(len(A)))
    if rng is None:
        return point
    vals = [
        r(rng.integers(0, len(A), len(A))) for _ in range(V.boot_ci.__defaults__[0])
    ]
    return point, (float(np.percentile(vals, 2.5)), float(np.percentile(vals, 97.5)))


def disjoint_sets(sessions, k):
    """The last 2k usable sessions: A = the earlier k, B = the later k; None if fewer than 2k."""
    if len(sessions) < 2 * k:
        return None
    last = sessions[-2 * k :]
    return last[:k], last[k:]


def channel(line):
    q = line.get("quality") or {}
    h = (line.get("dsp") or {}).get("hum") or {}
    rate = MD.num(q.get("native_rate"))
    return {
        "SNR": MD.num(q.get("snr_db")),
        "hum level": MD.num(h.get("level_db")) if h.get("found") else float("nan"),
        "native rate": math.log2(rate) if rate > 0 else float("nan"),
    }


def stratum(r, snr_edges):
    """Recording-condition stratum of a reference voice: LibriSpeech subset family (clean / other), native-rate class
    (>= 44.1 kHz or lower) and SNR tercile of the pool."""
    ch = r["_ch"]
    fam = (
        "other" if "other" in str((r.get("meta") or {}).get("subset", "")) else "clean"
    )
    rate = 2 ** ch["native rate"] if math.isfinite(ch["native rate"]) else 0
    t = int(np.searchsorted(snr_edges, ch["SNR"])) if math.isfinite(ch["SNR"]) else -1
    return (fam, rate >= 44100, t)


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def r_verdict(n, R, Rci, disp):
    why = []
    if n < V.MIN_SPEAKERS:
        return "not scorable", [f"fewer than {V.MIN_SPEAKERS} speakers"]
    if not R >= MD.R_MIN:
        why.append(f"R {R:.2f} < {MD.R_MIN}")
    if not Rci[0] >= MD.R_LOW_MIN:
        why.append(f"lower {Rci[0]:.2f} < {MD.R_LOW_MIN}")
    if disp is not None and not disp <= MD.DISP_MAX:
        why.append(f"disp {disp:.2f} > {MD.DISP_MAX}")
    return ("pass" if not why else "fail"), why


def spearman_brown(r, k):
    return k * r / (1 + (k - 1) * r)


def place_references(model, repo, emb_paths):
    """Reference rows, their placements (known corpus, offset removed, missing cues filled with Sigma_c only: tau^2 = 0 as
    registered), the round-1 phase of each, and the y1 direction recomputed from the explore references (checked against the frozen one)."""
    refs = MD.load_refs(repo, emb_paths)
    groups = {}
    for r in refs:
        groups.setdefault((r["corpus"], r["_sex"]), []).append(
            (r["corpus"], str(r["speaker"]))
        )
    ph_ref = MD.assign_phase(groups)
    rpl, z_explore = [], []
    for r in refs:
        r["_ch"] = channel(r)
        pl = Placed(model, r, r["_blanks"], corpus=r["corpus"], extra=np.zeros(7))
        if pl.p.ok and ph_ref[(r["corpus"], str(r["speaker"]))] == "explore":
            z_explore.append(
                pl.p.z
            )  # as round 1: every explore reference with a position
        if pl.p.ok and pl.s.ok:
            rpl.append((r, pl))
    return refs, rpl, ph_ref, MD.pc1_complement(model, z_explore)


def check_confirm(args, frozen2, emb_sha):
    if frozen2 is None:
        sys.exit("confirm needs --frozen2 (Amendment 1 of the registration)")
    if "## Amendment 1" not in Path(args.prereg).read_text():
        sys.exit("confirm needs Amendment 1 committed in the registration")
    res = Path(args.repo) / RESULTS_DOC
    if res.exists() and CONFIRM_MARKER in res.read_text():
        sys.exit(
            "confirm is scored once: a confirm run is recorded in the results document"
        )
    if emb_sha != frozen2["emb_sha256"]:
        sys.exit("confirm embedding inputs differ from the frozen embedding files")


def run(args):
    rng = np.random.default_rng(SEED)
    model = MD.Model(args.model, args.frozen_params)
    frozen = json.load(open(args.frozen))
    frozen2 = json.load(open(args.frozen2)) if args.frozen2 else None
    MD.check_inputs(
        args.files, frozen
    )  # every phase: exactly the 19 round-1 session files
    emb_sha = {Path(p).name: sha(p) for p in (args.emb or [])}
    if args.phase == "confirm":
        check_confirm(args, frozen2, emb_sha)
    spk, _ = MD.load_sessions(args.files, args.repo)
    bl, bl_cues = MD.band_limited(args.repo)
    ph_cv = MD.assign_phase(
        {
            sex: [("commonvoice", k) for k, v in spk.items() if v["sex"] == sex]
            for sex in ("F", "M")
        }
    )
    placed = {}
    for k in spk:
        for i, j in enumerate(spk[k]["sessions"]):
            placed[(k, i)] = Placed(model, j, bl_cues if k in bl else [])
    us = {k: usable_sessions(spk, k, placed) for k in spk}
    out = {"phase": args.phase, "emb_sha256": emb_sha, "counts": {}}
    for ph in ("explore", "confirm"):
        for sex in ("F", "M"):
            ids = [
                k
                for k, v in spk.items()
                if v["sex"] == sex and ph_cv[("commonvoice", k)] == ph
            ]
            out["counts"][f"{ph}/{sex}"] = {
                "speakers": len(ids),
                "usable_sessions": sum(len(us[k]) for k in ids),
                **{
                    f"ge{n}_usable": sum(len(us[i]) >= n for i in ids)
                    for n in range(2, 7)
                },
            }
    L = [
        f"# Map dimensions round 2, {args.phase} phase",
        "",
        f"Registration `docs/research/prereg-map-dimensions-2.md`. Seed {SEED}. Aggregates only.",
        "",
        "## Counts (speakers by number of usable sessions; round-1 phase)",
        "",
        "```",
        json.dumps(out["counts"], indent=1),
        "```",
        "",
    ]
    if args.phase == "counts":
        Path(args.out).write_text("\n".join(L) + "\n")
        if args.json:
            Path(args.json).write_text(json.dumps(out, indent=1))
        return out

    refs, rpl, ph_ref, v1 = place_references(model, args.repo, args.emb or [])
    emb_of = {
        (r["corpus"], str(r["speaker"])): r["_emb"]
        for r in refs
        if r["_emb"] is not None
    }
    ref_ph = [
        (r, pl)
        for r, pl in rpl
        if ph_ref[(r["corpus"], str(r["speaker"]))] == "confirm"
    ]  # round-1 confirm reference pool
    assert np.allclose(v1, frozen["y1_direction"], atol=1e-9), (
        "y1 direction differs from the frozen one"
    )
    geo = Geometry(model, frozen["sigma_e"], v1)
    # scored speakers: every eligible speaker (nothing of round 2 is fitted on Common Voice sessions); the shrunk spaces only on
    # round-1 confirm speakers, because Sigma_e was estimated on the round-1 explore speakers' sessions
    ids_all = {
        sex: [k for k, v in spk.items() if v["sex"] == sex] for sex in ("F", "M")
    }
    ids_conf = {
        sex: [k for k in ids_all[sex] if ph_cv[("commonvoice", k)] == "confirm"]
        for sex in ("F", "M")
    }
    ids_for = lambda sp: ids_conf if sp in SHRUNK else ids_all
    ids = ids_all
    out["counts"]["refs_phase"] = {
        c: sum(r["corpus"] == c for r, _ in ref_ph)
        for c in ("librispeech", "vctk", "commonvoice")
    }
    out["counts"]["refs_phase_with_embedding"] = sum(
        r["_emb"] is not None for r, _ in ref_ph
    )
    out["counts"]["cv_speakers_with_embedding"] = sum(
        ("commonvoice", k) in emb_of for s in ids for k in ids[s]
    )

    # ---------------- T1 (primary): reliability of a k-session mean against one later disjoint session
    L += [
        "## T1 Reliability of a k-session mean (primary: k sessions against the next, disjoint session; within sex)",
        "",
        "Per space and k: speakers; R_k [95%]; verdict. R_k = sum of between-speaker covariances of the k-mean A with the later session B "
        "/ sum of variances of A (the share of the k-mean's spread that is the person).",
        "",
    ]
    t1 = {}
    md = []
    for sp, label in SPACES:
        row = [label]
        for k in KS:
            for sex in ("F", "M"):
                pairs = []
                for i in ids_for(sp)[sex]:
                    d = k_vs_1(us[i], k)
                    if d:
                        pairs.append(t1_pair(geo, sp, d, k))
                n = len(pairs)
                if n < 10:
                    t1[f"{sp}/k{k}/{sex}"] = {"n": n, "verdict": "not scorable"}
                    row.append(f"{n}; not scorable")
                    continue
                R, Rci = rel_kv1(pairs, rng)
                verdict, why = r_verdict(n, R, Rci, None)
                t1[f"{sp}/k{k}/{sex}"] = {
                    "n": n,
                    "R": R,
                    "R_ci": Rci,
                    "verdict": verdict,
                    "why": why,
                }
                row.append(f"{n}; {V.f(R)} {V.ci(Rci)}; {verdict}")
        md.append(row)
    MD.table(L, ["space"] + [f"k{k} {s}" for k in KS for s in ("F", "M")], md)
    passing = {
        (sp, k): all(t1[f"{sp}/k{k}/{s}"].get("verdict") == "pass" for s in ("F", "M"))
        for sp, _ in SPACES
        for k in KS
    }
    m_only = {
        (sp, k): t1[f"{sp}/k{k}/M"].get("verdict") == "pass"
        and t1[f"{sp}/k{k}/F"].get("verdict") == "not scorable"
        for sp, _ in SPACES
        for k in KS
    }
    out["t1"] = t1
    L += [
        "Both sexes pass: "
        + ("; ".join(f"{sp} k{k}" for (sp, k), ok in passing.items() if ok) or "none"),
        "",
        "M passes, F not scorable: "
        + ("; ".join(f"{sp} k{k}" for (sp, k), ok in m_only.items() if ok) or "none"),
        "",
    ]

    # same speakers at every k (4+ usable sessions; B = the 4th of the last 4, A = the 1, 2 or 3 before): R_k and Spearman-Brown from k = 1
    L += [
        "Same speakers at every k (4+ usable sessions; B = the last, A = the 1, 2, 3 sessions before it): R_k, and Spearman-Brown from R_1",
        "",
    ]
    md = []
    out["common_subset"] = {}
    for sp, label in SPACES:
        row = [label]
        for sex in ("F", "M"):
            sub = [i for i in ids_for(sp)[sex] if len(us[i]) >= 4]
            if len(sub) < 10:
                row.append(f"n {len(sub)}")
                continue
            Rs = {
                k: rel_kv1(
                    [
                        t1_pair(geo, sp, k_vs_1(us[i][-4:][-(k + 1) :], k), k)
                        for i in sub
                    ]
                )
                for k in KS
            }
            out["common_subset"][f"{sp}/{sex}"] = {
                "n": len(sub),
                **{f"R_k{k}": Rs[k] for k in KS},
            }
            row.append(
                f"n {len(sub)}: "
                + ", ".join(
                    f"{V.f(Rs[k])} (SB {V.f(spearman_brown(Rs[1], k))})" for k in KS
                )
            )
        md.append(row)
    MD.table(L, ["space", "F: R k1, k2, k3", "M: R k1, k2, k3"], md)

    # ---------------- T1b (secondary, descriptive): two disjoint sets of k sessions each; R (ANOVA), displacement ratio
    L += [
        "## T1b Two disjoint sets of k sessions each (secondary; the last 2k usable sessions)",
        "",
        "Per space and k: speakers; R [95%]; displacement ratio.",
        "",
    ]
    pairs_of = {}
    md = []
    out["t1b"] = {}
    for sp, label in SPACES:
        row = [label]
        for k in KS:
            for sex in ("F", "M"):
                pairs = []
                for i in ids_for(sp)[sex]:
                    d = disjoint_sets(us[i], k)
                    if d:
                        pairs.append(
                            (set_pos(geo, sp, d[0], k), set_pos(geo, sp, d[1], k))
                        )
                pairs_of[(sp, k, sex)] = pairs
                n = len(pairs)
                if n < 10:
                    row.append(f"{n}")
                    continue
                R, Rci = MD.reliability([np.array(p) for p in pairs], rng)
                disp = MD.displacement_ratio(pairs) if sp != "x" else None
                out["t1b"][f"{sp}/k{k}/{sex}"] = {
                    "n": n,
                    "R": R,
                    "R_ci": Rci,
                    "disp": disp,
                }
                row.append(f"{n}; {V.f(R)} {V.ci(Rci)}; {V.f(disp)}")
        md.append(row)
    MD.table(L, ["space"] + [f"k{k} {s}" for k in KS for s in ("F", "M")], md)

    # neighbour stability: the 10 nearest LibriSpeech + VCTK reference voices of this phase from set A and from set B
    pool = [(r, pl) for r, pl in ref_ph if r["corpus"] in MD.REF_CORPORA]
    L += [
        "Neighbour stability: share of the 10 nearest reference voices (round-1 confirm LibriSpeech + VCTK) in common between sets A and B:",
        "",
    ]
    md = []
    out["neighbour_stability"] = {}
    for sp, label in SPACES:
        if sp == "x":
            continue
        X = np.array([pl.at(geo, sp, ref=True) for _, pl in pool])
        row = [label]
        for k in KS:
            for sex in ("F", "M"):
                pairs = pairs_of[(sp, k, sex)]
                if len(pairs) < 5:
                    row.append("n/a")
                    continue
                A = MD.knn(X, np.array([a for a, _ in pairs]), K)
                B = MD.knn(X, np.array([b for _, b in pairs]), K)
                sh = [len(set(a) & set(b)) / K for a, b in zip(A, B)]
                c = MD.boot(lambda it: float(np.mean(it)), sh, rng)
                out["neighbour_stability"][f"{sp}/k{k}/{sex}"] = (float(np.mean(sh)), c)
                row.append(f"{V.f(np.mean(sh))} {V.ci(c)}")
        md.append(row)
    MD.table(L, ["space"] + [f"k{k} {s}" for k in KS for s in ("F", "M")], md)

    # ---------------- T2 corpus shift of the drawing coordinates (cues: round 1)
    L += [
        "## T2 Corpus shift of x, y1, y2 (Common Voice phase speakers, mean over usable sessions, against all dev reference speakers)",
        "",
    ]
    md = []
    out["t2"] = {}
    for name, sp, j in (("x", "x", 0), ("y1", "b1", 1), ("y2", "b2", 1)):
        for corrected in (False, True):
            cv = []
            groups_sd = {"F": [], "M": []}
            for sex in ("F", "M"):
                for i in ids[sex]:
                    S = us[i]
                    if not S:
                        continue
                    vals = []
                    for s in S:
                        zf = s.p.z - (model.delta["commonvoice"] if corrected else 0)
                        vals.append(geo.pos(sp, zf, s.p.pf, s.s.z, s.s.pf)[j])
                    cv.append(
                        (
                            sex,
                            float(np.mean([s.p.f0_st for s in S])),
                            float(np.mean(vals)),
                        )
                    )
                    if len(vals) >= 2:
                        groups_sd[sex].append(np.array(vals))
            for corp in MD.REF_CORPORA:
                ref = []
                for r, pl in rpl:
                    if r["corpus"] != corp or not math.isfinite(pl.p.f0_st):
                        continue
                    zf = pl.p.z if corrected else pl.p.z + model.delta[corp]
                    ref.append(
                        (
                            r["_sex"],
                            pl.p.f0_st,
                            geo.pos(sp, zf, pl.p.pf, pl.s.z, pl.s.pf)[j],
                        )
                    )
                oks, cells = [], []
                for sex in ("F", "M"):
                    sb = (
                        V.anova(groups_sd[sex])[1] if len(groups_sd[sex]) >= 5 else None
                    )
                    s = V.shift(cv, ref, sex, rng, sb) if sb else None
                    oks.append(V.shift_ok(s))
                    cells.append(
                        "n/a" if s is None else f"{V.f(s['shift'])} {V.ci(s['ci'])}"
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
    MD.table(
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

    # ---------------- T4 similarity on reference voices (k does not apply), with the channel control
    L += [
        "## T4 Similarity: ECAPA cosine of the 10 nearest voices (same corpus, both sexes), space - (c)",
        "",
    ]
    md, md_held, md_strat = [], [], []
    out["t4"] = {}
    for corp in ("librispeech", "vctk", "commonvoice"):
        P = [
            (r, pl)
            for r, pl in ref_ph
            if r["corpus"] == corp
            and r["_emb"] is not None
            and not np.isnan(pl.p.zraw).any()
        ]
        if len(P) < 3 * K:
            continue
        n = len(P)
        E = np.array([r["_emb"] for r, _ in P])
        E = E / np.linalg.norm(E, axis=1, keepdims=True)
        S = E @ E.T
        np.fill_diagonal(S, np.nan)
        rand = float(np.nanmean(S))
        ceil = float(np.sort(np.where(np.isnan(S), -np.inf, S), axis=1)[:, -K:].mean())
        X = {
            sp: np.array([pl.at(geo, sp, ref=True) for _, pl in P])
            for sp in SIM_SPACES + ("c",)
        }
        nns = {sp: MD.knn(X[sp], X[sp], K, True) for sp in X}
        sims = {
            sp: np.array([np.nanmean(S[i, nns[sp][i]]) for i in range(n)]) for sp in X
        }
        res = {"n": n, "random": rand, "ceiling": ceil}
        cells = [corp, n, f"{V.f(rand, 3)} / {V.f(ceil, 3)}", V.f(sims["c"].mean(), 3)]
        for sp in SIM_SPACES:
            d = sims[sp] - sims["c"]
            c = MD.boot(lambda it: float(np.mean(it)), list(d), rng)
            res[f"{sp}_minus_c"] = (float(d.mean()), c)
            res[f"sim_{sp}"] = float(sims[sp].mean())
            cells.append(f"{V.f(d.mean(), 4)} {V.ci(c, 4)}")
        md.append(cells)
        # channel control 1: neighbours restricted to the same recording-condition stratum
        snr = np.array([r["_ch"]["SNR"] for r, _ in P])
        edges = np.nanpercentile(snr, [100 / 3, 200 / 3])
        codes = {}
        st = np.array([codes.setdefault(stratum(r, edges), len(codes)) for r, _ in P])
        same = st[:, None] == st[None, :]
        np.fill_diagonal(same, False)
        ssims = {}
        for sp in ("c",) + SIM_SPACES:
            Y = X[sp]
            vals = np.full(n, np.nan)
            for i in range(n):
                cand = np.flatnonzero(same[i])
                if len(cand) < K:
                    continue
                dd = ((Y[cand] - Y[i]) ** 2).sum(1)
                vals[i] = np.nanmean(S[i, cand[np.argsort(dd)[:K]]])
            ssims[sp] = vals
        row = [corp, int(np.isfinite(ssims["c"]).sum())]
        for sp in SIM_SPACES:
            d = ssims[sp] - ssims["c"]
            d = d[np.isfinite(d)]
            c = (
                MD.boot(lambda it: float(np.mean(it)), list(d), rng)
                if len(d) >= 10
                else (float("nan"), float("nan"))
            )
            res[f"{sp}_minus_c_within_condition"] = (
                float(d.mean()) if len(d) else float("nan"),
                c,
            )
            row.append(f"{V.f(d.mean() if len(d) else None, 4)} {V.ci(c, 4)}")
        md_strat.append(row)
        # channel control 2: are model-space neighbours closer on channel descriptors? (and held-out voice descriptors)
        for h in CHANNEL + MD.HELD_OUT:
            vals = np.array(
                [r["_ch"][h] if h in CHANNEL else pl.p.extra[h] for r, pl in P]
            )
            sd = np.nanstd(vals)
            if not sd > 0:
                continue
            diff = {
                sp: np.array(
                    [
                        np.nanmean(np.abs(vals[nns[sp][i]] - vals[i])) / sd
                        if math.isfinite(vals[i])
                        else np.nan
                        for i in range(n)
                    ]
                )
                for sp in ("c", "as", "a3s")
            }
            cells = [corp, h, V.f(np.nanmean(diff["c"]))]
            for sp in ("as", "a3s"):
                dd = diff[sp] - diff["c"]
                dd = dd[np.isfinite(dd)]
                c = MD.boot(lambda it: float(np.mean(it)), list(dd), rng)
                res[f"held_{h}_{sp}_minus_c"] = (float(dd.mean()), c)
                cells.append(f"{V.f(dd.mean(), 3)} {V.ci(c, 3)}")
            md_held.append(cells)
        out["t4"][corp] = res
    MD.table(
        L,
        ["pool", "n", "random / ceiling", "(c) sim"]
        + [f"{LABEL[s]} - (c)" for s in SIM_SPACES],
        md,
    )
    L += [
        "Channel control 1: neighbours only among voices of the same recording-condition stratum (subset family, native-rate class, SNR tercile):",
        "",
    ]
    MD.table(L, ["pool", "n"] + [f"{LABEL[s]} - (c)" for s in SIM_SPACES], md_strat)
    L += [
        "Channel control 2 and held-out descriptors: mean |difference| to the 10 neighbours in pool SD units ((c); space - (c) [95%]; negative = closer):",
        "",
    ]
    MD.table(L, ["pool", "descriptor", "(c)", "(a-s) - (c)", "(a3-s) - (c)"], md_held)

    # ---------------- T4u: neighbours of a Common Voice speaker placed from k sessions (set B), among the round-1 confirm Common Voice references
    L += [
        "## T4u Neighbours of a user placed from k sessions (descriptive): ECAPA cosine to the 10 nearest Common Voice reference voices",
        "",
    ]
    cvref = [
        (r, pl)
        for r, pl in ref_ph
        if r["corpus"] == "commonvoice" and r["_emb"] is not None
    ]
    md = []
    out["t4u"] = {}
    if len(cvref) >= 3 * K:
        E = np.array([r["_emb"] for r, _ in cvref])
        E = E / np.linalg.norm(E, axis=1, keepdims=True)
        row_of = {}
        for j, (r, _) in enumerate(cvref):
            row_of.setdefault(str(r["speaker"]), []).append(j)
        Xr = {
            sp: np.array([pl.at(geo, sp, ref=True) for _, pl in cvref])
            for sp in ("c",) + MODEL_ORDER + ("b2",)
        }
        for k in KS:
            q = [
                i
                for s in ids
                for i in ids[s]
                if ("commonvoice", i) in emb_of and len(us[i]) >= k + 1
            ]
            if len(q) < 10:
                continue
            sims = {}
            for sp in Xr:
                vals = []
                for i in q:
                    e = emb_of[("commonvoice", i)]
                    e = e / np.linalg.norm(e)
                    y = set_pos(geo, sp, k_vs_1(us[i], k)[0], k)  # placed from A of T1
                    dd = ((Xr[sp] - y) ** 2).sum(1)
                    dd[row_of.get(i, [])] = np.inf
                    vals.append(float((E[np.argsort(dd)[:K]] @ e).mean()))
                sims[sp] = np.array(vals)
            row = [k, len(q), V.f(sims["c"].mean(), 3)]
            for sp in MODEL_ORDER + ("b2",):
                d = sims[sp] - sims["c"]
                c = MD.boot(lambda it: float(np.mean(it)), list(d), rng)
                out["t4u"][f"{sp}/k{k}"] = (float(d.mean()), c)
                row.append(f"{V.f(d.mean(), 4)} {V.ci(c, 4)}")
            md.append(row)
    MD.table(
        L,
        ["k", "n", "(c) sim"] + [f"{LABEL[s]} - (c)" for s in MODEL_ORDER + ("b2",)],
        md,
    )

    # ---------------- T5 drawing faithfulness against the model spaces without the /s/ peak (descriptive)
    L += [
        "## T5 Drawing faithfulness (round-1 confirm reference voices, all corpora): 10-NN overlap / Spearman of distances",
        "",
    ]
    Z = [pl for _, pl in ref_ph]
    md = []
    out["t5"] = {}
    for hi in ("as", "a3s"):
        A = np.array([pl.at(geo, hi, ref=True) for pl in Z])
        na = MD.knn(A, A, K, True)
        row = [LABEL[hi]]
        for lo in ("b1", "b2", "c"):
            Xl = np.array([pl.at(geo, lo, ref=True) for pl in Z])
            nl = MD.knn(Xl, Xl, K, True)
            ov = float(np.mean([len(set(a) & set(b)) / K for a, b in zip(na, nl)]))
            n = len(Z)
            prs = rng.integers(0, n, (min(200000, n * (n - 1) // 2), 2))
            prs = prs[prs[:, 0] != prs[:, 1]]
            spr = MD.spearman(
                np.linalg.norm(A[prs[:, 0]] - A[prs[:, 1]], axis=1),
                np.linalg.norm(Xl[prs[:, 0]] - Xl[prs[:, 1]], axis=1),
            )
            out["t5"][f"{lo}_vs_{hi}"] = {"overlap": ov, "spearman": spr, "n": n}
            row.append(f"{V.f(ov)} / {V.f(spr)}")
        md.append(row)
    MD.table(L, ["full space", "(x, y1)", "(x, y2)", "(c)"], md)

    # ---------------- decision inputs
    dec = {"k_min": None, "space": None}
    for k in KS:
        for sp in MODEL_ORDER:
            if passing[(sp, k)]:
                dec = {"k_min": k, "space": sp}
                break
        if dec["space"]:
            break
    dec["m_passes_f_not_scorable"] = [
        f"{sp} k{k}" for (sp, k), ok in m_only.items() if ok
    ]
    dec["drawing_b2_passes_at"] = [k for k in KS if passing[("b2", k)]]
    dec["c_passes_at"] = [k for k in KS if passing[("c", k)]]
    out["decision_inputs"] = dec
    L += [
        "## Decision inputs (registered rule applied mechanically; the corpus rule and similarity qualifier are in the results document)",
        "",
        "```",
        json.dumps(dec, indent=1),
        "```",
        "",
        "## Embedding inputs (sha256)",
        "",
        "```",
        json.dumps(emb_sha, indent=1),
        "```",
        "",
    ]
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
    ap.add_argument("--phase", choices=["counts", "explore", "confirm"], required=True)
    ap.add_argument("--repo", default=str(HERE.parent))
    ap.add_argument("--model", default=str(HERE / "m3" / "m3_model.json"))
    ap.add_argument("--frozen-params", default=str(HERE / "m3" / "frozen_params.json"))
    ap.add_argument(
        "--frozen",
        default=str(HERE / "map_dimensions_frozen.json"),
        help="round 1 frozen file (Sigma_e, y1, session sha256)",
    )
    ap.add_argument(
        "--frozen2", help="round 2 frozen file (embedding sha256); required for confirm"
    )
    ap.add_argument(
        "--prereg",
        default=str(HERE.parent / "docs" / "research" / "prereg-map-dimensions-2.md"),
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
