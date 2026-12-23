#!/usr/bin/env python3
"""Verdicts of the map-outlier audit (docs/research/prereg-map-outliers.md, map-outliers.md). Prints aggregates; the per-voice table goes to OUT.pkl
and stays private (label doubt is a judgement about single speakers).

  analyse.py ART_DIR LS.utterances.v3.jsonl.gz VCTK.utterances.v3.jsonl.gz PROPOSAL.json OUT.pkl

ART_DIR: the artifacts of map-outliers.yml (*.npz); PROPOSAL.json: output of clip_rule.py.
Finished study: the clips are the ones of the time, read from git, and clip_rule.py is in git too (957f304)."""

import glob, gzip, json, os, subprocess, sys, math, numpy as np, pandas as pd

R = (
    os.path.abspath(
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../..")
    )
    + "/"
)
sys.path.insert(0, R + "data/validation/scripts")
import vcommon as V

sp = V.load_splits()
rows = []
want = json.load(open(R + "data/heard/map_heard.v1.json"))["key"]
T = {}
for c in ("librispeech", "vctk"):
    for s, r in V.speaker_table(c, "v3").items():
        T[f"{c}/{s}"] = r
for k in want:
    r = T[k]
    u = r["cues"]
    q = r["quality"]
    rows.append(
        dict(
            key=k,
            label=sp[tuple(k.split("/"))]["label"],
            corpus=k.split("/")[0],
            P0=u["f0_median_hz"],
            P=u["f0g_median_hz"],
            S=u["scale"],
            slo=u["scale_ci95"][0],
            shi=u["scale_ci95"][1],
            ceil=u["scale_ceiling_hz"],
            m0=u["scale_m0avg"],
            creak=u["f0_creak_frac"],
            hum=u.get("hum_level_db"),
            snr=q["snr_db"],
            vconf=q["vowel_conf_mean"],
            ltp=r.get("libritts_p_majority"),
            ltps=r.get("libritts_p_sum"),
            speech=q["speech_s"],
        )
    )
v = pd.DataFrame(rows).set_index("key")
F = v.label == "F"
v["opF"] = F & (v.P < 150)
v["orF"] = F & (v.S < 1)
v["opM"] = ~F & (v.P > 165)
v["orM"] = ~F & (v.S > 1.03)
v["out"] = v[["opF", "orF", "opM", "orM"]].any(axis=1)
v["out0"] = (F & ((v.P0 < 150) | (v.S < 1))) | (~F & ((v.P0 > 165) | (v.S > 1.03)))
v["ung"] = (12 * np.log2(v.P0 / v.P)).abs() > 1
ctl = []
for (l, c), n in v[v.out].groupby(["label", "corpus"]).size().items():
    pool = sorted(
        v[(v.label == l) & (v.corpus == c) & ~v.out].index,
        key=lambda k: V.hkey("mapoutliers-control", k),
    )
    ctl += pool[:n]
v["ctl"] = v.index.isin(ctl)


def wmed(x, w):
    x = np.asarray(x, float)
    w = np.asarray(w, float)
    m = np.isfinite(x) & (w > 0)
    x, w = x[m], w[m]
    if not len(x):
        return np.nan
    o = np.argsort(x)
    c = np.cumsum(w[o])
    return x[o][np.searchsorted(c, c[-1] / 2)]


def clipval(g):
    """pooled (pitch Hz, ln s) of utterances: medians weighted by voiced frames / vowel tokens"""
    p = wmed(np.log(g.f0g), g.nf)
    w = g.ntok.to_numpy(float)
    s = np.log(g.s.to_numpy(float))
    m = np.isfinite(s) & (w > 0)
    return math.exp(p), (np.average(s[m], weights=w[m]) if m.any() else np.nan)


from scipy.stats import binom
import re

art, _ls, _vc, prop, OUT = sys.argv[1:6]
tabs = {"librispeech": _ls, "vctk": _vc}
wanted = set(want)
spk = re.compile(rb'"speaker":"([^"]+)"').search
UR = []
for c in ("vctk", "librispeech"):
    for l in gzip.open(tabs[c], "rb"):
        k = f"{c}/{spk(l).group(1).decode()}"
        if k not in wanted:
            continue  # locked folds are skipped unparsed
        r = json.loads(l)
        q = r.get("quality") or {}
        u = r.get("cues") or {}
        ci = u.get("scale_ci95") or [None, None]
        UR.append(
            (
                k,
                r["utt"],
                r["status"],
                q.get("duration_s"),
                q.get("snr_db"),
                q.get("clip_frac"),
                q.get("vowel_conf_mean"),
                u.get("f0_median_hz"),
                u.get("f0g_median_hz"),
                u.get("f0g_uncensored_frames"),
                u.get("scale"),
                ci[0],
                ci[1],
                u.get("scale_ceiling_hz"),
                q.get("n_vowel_tokens"),
            )
        )
ud = pd.DataFrame(
    UR,
    columns="key utt status dur snr clip vconf f0 f0g nf s slo shi ceil ntok".split(),
)

sel = json.loads(
    subprocess.check_output(
        ["git", "-C", R, "show", "957f304:data/clips/selection.v2.json"]
    )
)["clips"]
du = ud.set_index("utt")
v["cP"], v["cS"] = zip(*[clipval(du.loc[sel[k]["parts"]]) for k in v.index])
v["dP"] = 12 * np.log2(v.cP / v.P)
v["dS"] = v.cS - np.log(v.S)
K = []
H = []
A = []
B = []
E = []
TL = []
TU = []
TF = []
off = 0
C = None
for f in sorted(glob.glob(art + "/**/*.npz", recursive=True)):
    z = np.load(f)
    if "clips" in f:
        C = z
        continue
    K += [k.split("\t") for k in z["keys"]]
    H.append(z["hist"])
    A.append(z["agree"])
    B.append(z["band"])
    E.append(z["emb"])
    TL.append(z["tok_label"])
    TU.append(z["tok_utt"] + off)
    TF.append(z["tok_f"])
    off += len(z["keys"])
H = np.concatenate(H).astype(float)
A = np.concatenate(A)
B = np.concatenate(B)
E = np.concatenate(E)
TL = np.concatenate(TL)
TU = np.concatenate(TU)
TF = np.concatenate(TF)
E /= np.linalg.norm(E, axis=1, keepdims=True)
key = np.array([k[0] for k in K])
utt = np.array([k[1] for k in K])
role = np.array([k[2] for k in K])
print(len(K), "utts", len(set(key)), "voices", len(TL), "tokens")
NB = H.shape[2]
rng = np.random.default_rng(1)


def med(h):  # semitones re 100 Hz; h [...,NB]
    c = np.cumsum(h, -1)
    t = c[..., -1:] / 2
    i = np.argmax(c >= t, -1)
    prev = np.where(
        i > 0, np.take_along_axis(c, np.maximum(i - 1, 0)[..., None], -1)[..., 0], 0
    )
    hi = np.take_along_axis(h, i[..., None], -1)[..., 0]
    with np.errstate(all="ignore"):
        r = (i + (t[..., 0] - prev) / hi) * 0.25 + 12 * math.log2(0.6)
    return np.where(c[..., -1] >= 100, r, np.nan)


st = lambda x: 12 * np.log2(x / 100)
v = v[v.index.isin(set(key))]
idx = {k: np.where((key == k) & (role != "newclip"))[0] for k in set(key)}
rows = {}
for k in v.index:
    if k not in idx:
        continue
    i = idx[k]
    h = H[i]
    t = med(h.sum(0))
    ref = np.nanmedian(t[1:])
    tr = t[1:]
    d = np.abs(tr[:, None] - tr[None, :])[np.triu_indices(3, 1)]
    settled = np.nansum(d <= 1) >= 1
    b = np.array([med(h[rng.integers(0, len(i), len(i))].sum(0)) for _ in range(200)])
    rb = np.nanmedian(b[:, 1:], 1)
    ps, p0 = st(v.P[k]), st(v.P0[k])
    lo, hi = (
        np.nanpercentile(rb, [2.5, 97.5]) if np.isfinite(rb).any() else (np.nan, np.nan)
    )

    def cls(p):
        if not settled:
            return "unsettled"
        if p - hi > 1 or p - lo < -1:
            a = abs(p - ref)
            return "octave" if 10.5 <= a <= 13.5 else "floor" if p < st(75) else "other"
        return ""

    a = np.nanmean(A[i], 0) if len(i) else np.full((3, 3), np.nan)
    rows[k] = dict(
        pp=t[0],
        praat=t[1],
        reaper=t[2],
        swift=t[3],
        ref=ref,
        settled=settled,
        dref=ps - ref,
        dref0=p0 - ref,
        c1=cls(ps),
        c1_0=cls(p0),
        octdn=np.nanmax(a[:, 1]),
        octup=np.nanmax(a[:, 2]),
        nfr=h[:, 1].sum(),
        band=(B[i] > 0).mean(),
        band7=((B[i] > 0) & (B[i] < 7000)).mean(),
    )
v = v.join(pd.DataFrame(rows).T.infer_objects())
# embeddings
thr = 0.511
sims = {}
for k in v.index:
    i = idx.get(k, [])
    n = len(i)
    if n < 4:
        continue
    s = E[i].sum(0)
    c = s - E[i]
    c /= np.linalg.norm(c, axis=1, keepdims=True)
    q = (c * E[i]).sum(1)
    sims[k] = q
    low = (q < thr).sum()
    v.loc[k, ["nlow", "nutt", "mincos", "medcos"]] = [low, n, q.min(), np.median(q)]
    v.loc[k, "multi"] = low > binom.ppf(0.999, n, 0.0048)
    cl = role[i] == "clip"
    body = E[i][~cl].sum(0)
    body /= np.linalg.norm(body)
    v.loc[k, "clipcos"] = (E[i][cl] @ body).min() if cl.any() else np.nan
cen = np.array([E[idx[k]].sum(0) for k in v.index])
cen /= np.linalg.norm(cen, axis=1, keepdims=True)
S = cen @ cen.T
np.fill_diagonal(S, -1)
nn = np.argsort(-S, 1)[:, :20]
lab = (v.label == "F").to_numpy()
v["knn"] = (lab[nn] == lab[:, None]).mean(1)
# published clip file
if C is not None:
    ck = [x.split("\t")[0] for x in C["keys"]]
    t = med(C["hist"].astype(float))
    e = C["emb"] / np.linalg.norm(C["emb"], axis=1, keepdims=True)
    cd = pd.DataFrame(
        dict(
            fp=np.nanmedian(t[:, 1:], 1),
            fsp=np.nanmax(t[:, 1:], 1) - np.nanmin(t[:, 1:], 1),
        ),
        index=ck,
    )
    cp = {k: e[i] for i, k in enumerate(ck)}
    v = v.join(cd)
    v["filecos"] = [
        cp[k]
        @ (lambda b: b / np.linalg.norm(b))(E[idx[k]][role[idx[k]] == "body"].sum(0))
        for k in v.index
    ]
# formants
CE = np.arange(4000, 7001, 250)
ok = np.isfinite(TF[:, :, :3]).all(2)
LF = np.log(TF)
tk = pd.DataFrame(dict(key=key[TU], u=TU, l=TL))
tk["b"] = role[TU] != "newclip"
cells = {}


def cell(k, l, ii):
    best = None
    for c in range(len(CE)):
        j = ii[ok[ii, c]]
        if len(j) < 5 or len(j) < 0.7 * len(ii):
            continue
        q = LF[j, c, 0].var() + LF[j, c, 1].var()
        if best is None or q < best[0]:
            best = (q, c, j)
    return best


for (k, l), g in tk[tk.b].groupby(["key", "l"]):
    if len(g) < 5:
        continue
    b = cell(k, l, g.index.to_numpy())
    if b:
        cells[(k, l)] = (b[1], b[2])
ks = list(v.index)
ls = sorted({l for _, l in cells})
ki = {k: i for i, k in enumerate(ks)}


def fitS(M):  # M[voice,vowel,3] additive voice term, robust (median polish)
    m = np.nanmedian(M, 0)
    s = np.zeros(len(M))
    for _ in range(30):
        s = np.nanmedian((M - m).reshape(len(M), -1), 1)
        m = np.nanmedian(M - s[:, None, None], 0)
    s -= 0
    return s, m


M = np.full((len(ks), len(ls), 3), np.nan)
for (k, l), (c, j) in cells.items():
    M[ki[k], ls.index(l)] = np.median(LF[j, c, :3], 0)
s1, mu = fitS(M)
y = np.log(v.S.to_numpy())


def line(x, y):
    m = np.isfinite(x) & np.isfinite(y)
    a, b = np.polyfit(x[m], y[m], 1)
    for _ in range(20):
        r = y - a * x - b
        sd = 1.4826 * np.nanmedian(np.abs(r - np.nanmedian(r)))
        m2 = m & (np.abs(r) < 3 * sd)
        a, b = np.polyfit(x[m2], y[m2], 1)
    return a, b


a, b = line(s1, y)
v["sI"] = a * s1 + b
v["Q"] = y - v.sI
sd = 1.4826 * np.nanmedian(np.abs(v.Q - v.Q.median()))
print(
    "resonance line",
    a,
    b,
    "robust sd",
    sd,
    "r",
    np.corrcoef(s1[np.isfinite(s1)], y[np.isfinite(s1)])[0, 1],
)
v["nvow"] = np.isfinite(M[:, :, 0]).sum(1)
for f in range(3):
    sf = np.nanmedian(M[:, :, f] - mu[:, f], 1)
    af, bf = line(sf, y)
    v[f"Q{f + 1}"] = y - (af * sf + bf)
    print("F", f + 1, "slope", af, "sd", 1.4826 * np.nanmedian(np.abs(v[f"Q{f + 1}"])))
# bootstrap by utterance (chosen ceiling and norms held)
by = {}
for (k, l), (c, j) in cells.items():
    by.setdefault(k, []).append((ls.index(l), c, j))
for k in ks:
    if k not in by:
        continue
    U = np.unique(np.concatenate([TU[j] for _, _, j in by[k]]))
    R_ = []
    X = [(vi, LF[j, c, :3], np.searchsorted(U, TU[j])) for vi, c, j in by[k]]
    for _ in range(200):
        w = np.bincount(rng.integers(0, len(U), len(U)), minlength=len(U))
        o = []
        for vi, x, u in X:
            r = np.repeat(x, w[u], 0)
            if len(r):
                o.append(np.median(r, 0) - mu[vi])
        R_.append(np.median(np.concatenate(o)))
    l, h = np.percentile(R_, [2.5, 97.5])
    v.loc[k, ["Qlo", "Qhi"]] = [
        math.log(v.S[k]) - (a * h + b),
        math.log(v.S[k]) - (a * l + b),
    ]
q = v.Q.abs()
v["c2"] = np.where(
    v.sI.isna(),
    "unmeasured",
    np.where(
        (q > max(0.05, 3 * sd)) & ((v.Qlo > 0) | (v.Qhi < 0)),
        "misread",
        np.where((q > max(0.05, 2 * sd)), "possible", ""),
    ),
)
v["c3"] = (v.dP.abs() > 3.8) | (v.dS.abs() > math.log(1.076))
v["c3t"] = (v.dP.abs() > 2) | (v.dS.abs() > 0.05)
v["c3v"] = v.clipcos < thr
v["label_doubt"] = ((v.label == "F") != (v.ltp == "F")) & ~v.ltp.isin(["F", "M"]) & (
    v.knn < 0.5
) | (v.ltp.isin(["F", "M"]) & (v.ltp != v.label))

for n, g in (
    ("all", v),
    ("ordinary", v[~v.out]),
    ("out", v[v.out]),
    ("ctl", v[v.ctl]),
    ("ung", v[v.ung]),
):
    print("\n", n, len(g))
    print(
        " c1", g.c1.value_counts().to_dict(), "shipped", g.c1_0.value_counts().to_dict()
    )
    print(
        " c2",
        g.c2.value_counts().to_dict(),
        "| c3 reg",
        g.c3.sum(),
        "tight",
        g.c3t.sum(),
        "other voice",
        g.c3v.sum(),
        "| multi",
        (g.multi == True).sum(),
        "| label doubt",
        g.label_doubt.sum(),
    )
    print(
        " |dref| med %.2f p95 %.2f; |Q| med %.3f p95 %.3f"
        % (
            g.dref.abs().median(),
            g.dref.abs().quantile(0.95),
            g.Q.abs().median(),
            g.Q.abs().quantile(0.95),
        )
    )
# new clips (proposal of clip_rule.py) measured on audio
pr = json.load(open(prop))
ui = {(k, u): i for i, (k, u) in enumerate(zip(key, utt))}
ro = []
sel = json.loads(
    subprocess.check_output(
        ["git", "-C", R, "show", "957f304:data/clips/selection.v2.json"]
    )
)["clips"]
for k in v.index:
    r = {}
    for n, ps in (("old", sel[k]["parts"]), ("new", pr[k]["parts"])):
        i = [ui[(k, u)] for u in ps if (k, u) in ui]
        if not i:
            continue
        t = np.nanmedian(med(H[i].sum(0))[1:])
        b = E[[j for j in idx[k] if j not in i and role[j] == "body"]].sum(0)
        b /= np.linalg.norm(b)
        # resonance of the clip from Praat at the voice's own ceilings
        s = []
        for vi, l in enumerate(ls):
            if (k, l) in cells:
                c = cells[(k, l)][0]
                j = np.where(np.isin(TU, i) & (TL == l))[0] if False else None
        r[n + "P"] = t - st(v.P[k])
        r[n + "cos"] = (E[i] @ b).min()
    ro.append(r)
v = v.join(pd.DataFrame(ro, index=v.index))
# ungated against gated on the same sampled utterances (trackers inside speech)
d = ud.set_index("utt")
ug = []
for k in v.index[v.ung]:
    for i in idx[k]:
        t = np.nanmedian(med(H[i])[1:])
        r = d.loc[utt[i]]
        if np.isfinite(t) and r.f0 and r.f0g:
            ug.append((k, st(r.f0) - t, st(r.f0g) - t))
ug = pd.DataFrame(ug, columns=["key", "raw", "gated"])
g = ug.groupby("key")
print(
    "ungated check, mean |diff| per voice: raw %.2f gated %.2f"
    % (
        g.raw.apply(lambda x: x.abs().mean()).median(),
        g.gated.apply(lambda x: x.abs().mean()).median(),
    )
)
w = g.raw.apply(lambda x: x.abs().mean()) - g.gated.apply(lambda x: x.abs().mean())
print(
    " gated nearer in",
    (w > 0.05).sum(),
    "same",
    (w.abs() <= 0.05).sum(),
    "worse",
    (w < -0.05).sum(),
)
pass
q = v[v.ung]
print(" pooled: gated nearer", (q.dref.abs() < q.dref0.abs()).sum(), len(q))
# utterance-level scale
dd = ud
dd = dd[(dd.s > 0) & (dd.ntok > 0)]
dd["l"] = np.log(dd.s)
v["sU"] = dd.groupby("key").apply(lambda g: np.average(g.l, weights=g.ntok))
v["sUsd"] = dd.groupby("key").l.std()
v["dU"] = np.log(v.S) - v.sU
v["dm0"] = np.log(v.S) - np.log(v.m0)

print(
    "new clip",
    v[["oldP", "newP"]].abs().describe(percentiles=[0.5, 0.95]).round(2).to_string(),
    (v.oldP.abs() > 3.8).sum(),
    (v.newP.abs() > 3.8).sum(),
    (v.oldP.abs() > 2).sum(),
    (v.newP.abs() > 2).sum(),
    "cos<thr",
    (v.oldcos < thr).sum(),
    (v.newcos < thr).sum(),
)
if "fp" in v:
    print(
        "clip file vs parts st",
        (v.fp - (v.oldP + st(v.P)))
        .abs()
        .describe(percentiles=[0.5, 0.95, 0.99])
        .round(2)
        .to_dict(),
        "file cos",
        v.filecos.quantile([0.001, 0.01, 0.5]).to_dict(),
        (v.filecos < thr).sum(),
    )


def clipS(k, ps):
    i = [ui[(k, u)] for u in ps if (k, u) in ui]
    o = []
    for vi, l in enumerate(ls):
        if (k, l) in cells:
            c = cells[(k, l)][0]
            g = tokby.get(k)
            j = g[np.isin(TU[g], i) & (TL[g] == l)]
            j = j[ok[j, c]]
            if len(j):
                o.append(LF[j, c, :3] - mu[vi])
    return np.median(np.concatenate(o)) if o else np.nan


tokby = {k: g.index.to_numpy() for k, g in tk.groupby("key")}
sv = pd.Series(s1, index=ks)
for n, f in (("old", lambda k: sel[k]["parts"]), ("new", lambda k: pr[k]["parts"])):
    v[n + "S"] = [clipS(k, f(k)) - sv[k] for k in v.index]
print(
    "clip resonance, Praat, clip minus voice",
    v[["oldS", "newS"]].abs().describe(percentiles=[0.5, 0.95]).round(3).to_string(),
    (v.oldS.abs() > 0.0733).sum(),
    (v.newS.abs() > 0.0733).sum(),
)
v["conf"] = (
    (v.c2 == "misread")
    & (np.sign(v.dm0) == np.sign(v.Q))
    & (v.dm0.abs() >= v.Q.abs() / 2)
)
print(
    "confirmed by m0avg",
    v.conf.sum(),
    "outliers",
    (v.conf & v.out).sum(),
    "by label",
    v[v.conf].label.value_counts().to_dict(),
)
print(
    "newcos",
    (v.newcos < thr).sum(),
    "multi & new",
    ((v.multi == True) & (v.newcos < thr)).sum(),
    "exist excluded? min knn",
    v.knn.min(),
    (v.knn < 0.5).sum(),
)
print("chi mis res", (v.c2 == "misread").groupby(v.out).mean())
print(
    "new clips: pipeline same", sum(pr[k]["parts"] == sel[k]["parts"] for k in v.index)
)
v["clipkeep"] = [pr[k]["parts"] == sel[k]["parts"] for k in v.index]
v["newparts"] = [",".join(pr[k]["parts"]) for k in v.index]
v.to_pickle(OUT)
