"""Per-vowel scoring of the whole-vowel study (docs/research/prereg-live-vowels-3.md): from frame posteriors to one resonance value per vowel, against
the value the same measurement gives with the true label and boundaries. Prints and writes pooled figures only.
   w3_eval.py explore STREAMS OUT.json --model NAME=livevowel.bin [--model ...] [--sweep]
   w3_eval.py recorded STREAMS --cmudict FILE    the recorded path on the same audio (<cond>/<spk>.rec.f32)
   w3_eval.py confirm STREAMS OUT.json --model old=livevowel.bin --model new=FILE    the registered table and its criteria
   w3_eval.py check STREAMS ARM [the models as for confirm] [--cv-list FILE]    speakers, streams and, with models, posteriors and every
                         row before confirm; judges nothing
   w3_eval.py text STREAMS OUT.json (as for confirm)    the rows that need the text and the recorded path, after confirm
   w3_eval.py power STREAMS OUT.json ...         as confirm, on explore streams, and the power of the criteria (OUT_power.json)
   w3_eval.py lp STREAMS --model NAME=FILE       only the posteriors (<cond>/<spk>.NAME.lp)
STREAMS: w3_data.py `streams`/`held` output, with <cond>/<spk>.rec.f32 (the recorded path) when present.
A true vowel counts when its own interval can be measured (voiced and loud long enough); `right` = it gets a value within TOL of its true-label value."""

import argparse, glob, json, os, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import w3_criteria as CR

sys.path.insert(0, os.path.join(HERE, "../../crates/align/train"))
CLASSES = json.load(open(os.path.join(HERE, "../../crates/align/train/classes.json")))
CLASSES = CLASSES["classes"] if isinstance(CLASSES, dict) else CLASSES
VOW = ["aa", "ae", "ah", "ao", "eh", "er", "ih", "iy", "uh", "uw"]
VID = np.array([CLASSES.index(v) for v in VOW])
DIPH = [CLASSES.index(v) for v in ("aw", "ay", "ey", "ow", "oy")]
G = np.full(len(CLASSES), -1)
G[VID] = np.arange(10)
WV = os.path.join(HERE, "whole/target/release/vocalotl-wholevowel")
CLI = os.path.join(HERE, "../../crates/align/target/release/livevowel_cli")
COLS, TOL, NC = 25, 0.05, len(CLASSES)
TOLS = (0.03, 0.05, 0.075)
FEW = 10  # no public cell under this
# confirm speakers with streams (run 51204222538, counts only; EdAcc: 34 of 41 had 30 s that aligned)
SPEAKERS = dict(clean=60, phone=60, free=34, held=40)


class Stream:
    def __init__(s, root, arm, cond, spk):
        s.arm, s.cond, s.spk, s.base = arm, cond, spk, f"{root}/{arm}/{cond}/{spk}"
        z = np.load(f"{root}/{arm}/{spk}.npz")
        s.start, s.end, s.cls, s.sex = (
            z["start"],
            z["end"],
            z["cls"].astype(int),
            str(z["sex"]),
        )
        s.u0, s.u1, s.text = z["u0"], z["u1"], [str(t) for t in z["text"]]
        s.name = f"{arm}/{cond}"

    def audio(s):
        return np.fromfile(s.base + ".i16", np.int16).astype(np.float32) / 32768

    def lp(s, name):
        return np.fromfile(f"{s.base}.{name}.lp", np.float32).reshape(-1, NC)

    def sig(s):
        return np.fromfile(s.base + ".f0", np.float32)


def load(root):
    out = []
    for d in sorted(glob.glob(f"{root}/*/*/")):
        arm, cond = d.rstrip("/").split("/")[-2:]
        out += [
            Stream(root, arm, cond, os.path.basename(f)[:-4])
            for f in sorted(glob.glob(d + "*.i16"))
        ]
    return out


def posteriors(ss, name, model):
    with tempfile.TemporaryDirectory() as t:
        jobs = [[] for _ in range(4)]
        for i, s in enumerate(ss):
            jobs[i % 4].append(s)
        ps = []
        for k, j in enumerate(jobs):
            with open(f"{t}/{k}.tsv", "w") as f:
                for i, s in enumerate(j):
                    s.audio().tofile(f"{t}/{k}_{i}.f32")
                    f.write(f"{i}\t{t}/{k}_{i}.f32\n")
            os.makedirs(f"{t}/o{k}")
            ps.append(
                subprocess.Popen(
                    [CLI, model, f"{t}/{k}.tsv", f"{t}/o{k}"],
                    stdout=subprocess.PIPE,
                    text=True,
                )
            )
        for p in ps:
            print(name, p.communicate()[0].strip().split("\n")[-1])
            assert p.returncode == 0
        for k, j in enumerate(jobs):
            for i, s in enumerate(j):
                (
                    os.replace(f"{t}/o{k}/{i}.lp", f"{s.base}.{name}.lp")
                    if os.stat(t).st_dev == os.stat(os.path.dirname(s.base)).st_dev
                    else np.fromfile(f"{t}/o{k}/{i}.lp", np.float32).tofile(
                        f"{s.base}.{name}.lp"
                    )
                )


MIN_PIECE = [0.05]


def measure(ss, ivs, min_piece=None):
    """ivs: per stream (n, 2) start, end -> per stream (n, COLS)."""
    with tempfile.TemporaryDirectory() as t:
        with open(f"{t}/l.tsv", "w") as f:
            for i, (s, v) in enumerate(zip(ss, ivs)):
                if not os.path.exists(s.base + ".f32"):
                    s.audio().tofile(s.base + ".f32")
                np.asarray(v, np.float32).reshape(-1, 2).tofile(f"{t}/{i}.iv")
                f.write(f"{s.base}.f32\t{t}/{i}.iv\t{t}/{i}.out\t{s.base}.f0\n")
        subprocess.run(
            [
                WV,
                f"{t}/l.tsv",
                "--threads",
                "4",
                "--min-piece",
                str(min_piece or MIN_PIECE[0]),
            ],
            check=True,
        )
        return [
            np.fromfile(f"{t}/{i}.out", np.float32).reshape(-1, COLS)
            for i in range(len(ss))
        ]


def recorded(ss, cmudict):
    """The recorded path (known text) on every utterance of the streams -> <spk>.rec.f32 rows (start, end, vowel) in stream time."""
    import wave

    with tempfile.TemporaryDirectory() as t:
        jobs = []
        for i, s in enumerate(ss):
            x = np.fromfile(s.base + ".i16", np.int16)
            for j, (a, b) in enumerate(zip(s.u0, s.u1)):
                with wave.open(f"{t}/{i}_{j}.wav", "wb") as w:
                    w.setnchannels(1)
                    w.setsampwidth(2)
                    w.setframerate(16000)
                    w.writeframes(
                        x[int(round(a * 16000)) : int(round(b * 16000))].tobytes()
                    )
                jobs.append((i, a, f"{t}/{i}_{j}", s.text[j]))
        with open(f"{t}/l.tsv", "w", encoding="utf-8") as f:
            f.writelines(f"{p}.wav\t{x}\t{p}.out\n" for _, _, p, x in jobs)
        subprocess.run([WV, f"{t}/l.tsv", "--recorded", cmudict], check=True)
        out = [[np.zeros((0, 3), np.float32)] for _ in ss]
        for i, a, p, _ in jobs:
            r = np.fromfile(p + ".out", np.float32).reshape(-1, 3)
            r[:, :2] += a
            out[i].append(r)
        for s, r in zip(ss, out):
            np.concatenate(r).astype(np.float32).tofile(s.base + ".rec.f32")
    print("recorded path on", len(jobs), "utterances")


def follow(ss, name, model, cmudict, lag, case):
    """The known text followed live over the labeller's posteriors -> per stream segments and weights as the decoders give, with the model's own
    label (Viterbi pieces, `free`) where the follower hears speech that is not the text. case: `read` (the sentences in order), `jumps` (the text
    lists them in another order, with one more that is never read), `off` (every fourth sentence read is missing from the text)."""
    with tempfile.TemporaryDirectory() as t:
        with open(f"{t}/l.tsv", "w", encoding="utf-8") as f:
            for i, s in enumerate(ss):
                q = [x.replace("|", " ") for x in s.text]
                if case == "jumps":
                    r = np.random.default_rng(i)
                    q = [q[k] for k in r.permutation(len(q))]
                    q.insert(int(r.integers(len(q) + 1)), ss[i - 1].text[0])
                if case == "off":
                    q = [x for k, x in enumerate(q) if k % 4 != 1]
                f.write(f"{s.base}.{name}.lp\t{'|'.join(q)}\t{t}/{i}.out\n")
        subprocess.run(
            [
                WV,
                f"{t}/l.tsv",
                "--follow",
                cmudict,
                "--prior",
                model,
                "--lag",
                str(lag),
            ],
            check=True,
        )
        return [
            np.fromfile(f"{t}/{i}.out", np.float32).reshape(-1, 3).astype(int)
            for i in range(len(ss))
        ]


def rust_segments(ss, name, model, **p):
    """The shipped search (crates/align vowelseg.rs) on the posteriors -> per stream segments, weights and the frame
    at which the held vowel of each segment began (-1: running speech)."""
    with tempfile.TemporaryDirectory() as t:
        with open(f"{t}/l.tsv", "w") as f:
            f.writelines(f"{s.base}.{name}.lp\t{t}/{i}.out\n" for i, s in enumerate(ss))
        o = [x for k, v in p.items() for x in (f"--{k}", str(v))]
        subprocess.run([WV, f"{t}/l.tsv", "--segments", model, *o], check=True)
        out = []
        for i in range(len(ss)):
            r = np.fromfile(f"{t}/{i}.out", np.float32).reshape(-1, 4).astype(int)
            r = r[G[r[:, 2]] >= 0]
            out.append((r[:, :2], onehot(G[r[:, 2]]), r[:, 3]))
        return out


def merge_follow(rows, free):
    """Vowels of the followed text; inside its garbage and nowhere else the free decoding's segments (their centre decides)."""
    seg, w = free[:2]
    keep = [(a, b, np.eye(10)[G[c]]) for a, b, c in rows if c >= 0 and G[c] >= 0]
    gar = [(a, b) for a, b, c in rows if c == -2]
    keep += [
        (a, b, x)
        for (a, b), x in zip(seg, w)
        if any(p <= (a + b) / 2 < q for p, q in gar)
    ]
    keep.sort(key=lambda r: r[0])
    return np.array([r[:2] for r in keep]).reshape(-1, 2), np.array(
        [r[2] for r in keep]
    ).reshape(-1, 10)


def values(m):
    """(n, COLS) -> value under each of the ten vowels (n, 10)."""
    f, h = m[:, 5:15], m[:, 15:25]
    return np.where(np.isfinite(f), 0.5 * f + 0.5 * h, h)


# ---- what is shown: running speech unfiltered; pieces of a held vowel (vowels that touch, 0.3 s or more) under a rule -------------------------
def halves(w, m):
    """The formant half and the harmonic half are within 15 % of each other under the piece's vowel."""
    j, k = np.arange(len(w)), w.argmax(1)
    with np.errstate(invalid="ignore"):
        return np.abs(m[j, 5 + k] - m[j, 15 + k]) <= np.log(1.15)


def shown(rule, hold, w, m):
    """Which pieces are shown. RULES for held pieces: `halves` = the two halves agree; `most` = more than half of the hold's pieces so far agree
    (the piece itself need not); `both` = both; `noaw` = the halves agree and the label is not "aw" (what a held "oo" is mostly taken for).
    `all` shows everything, `filter` asks for agreeing halves in running speech too."""
    if not len(w) or rule == "all":
        return np.ones(len(w), bool)
    ok = halves(w, m)
    if rule == "filter":
        return ok
    held = hold >= 0
    out = ~held | ok
    if rule in ("most", "both"):
        for h in np.unique(hold[held]):
            i = np.flatnonzero(hold == h)
            i = i[np.isfinite(values(m[i])[np.arange(len(i)), w[i].argmax(1)])]
            most = np.cumsum(ok[i]) > 0.5 * np.arange(1, len(i) + 1)
            out[i] = most & ok[i] if rule == "both" else most
    if rule == "noaw":
        out &= ~held | (w.argmax(1) != VOW.index("ao"))
    return out


RULES = ("halves", "most", "both", "noaw")
DISPLAY = "noaw"


# ---- decoders: lp (T, NC) -> segments (n, 2) in labeller frames [a, b) and weights over the ten vowels (n, 10) --------------------------------
def runs(lab):
    """[a, b) of the runs of equal lab >= 0."""
    e = np.flatnonzero(np.diff(np.concatenate([[-9], lab, [-9]])) != 0)
    return [(a, b, lab[a]) for a, b in zip(e[:-1], e[1:]) if lab[a] >= 0]


def onehot(k):
    return np.eye(10)[np.asarray(k, int)].reshape(-1, 10)


def dec_frames(lp, theta):
    am = lp.argmax(1)
    g = G[am]
    lab = np.where((g >= 0) & (np.exp(lp[np.arange(len(lp)), am]) >= theta), g, -1)
    r = runs(lab)
    return np.array([(a, b) for a, b, _ in r]).reshape(-1, 2), onehot(
        [k for *_, k in r]
    )


def bigram(streams_or_tables):
    c = np.full((NC, NC), 0.5)
    for seq in streams_or_tables:
        np.add.at(c, (seq[:-1], seq[1:]), 1)
    np.fill_diagonal(c, 0.5)
    return np.log(c / c.sum(1, keepdims=True))


def viterbi(lp, logA, prior, kappa, lm, alpha, dmin=3, stay=0.8):
    """State sequence (T,) of classes: HMM with dmin tied states per class, scores kappa (lp - alpha log prior), bigram weight lm."""
    s = kappa * (lp - alpha * prior)
    T = len(s)
    N = NC * dmin
    A = lm * logA + np.log(1 - stay)
    d = np.full((NC, dmin), -1e9)
    d[:, 0] = s[0]
    bp_e = np.empty((T, NC), np.int16)
    bp_l = np.empty(
        (T, NC), bool
    )  # last state: came from the state before (True) or stayed
    ls = np.log(stay)
    for t in range(1, T):
        x = d[:, -1][:, None] + A
        e = x.argmax(0)
        bp_e[t] = e
        n = np.empty_like(d)
        n[:, 0] = x[e, np.arange(NC)]
        n[:, 1:-1] = d[:, :-2]
        adv, st = d[:, -2], d[:, -1] + ls
        bp_l[t] = adv > st
        n[:, -1] = np.where(bp_l[t], adv, st)
        d = n + s[t][:, None]
    out = np.empty(T, int)
    c = int(d[:, -1].argmax())
    k = dmin - 1
    for t in range(T - 1, -1, -1):
        out[t] = c if t else c
        if t == 0:
            break
        if k == dmin - 1:
            k = dmin - 2 if bp_l[t, c] else k
        elif k > 0:
            k -= 1
        else:
            out[t] = c
            c = int(bp_e[t, c])
            k = dmin - 1
    return out


def seg_of_states(st, lp):
    """Runs of one class -> segments whose class is one of the ten vowels, with the posterior weights of the ten over the segment."""
    r = [(a, b, k) for a, b, k in runs(st) if G[k] >= 0]
    return np.array([(a, b) for a, b, _ in r]).reshape(-1, 2), onehot(
        [G[k] for *_, k in r]
    )


def soften(seg, lp, beta, mode):
    w = []
    for a, b in seg:
        q = lp[a:b][:, VID]
        z = beta * (q.mean(0) if mode == "log" else np.log(np.exp(q).mean(0) + 1e-9))
        z = np.exp(z - z.max())
        w.append(z / z.sum())
    return np.array(w).reshape(-1, 10)


def seg_time(seg):
    """Labeller frames -> interval: F0 frame k (10 ms k) takes labeller frame k - 1 (centred at 12.5 ms + 10 ms j)."""
    seg = np.asarray(seg, float).reshape(-1, 2)
    return np.stack([0.01 * (seg[:, 0] + 1) - 0.005, 0.01 * seg[:, 1] + 0.005], 1)


# ---- scoring -----------------------------------------------------------------------------------------------------------------------
class Truth:
    def __init__(t, ss):
        t.k = [np.flatnonzero(G[s.cls] >= 0) for s in ss]
        m = measure(ss, [np.stack([s.start[k], s.end[k]], 1) for s, k in zip(ss, t.k)])
        t.m = m
        t.lab = [G[s.cls[k]] for s, k in zip(ss, t.k)]
        t.all = [values(x) for x in m]
        t.val = [v[np.arange(len(l)), l] for v, l in zip(t.all, t.lab)]


def assign(s, iv):
    """Index of the reference phone each interval overlaps most (-1 none) and the overlap (s)."""
    a = np.full(len(iv), -1)
    ov = np.zeros(len(iv))
    for i, (x, y) in enumerate(iv):
        lo = np.searchsorted(s.end, x, "right")
        hi = np.searchsorted(s.start, y, "left")
        if hi > lo:
            o = np.minimum(s.end[lo:hi], y) - np.maximum(s.start[lo:hi], x)
            a[i] = lo + o.argmax()
            ov[i] = o.max()
    return a, ov


def score(ss, tr, ivs, ws, meas=None, extra=False):
    """Pooled figures of shown values: intervals (s) and vowel weights per stream."""
    meas = meas or measure(ss, ivs)
    rows, dots, spk = [], [], []
    for i, s in enumerate(ss):
        v = values(meas[i]) if len(meas[i]) else np.zeros((0, 10))
        w = ws[i]
        val = (
            np.where((w > 0) & ~np.isfinite(v), np.nan, w * np.nan_to_num(v)).sum(1)
            if len(v)
            else np.zeros(0)
        )
        a, ov = assign(s, ivs[i])
        fin = np.isfinite(val)
        pos = {k: j for j, k in enumerate(tr.k[i])}
        best = {}
        for d in np.flatnonzero(fin):
            j = pos.get(a[d])
            if j is not None and (j not in best or ov[d] > ov[best[j]]):
                best[j] = d
        for j in range(len(tr.val[i])):
            t = tr.val[i][j]
            d = best.get(j)
            rows.append(
                (
                    i,
                    tr.lab[i][j],
                    t,
                    val[d] if d is not None else np.nan,
                    -1 if d is None else (w[d].argmax() if w[d].max() else -1),
                )
            )
        for d in np.flatnonzero(fin):
            j = pos.get(a[d])
            t = tr.val[i][j] if j is not None else np.nan
            dots.append((i, -2 if a[d] < 0 else s.cls[a[d]], val[d], t))
        tv = tr.val[i][np.isfinite(tr.val[i])]
        if fin.sum() > 5 and len(tv) > 5:
            spk.append(
                (
                    np.median(val[fin]) - np.median(tv),
                    np.std(val[fin]),
                    np.std(tv),
                    s.sex,
                    i,
                )
            )
    r = np.array(rows, float).reshape(-1, 5)
    d = np.array(dots, float).reshape(-1, 4)
    ok = np.isfinite(r[:, 2])
    m = r[ok]
    e = m[:, 3] - m[:, 2]
    g = np.isfinite(e)
    out = dict(
        vowels=len(r),
        measurable=float(ok.mean()),
        given=float(g.mean()),
        right_label=float((m[:, 4] == m[:, 1]).mean()),
    )
    for t in TOLS:
        out[f"right_{t}"] = float((np.abs(np.where(g, e, 9)) <= t).mean())
    out["dots"] = len(d)
    out["dot_right"] = (
        float((np.abs(np.nan_to_num(d[:, 2] - d[:, 3], nan=9)) <= TOL).mean())
        if len(d)
        else 0.0
    )
    out["dot_not_vowel"] = (
        float(np.mean([G[int(c)] < 0 if c >= 0 else True for c in d[:, 1]]))
        if len(d)
        else 0.0
    )
    out["dot_diphthong"] = float(np.isin(d[:, 1], DIPH).mean()) if len(d) else 0.0
    out["err_med"] = float(np.median(e[g])) if g.any() else None
    out["err_mad"] = float(np.median(np.abs(e[g]))) if g.any() else None
    out["wrong_dots"] = int(round(len(d) * (1 - out["dot_right"])))
    # by true vowel: vowels, share right, and of those given a value the mean error and the shares over 5 % too dark and too bright
    out["by_vowel"] = {}
    for k in range(10):
        i = m[:, 1] == k
        z = e[i & g]
        if len(z) >= FEW:
            out["by_vowel"][VOW[k]] = dict(
                n=int(i.sum()),
                right=round(float((np.abs(np.where(g, e, 9)) <= TOL)[i].mean()), 3),
                mean=round(float(z.mean()), 3),
                dark=round(float((z < -TOL).mean()), 3),
                bright=round(float((z > TOL).mean()), 3),
            )
    # per stream: measurable vowels, right ones, given ones, values shown (for the bootstrap over speakers)
    out["_spk"] = np.array(
        [
            (
                (m[:, 0] == i).sum(),
                (np.abs(np.where(g, e, 9)) <= TOL)[m[:, 0] == i].sum(),
                g[m[:, 0] == i].sum(),
                (d[:, 0] == i).sum(),
                (np.abs(np.nan_to_num(d[:, 2] - d[:, 3], nan=9)) <= TOL)[
                    d[:, 0] == i
                ].sum(),
            )
            for i in range(len(ss))
        ]
    )
    out["_bias"] = np.full(len(ss), np.nan)
    if spk:
        out["_bias"][[x[4] for x in spk]] = [x[0] for x in spk]
        q = np.array([x[:3] for x in spk])
        sx = np.array([x[3] for x in spk])
        out["spk_bias"] = float(q[:, 0].mean())
        out["spk_bias_sd"] = float(q[:, 0].std())
        for x in "FM":
            if (sx == x).any():
                out["spk_bias_" + x] = float(q[sx == x, 0].mean())
        out["sd_live"] = float(np.median(q[:, 1]))
        out["sd_true"] = float(np.median(q[:, 2]))
        for x in "FM":
            i = [k for k, s in enumerate(ss) if s.sex == x]
            f = ok & np.isin(r[:, 0], i)
            if f.any():
                er = r[f, 3] - r[f, 2]
                out["right_" + x] = float(
                    (np.abs(np.nan_to_num(er, nan=9)) <= TOL).mean()
                )
    return out


HEAD = (
    "given",
    "right_label",
    "right_0.03",
    "right_0.05",
    "right_0.075",
    "dots",
    "dot_right",
    "dot_not_vowel",
    "err_mad",
    "spk_bias",
    "sd_live",
    "sd_true",
)


def show(name, o):
    print(
        f"{name:44s}",
        " ".join(
            f"{o[k]:6d}"
            if k == "dots"
            else f"{o.get(k) if o.get(k) is not None else float('nan'):6.3f}"
            for k in HEAD
        ),
        flush=True,
    )


def boot(a, b=None, num=1, den=0, n=2000):
    """95 % interval over speakers of the pooled share num/den of `a` (of a minus b)."""
    r = np.random.default_rng(0).integers(len(a), size=(n, len(a)))
    f = lambda x: x[r, num].sum(1) / np.maximum(x[r, den].sum(1), 1)
    d = f(a) - (f(b) if b is not None else 0)
    return [round(float(v), 3) for v in np.percentile(d, [2.5, 97.5])]


def systems(gs, model, old):
    """The rows (docs/research/prereg-live-vowels-3.md, amendments): {name: (segments, weights, measures)} of what is shown. TODAY: the shipped
    labeller, frames of posterior >= 0.5, pieces from 50 ms. OLD+: the same labeller with the phone search and pieces from 30 ms. NEW: the new
    labeller with it. Both under DISPLAY; -ALL: everything shown; -FILTER: only agreeing halves. NEW-NOLABEL: the pieces of NEW-ALL measured with
    no vowel at all (the mean over the ten)."""
    d = [dec_frames(s.lp("old"), 0.5) for s in gs]
    iv = [seg_time(x[0]) for x in d]
    out = {"TODAY": (iv, [x[1] for x in d], measure(gs, iv, 0.05))}
    for tag, n, f in (("OLD+", "old", old), ("NEW", "new", model)):
        d = rust_segments(gs, n, f)
        iv, w = [seg_time(x[0]) for x in d], [x[1] for x in d]
        ms = measure(gs, iv, 0.03)
        for name, rule in (
            (tag, DISPLAY),
            (tag + "-ALL", "all"),
            (tag + "-FILTER", "filter"),
        ):
            k = [shown(rule, x[2], y, m) for x, y, m in zip(d, w, ms)]
            out[name] = tuple([x[i] for x, i in zip(y, k)] for y in (iv, w, ms))
    out["NEW-NOLABEL"] = (iv, [np.full(x.shape, 0.1) for x in w], ms)
    return out


def text_systems(gs, model, cmudict):
    """READ, READ-JUMPS, READ-OFF: the known text followed (lag 30 frames), over the new labeller. RECORDED: the saved recording's path."""
    out = {}
    if cmudict and any(any(s.text) for s in gs):
        d = rust_segments(gs, "new", model)
        for tag, case in (
            ("READ", "read"),
            ("READ-JUMPS", "jumps"),
            ("READ-OFF", "off"),
        ):
            m = [
                merge_follow(f, x)
                for f, x in zip(follow(gs, "new", model, cmudict, 30, case), d)
            ]
            out[tag] = ([seg_time(x[0]) for x in m], [x[1] for x in m])
    if os.path.exists(gs[0].base + ".rec.f32"):
        rec = [np.fromfile(s.base + ".rec.f32", np.float32).reshape(-1, 3) for s in gs]
        out["RECORDED"] = [r[:, :2] for r in rec], [onehot(r[:, 2]) for r in rec]
    return {k: (iv, w, measure(gs, iv, 0.03)) for k, (iv, w) in out.items()}


def exercise(ss, model, old, cmudict):
    """Decodes and measures every row once, the text rows too, so that nothing can break after the marker. Compares nothing with the truth."""
    hs = [s for s in ss if s.arm.startswith("held")]
    for n, f in (("old", old), ("new", model)) if hs else ():
        d = rust_segments(hs, n, f)
        m = measure(hs, [seg_time(x[0]) for x in d], 0.03)
        assert all(len(a[0]) == len(b) for a, b in zip(d, m)), "pieces"
    by = groups_of(ss)
    for g, gs in by.items():
        assert sum(map(len, Truth(gs).k)) > 0, "vowels"
        text = 4 if any(any(s.text) for s in gs) else 1
        n = len(systems(gs, model, old)), len(text_systems(gs, model, cmudict))
        assert n == (8, text), "rows"
    for a, b in zip(by.get("clean/clean", ()), by.get("clean/noise", ())):
        same = len(a.start) == len(b.start) and np.allclose(a.start, b.start)
        assert a.spk == b.spk and same, "noise and quiet times"


def check(ss, arm, model, old, cv_list, cmudict):
    """Everything that can be wrong before scoring: the speakers are exactly the registered ones, every stream is whole, and both labellers give a
    finite posterior for every frame. Judges nothing and prints counts only."""
    d = json.load(open(f"{HERE}/w3_speakers.json"))
    if arm == "phone":
        rows = [l.rstrip("\n").split("\t") for l in open(cv_list, encoding="utf-8")]
        want = {f[0]: f[3] for f in rows if f[5] == "confirm"}
    elif arm == "held":
        want = {f"s{x[0]}": sx for sx in "FM" for x in d["held"]["confirm"][sx]}
    else:
        want = {x: sx for sx in "FM" for x in d[arm]["confirm"][sx]}
    names = {
        "clean": {"clean/clean", "clean/noise", "clean/sim"},
        "held": {"held/raw", "heldalone/raw", "heldtalk/raw"},
    }.get(arm, {f"{arm}/raw"})
    got = {}
    for s in ss:
        who = s.spk.rsplit("_", 1)[0] if s.arm in ("heldalone", "heldtalk") else s.spk
        got.setdefault(s.name, {})[who] = s.sex
    assert set(got) == names, "conditions"
    for g, x in got.items():
        assert all(want.get(k) == v for k, v in x.items()), "speaker or sex"
        if g != "heldtalk/raw":
            assert len(x) == SPEAKERS[arm], "number of speakers"
        print(g, "speakers", len(x), "F", sum(v == "F" for v in x.values()))
    ran = [(n, f) for n, f in (("old", old), ("new", model)) if f]
    for n, f in ran:
        posteriors(ss, n, f)
    for s in ss:
        n = len(s.audio()) / 16000
        assert len(s.start) and (np.diff(s.start) >= 0).all(), "labels"
        assert s.end[-1] <= n + 0.02, "labels past the end"
        for m, _ in ran:
            q = s.lp(m)
            assert abs(len(q) - n * 100) <= 4 and np.isfinite(q).all(), "posteriors"
        if arm != "held":
            assert len(s.text) == len(s.u0) > 0 and all(s.text), "text"
            assert os.path.getsize(s.base + ".rec.f32") > 0, "recorded path"
    if ran:
        exercise(ss, model, old, cmudict)
    print("check: ok, streams", len(ss), "labellers", len(ran))


def groups_of(ss):
    out = {}
    for s in ss:
        if not s.arm.startswith("held"):
            out.setdefault(s.name, []).append(s)
    return out


def partners(gs):
    """EdAcc speakers whose conversation partner is an explore speaker (ids EDACC-C<conversation>-<A|B>)."""
    f = json.load(open(f"{HERE}/w3_speakers.json"))["free"]["explore"]
    c = {x.split("-")[1] for sx in "FM" for x in f[sx]}
    return np.array([s.spk.split("-")[1] in c for s in gs])


def row(name, x, keep=("ci_", "rig", "spk", "wro")):
    """Print a scored row; its per-speaker counts and biases are taken out and returned."""
    show(name, x)
    p = x.pop("_spk"), x.pop("_bias")
    x["ci_right"], x["ci_dot_right"] = boot(p[0]), boot(p[0], num=4, den=3)
    r = lambda v: round(v, 4) if isinstance(v, float) else v
    print("   ", json.dumps({k: r(v) for k, v in x.items() if k[:3] in keep}))
    print("    by vowel", json.dumps(x["by_vowel"]))
    return p


def confirm(ss, model, old, path):
    """The registered table without the text rows, and what the criteria read (w3_criteria.py): per-speaker counts, returned and never written."""
    for n, f in (("old", old), ("new", model)):
        if not all(os.path.exists(f"{s.base}.{n}.lp") for s in ss):
            posteriors(ss, n, f)
    res, P = {}, {}
    for arm in ("held", "heldalone", "heldtalk"):
        hs = [s for s in ss if s.arm == arm]
        if hs:
            P[arm] = {"OLD+": [], "NEW": []}
            res[f"{arm} old"] = held(hs, "old", old, P[arm]["OLD+"])
            res[f"{arm} new"] = held(hs, "new", model, P[arm]["NEW"])
    groups = groups_of(ss)
    if groups:
        print(f"{'':44s}", " ".join(f"{h[-6:]:>6s}" for h in HEAD))
    truth = {}
    for g, gs in groups.items():
        tr = truth[g] = Truth(gs)
        res[g] = R = dict(
            speakers=len(gs),
            vowels=sum(map(len, tr.k)),
            minutes=round(sum(len(s.sig()) for s in gs) / 6000, 1),
            measurable=float(np.mean(np.concatenate([np.isfinite(v) for v in tr.val]))),
        )
        print(g, json.dumps(R))
        o = {}
        P[g] = {"F": np.array([s.sex == "F" for s in gs])}
        rows = systems(gs, model, old)
        for name, (iv, w, ms) in rows.items():
            x = o[name] = score(gs, tr, iv, w, meas=ms)
            P[g][name] = row(f"{g} {name}", x)
            if name in ("OLD+", "NEW", "NEW-ALL"):
                x["by_length"] = by_length(gs, tr, iv, w, ms)
                print("    by length", json.dumps(x["by_length"]))
        for a, b in (("OLD+", "TODAY"), ("NEW", "TODAY"), ("NEW", "OLD+")):
            d = boot(P[g][a][0], P[g][b][0])
            o[a][f"ci_right_minus_{b.lower()}"] = d
            print(f"{g} right, {a} minus {b}, 95 %:", d)
        if g == "clean/noise" and "clean/clean" in truth:
            quiet = truth["clean/clean"]
            assert [s.spk for s in gs] == [s.spk for s in groups["clean/clean"]]
            for name in ("TODAY", "OLD+", "NEW", "NEW-ALL"):
                iv, w, ms = rows[name]
                x = o[name + " against quiet"] = score(gs, quiet, iv, w, meas=ms)
                row(f"{g} {name} against quiet", x)
        if g == "free/raw" and (~partners(gs)).any():
            i = ~partners(gs)
            c = P[g]["NEW"][0][i]
            x = round(float(c[:, 1].sum() / c[:, 0].sum()), 2)
            o["NEW"]["right_without_partners"] = x
            print(g, "NEW without explore partners", o["NEW"]["right_without_partners"])
        R["rows"] = o
    for name in ("NEW", "OLD+"):
        c = res[f"criteria {name}"] = CR.judge(P, name)
        print(f"criteria {name}")
        CR.show(c)
    json.dump(res, open(path, "w"), indent=1)
    return P


def confirm_text(ss, model, cmudict, path):
    """The rows that need the text, after everything the criteria read: reported only."""
    res = {}
    print(f"{'':44s}", " ".join(f"{h[-6:]:>6s}" for h in HEAD))
    for g, gs in groups_of(ss).items():
        tr = Truth(gs)
        res[g] = {}
        for name, (iv, w, ms) in text_systems(gs, model, cmudict).items():
            x = res[g][name] = score(gs, tr, iv, w, meas=ms)
            row(f"{g} {name}", x)
    json.dump(res, open(path, "w"), indent=1)


def breakdown(ss, tr, name, theta=0.5):
    """Why true, measurable vowels get no or a wrong label under today's rule, and what a wrong label costs on the true interval."""
    c = dict(
        n=0,
        unmeasurable_short=0,
        unmeasurable_unvoiced=0,
        right=0,
        wrong_vowel=0,
        unsure_right=0,
        unsure_neighbour=0,
        diphthong=0,
        consonant=0,
        silence=0,
        split=0,
    )
    cost = np.zeros((10, 10, 3))
    lost = {}
    for i, s in enumerate(ss):
        lp = s.lp(name)
        for j, k in enumerate(tr.k[i]):
            c["n"] += 1
            L = tr.lab[i][j]
            mrow = tr.m[i][j]
            if not np.isfinite(tr.val[i][j]):
                c[
                    "unmeasurable_unvoiced"
                    if mrow[2] < 5 and mrow[0] >= 5
                    else "unmeasurable_short"
                ] += 1
                continue
            a = max(int(round(s.start[k] * 100 - 1.25)), 0)
            b = max(int(round(s.end[k] * 100 - 1.25)), a + 1)
            q = lp[a:b]
            if not len(q):
                continue
            am = q.argmax(1)
            p = np.exp(q[np.arange(len(q)), am])
            keep = np.where((G[am] >= 0) & (p >= theta), G[am], -1)
            best = max(((y - x, v) for x, y, v in runs(keep)), default=(0, -1))
            maj = np.bincount(am, minlength=NC).argmax()
            if best[0] >= 5:
                key = "right" if best[1] == L else "wrong_vowel"
                if key == "wrong_vowel":
                    lost[(L, best[1])] = lost.get((L, best[1]), 0) + 1
            elif G[maj] >= 0:
                key = (
                    ("split" if (keep >= 0).mean() >= 0.6 else "unsure_right")
                    if G[maj] == L
                    else "unsure_neighbour"
                )
            else:
                key = (
                    "diphthong"
                    if maj in DIPH
                    else "silence"
                    if maj == 0
                    else "consonant"
                )
            c[key] += 1
            e = tr.all[i][j] - tr.val[i][j]
            for v in range(10):
                if np.isfinite(e[v]):
                    cost[L, v] += (1, e[v], abs(e[v]) <= TOL)
    n = np.maximum(cost[:, :, 0], 1)
    top = sorted(lost.items(), key=lambda x: -x[1])[:12]
    return dict(
        counts=c,
        cost_mean=np.round(cost[:, :, 1] / n, 3).tolist(),
        cost_within=np.round(cost[:, :, 2] / n, 3).tolist(),
        confusions=[
            (VOW[a], VOW[b], k, round(float(cost[a, b, 1] / n[a, b]), 3))
            for (a, b), k in top
        ],
    )


def held(ss, name, model, keep=None):
    """Held vowels under today's rule (cut into pieces of 0.15 s from the start) and under the search with each rule of `shown`. Per hold (its first
    and last 0.1 s left out): the share of it with a value (`shown`), the share with the right label and a value (`right`), the share whose value
    is over 5 % off the one the true vowel would give (`wrong`), holds without any value; over holds, `label` = right of shown, `off` = the mean
    over holds of the median error. `keep` receives the DISPLAY holds as (speaker, vowel, shown, right, no value)."""
    out = {}
    d = [dec_frames(s.lp(name), 0.5) for s in ss]
    ivs, ws = [], []
    for seg, w in d:
        t = seg_time(seg)
        n = [max(int((b - a) / 0.15 + 1e-6), 1) for a, b in t]
        ivs.append(
            np.array(
                [
                    (a + 0.15 * k, min(a + 0.15 * (k + 1), b))
                    for (a, b), c in zip(t, n)
                    for k in range(c)
                ]
            ).reshape(-1, 2)
        )
        ws.append(np.repeat(w, n, 0))
    decs = {"today": (ivs, ws, measure(ss, ivs, 0.05), None)}
    if model != "have":
        d = rust_segments(ss, name, model)
        ivs, ws = [seg_time(x[0]) for x in d], [x[1] for x in d]
        decs["search"] = (ivs, ws, measure(ss, ivs, 0.03), [x[2] for x in d])
    for tag, (ivs, ws, ms, hold) in decs.items():
        for rule in ("all",) if tag == "today" else ("all", *RULES):
            rows = []
            for i, (s, iv, w, m) in enumerate(zip(ss, ivs, ws, ms)):
                av = values(m)
                lab = w.argmax(1) if len(w) else np.zeros(0, int)
                v = av[np.arange(len(lab)), lab]
                see = np.isfinite(v) & shown(rule, hold[i] if hold else None, w, m)
                for x, y, c in zip(s.start + 0.1, s.end - 0.1, s.cls):
                    if y - x < 0.3:
                        continue
                    ov = np.minimum(iv[:, 1], y) - np.maximum(iv[:, 0], x)
                    ov = np.clip(ov, 0, None)
                    k = see & (ov > 0.02)
                    e = v - av[:, G[c]]
                    rows.append(
                        (
                            G[c],
                            ov[k].sum() / (y - x),
                            ov[k & (lab == G[c])].sum() / (y - x),
                            ov[k & ~(np.abs(e) <= TOL)].sum() / (y - x),
                            not k.any(),
                            np.nanmedian(e[k]) if np.isfinite(e[k]).any() else np.nan,
                        )
                    )
                    if keep is not None and rule == DISPLAY:
                        who = s.spk.rsplit("_", 1)[0]
                        keep.append((who, rows[-1][0], *rows[-1][1:3], rows[-1][4]))
            for v in (0, 7, 9):
                r = np.array([x[1:] for x in rows if x[0] == v], float)
                if len(r) < FEW:
                    continue
                a, none = r.mean(0), int(r[:, 3].sum())
                o = out[f"{ss[0].arm} {tag} {rule} {VOW[v]}"] = dict(
                    holds=len(r),
                    shown=round(float(a[0]), 3),
                    right=round(float(a[1]), 3),
                    label=round(float(a[1] / max(a[0], 1e-9)), 3),
                    wrong=round(float(a[2]), 3),
                    no_value=CR.few(none),
                    off=round(float(np.nanmean(r[:, 4])), 3)
                    if len(r) - none >= FEW
                    else None,
                )
                print(ss[0].arm, name, tag, rule, VOW[v], json.dumps(o))
    return out


def heldscan(ss, model):
    """Explore only: what the pieces of held vowels look like, to choose the rule that shows them."""
    posteriors(ss, "new", model)
    d = rust_segments(ss, "new", model)
    ms = measure(ss, [seg_time(x[0]) for x in d], 0.03)
    for arm in ("held", "heldalone", "heldtalk"):
        rows = []
        for s, (seg, w, hold), m in zip(ss, d, ms):
            if s.arm != arm or not len(seg):
                continue
            t, j, k = seg_time(seg), np.arange(len(seg)), w.argmax(1)
            f, h = m[j, 5 + k], m[j, 15 + k]
            p = np.exp(s.lp("new"))[:, VID]
            p = p / np.maximum(p.sum(1, keepdims=True), 1e-9)
            q = np.array([p[a:b, v].mean() for (a, b), v in zip(seg, k)])
            v, mid = values(m), t.mean(1)
            for x, y, c in zip(s.start, s.end, s.cls):
                for i in np.flatnonzero((mid > x) & (mid < y) & np.isfinite(v[j, k])):
                    e = v[i, k[i]] - v[i, G[c]]
                    rows.append(
                        (G[c], k[i], hold[i] >= 0, f[i] - h[i], q[i], e, m[i, 4])
                    )
        r = np.array(rows, float)
        for c in (0, 7, 9):
            z = r[r[:, 0] == c]
            n = np.bincount(z[:, 1].astype(int), minlength=10)
            print(
                arm,
                VOW[c],
                "pieces",
                len(z),
                "in a hold %.2f" % z[:, 2].mean(),
                "no formants %.2f" % np.isnan(z[:, 3]).mean(),
                "labels",
                {VOW[i]: int(n[i]) for i in range(10) if n[i] >= 10},
            )
            for i in range(10):
                if n[i] >= 10:
                    u = z[z[:, 1] == i]
                    Q = lambda x: np.round(np.nanpercentile(x, (10, 25, 50, 75, 90)), 2)
                    print(
                        "   ",
                        VOW[i],
                        "f-h",
                        Q(u[:, 3]),
                        "label share",
                        Q(u[:, 4]),
                        "off",
                        Q(u[:, 5]),
                        "f0",
                        Q(u[:, 6]),
                    )


def by_length(ss, tr, ivs, ws, meas):
    """Values by the length measured (voiced, loud frames), with and without the filter on the two halves (over 15 % apart: dropped): their
    scatter around the speaker's own level (the median of the speaker's values from 80 ms or more), the mean stray beyond what longer dots of the
    same vowels show, and the share within TOL of the true vowel's value."""
    rows = []
    for i, s in enumerate(ss):
        if not len(ivs[i]):
            continue
        k = ws[i].argmax(1)
        j = np.arange(len(k))
        m = meas[i]
        v, f, h = values(m)[j, k], m[j, 5 + k], m[j, 15 + k]
        n = m[:, 2]
        long = np.isfinite(v) & (n >= 8)
        if long.sum() < 10:
            continue
        pos = {q: t for t, q in zip(tr.val[i], tr.k[i])}
        t = np.array([pos.get(q, np.nan) for q in assign(s, ivs[i])[0]])
        agree = ~(np.abs(f - h) > np.log(1.15))
        rows += [
            (n[x], k[x], v[x] - np.median(v[long]), agree[x], abs(v[x] - t[x]) <= TOL)
            for x in np.flatnonzero(np.isfinite(v))
        ]
    r = np.array(rows, float).reshape(-1, 5)
    out = {}
    for tag, q in (("all", r), ("halves", r[r[:, 3] > 0])):
        lg = q[q[:, 0] >= 8]
        off = np.array(
            [
                lg[lg[:, 1] == v, 2].mean() if (lg[:, 1] == v).sum() > 20 else 0
                for v in range(10)
            ]
        )
        for a, b in ((3, 5), (5, 8), (8, 12), (12, 999), (3, 999)):
            z = q[(q[:, 0] >= a) & (q[:, 0] < b)]
            base = r[(r[:, 0] >= a) & (r[:, 0] < b)]
            if len(z) > 20:
                out[f"{tag} {a}-{b}"] = dict(
                    n=len(z),
                    kept=round(len(z) / len(base), 3),
                    sd=round(float(z[:, 2].std()), 3),
                    mad_sd=round(
                        1.4826 * float(np.median(np.abs(z[:, 2] - np.median(z[:, 2])))),
                        3,
                    ),
                    stray=round(float((z[:, 2] - off[z[:, 1].astype(int)]).mean()), 3),
                    right=round(float(z[:, 4].mean()), 3),
                )
    return out


def job(x):
    """One decoding of one stream (for the process pool)."""
    s, name, kind, p, aux = x
    lp = s.lp(name)
    if kind == "frames":
        return dec_frames(lp, p["theta"])
    st = viterbi(lp, aux[0], aux[1], p["kappa"], p["lm"], p["alpha"], p.get("dmin", 3))
    return seg_of_states(st, lp)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd")
    ap.add_argument("streams")
    ap.add_argument("out", nargs="?")
    ap.add_argument("--model", action="append", default=[])
    ap.add_argument("--labels", default="")
    ap.add_argument("--cmudict")
    ap.add_argument("--cv-list")
    ap.add_argument("--sweep", action="store_true")
    ap.add_argument("--min-piece", type=float, default=0.05)
    a = ap.parse_args()
    MIN_PIECE[0] = a.min_piece
    ss = load(a.streams)
    if a.cmd == "recorded":
        return recorded(ss, a.cmudict)
    models = [m.split("=", 1) for m in a.model]
    if a.cmd == "heldscan":
        return heldscan(ss, dict(models)["new"])
    if a.cmd in ("check", "confirm", "text", "power"):
        MIN_PIECE[0] = 0.03
        new, old = (dict(models).get(n) for n in ("new", "old"))
        if a.cmd == "check":
            return check(ss, a.out, new, old, a.cv_list, a.cmudict)
        if a.cmd == "text":
            return confirm_text(ss, new, a.cmudict, a.out)
        P = confirm(ss, new, old, a.out)
        if a.cmd == "power":  # explore speakers only (the workflow gives it no others)
            exercise(ss, new, old, a.cmudict)
            W = {n: CR.power(P, n) for n in ("NEW", "OLD+")}
            json.dump(W, open(a.out[:-5] + "_power.json", "w"), indent=1)
        return
    files = dict(models)
    a.has_text = bool(a.cmudict) and all(f != "have" for f in files.values())
    for n, f in models:
        if f != "have":
            posteriors(ss, n, f)
    if a.cmd == "lp":
        return
    import pandas as pd, common

    df = pd.read_parquet(a.labels)
    logA = bigram(
        [
            np.array(
                [
                    common.CID.get(common.strip(p), 0) if p not in common.SILS else 0
                    for p in r
                ]
            )
            for r in df.phones
        ]
    )
    groups = {}
    for s in ss:
        if not s.arm.startswith("held"):
            groups.setdefault(s.name, []).append(s)
    res = {}
    ex = ProcessPoolExecutor(4)
    for n, _ in models:
        for arm in ("held", "heldalone", "heldtalk"):
            hs = [s for s in ss if s.arm == arm]
            if hs:
                res[f"{arm} {n}"] = held(hs, n, files[n])
    print(f"{'':44s}", " ".join(f"{h[-6:]:>6s}" for h in HEAD))
    for g, gs in groups.items():
        tr = Truth(gs)
        R = res[g] = {}

        def put(name, ivs, ws, **k):
            R[name] = score(gs, tr, ivs, ws, **k)
            R[name].pop("_spk")
            R[name].pop("_bias")
            show(f"{g} {name}", R[name])

        tiv = [np.stack([s.start[k], s.end[k]], 1) for s, k in zip(gs, tr.k)]
        R["measurable"] = float(
            np.mean(np.concatenate([np.isfinite(v) for v in tr.val]))
        )
        print(
            g,
            "speakers",
            len(gs),
            "vowels",
            sum(map(len, tr.k)),
            "measurable %.3f" % R["measurable"],
        )
        put("truth", tiv, [onehot(l) for l in tr.lab], meas=tr.m)
        R["truth by length"] = by_length(gs, tr, tiv, [onehot(l) for l in tr.lab], tr.m)
        print(g, "truth by length", json.dumps(R["truth by length"]))
        put(
            "truth_soft_none",
            tiv,
            [np.full((len(l), 10), 0.1) for l in tr.lab],
            meas=tr.m,
        )
        if os.path.exists(gs[0].base + ".rec.f32"):
            rec = [
                np.fromfile(s.base + ".rec.f32", np.float32).reshape(-1, 3) for s in gs
            ]
            put("recorded", [r[:, :2] for r in rec], [onehot(r[:, 2]) for r in rec])
        for n, _ in models:
            b = R[f"{n} breakdown"] = breakdown(gs, tr, n)
            print(g, n, json.dumps(b["counts"]))
            print("   ", b["confusions"])
            grid = [("frames", dict(theta=0.5)), ("frames", dict(theta=0.0))]
            vg = [dict(kappa=1.0, lm=1.0, alpha=0.5)]
            grid += [("vit", p) for p in vg]
            prior = np.log(np.exp(np.concatenate([s.lp(n) for s in gs])).mean(0) + 1e-6)
            for kind, p in grid:
                dec = list(ex.map(job, [(s, n, kind, p, (logA, prior)) for s in gs]))
                ivs = [seg_time(d[0]) for d in dec]
                meas = measure(gs, ivs)
                tag = f"{n} {kind} " + ",".join(f"{v:g}" for v in p.values())
                put(tag, ivs, [d[1] for d in dec], meas=meas)
                if p.get("theta") == 0.5:
                    continue
                for mode, beta in (
                    (("log", 0.5), ("log", 1.0), ("log", 2.0), ("mean", 1.0))
                    if kind == "vit"
                    else ()
                ):
                    put(
                        f"{tag} soft-{mode}{beta:g}",
                        ivs,
                        [soften(d[0], s.lp(n), beta, mode) for d, s in zip(dec, gs)],
                        meas=meas,
                    )
                # the live segments with the true vowel's label: what the boundaries cost
                tl = []
                for s, iv in zip(gs, ivs):
                    q = G[s.cls[assign(s, iv)[0]]]
                    w = np.zeros((len(iv), 10))
                    w[q >= 0] = onehot(q[q >= 0])
                    tl.append(w)
                put(f"{tag} + true label", ivs, tl, meas=meas)
            if files[n] != "have":
                for p in [dict(lag=x) for x in (5, 10, 30)] + [
                    dict(lag=30, kappa=k, lm=l, alpha=al)
                    for k in (0.5, 0.7, 1.0)
                    for l in (0.5, 1.0)
                    for al in (0.2, 0.5, 0.8)
                    if a.sweep
                ]:
                    d = rust_segments(gs, n, files[n], **p)
                    tag = f"{n} search " + ",".join(f"{v:g}" for v in p.values())
                    iv, w = [seg_time(x[0]) for x in d], [x[1] for x in d]
                    ms = measure(gs, iv)
                    put(tag, iv, w, meas=ms)
                    if p == dict(lag=10):
                        R[f"{tag} by length"] = by_length(gs, tr, iv, w, ms)
                        print(g, tag, "by length", json.dumps(R[f"{tag} by length"]))
            if a.has_text and any(any(s.text) for s in gs):
                free = list(
                    ex.map(
                        job,
                        [
                            (
                                s,
                                n,
                                "vit",
                                dict(kappa=1.0, lm=1.0, alpha=0.5),
                                (logA, prior),
                            )
                            for s in gs
                        ],
                    )
                )
                for lag in (15, 30, 50):
                    for case in ("read", "jumps", "off"):
                        if lag != 30 and case != "read":
                            continue
                        fo = follow(gs, n, files[n], a.cmudict, lag, case)
                        d = [merge_follow(f, x) for f, x in zip(fo, free)]
                        put(
                            f"{n} follow lag{lag} {case}",
                            [seg_time(x[0]) for x in d],
                            [x[1] for x in d],
                        )
            # the true boundaries with the model's label: what the labels cost
            fr = [
                np.stack(
                    [
                        np.round(v[:, 0] * 100 - 1.25),
                        np.maximum(
                            np.round(v[:, 1] * 100 - 1.25),
                            np.round(v[:, 0] * 100 - 1.25) + 1,
                        ),
                    ],
                    1,
                ).astype(int)
                for v in tiv
            ]
            for mode, beta in (("log", 1.0), ("log", 99.0)):
                put(
                    f"{n} true segments soft-{mode}{beta:g}",
                    tiv,
                    [soften(f, s.lp(n), beta, mode) for f, s in zip(fr, gs)],
                    meas=tr.m,
                )
    json.dump(res, open(a.out, "w"), indent=1)


if __name__ == "__main__":
    main()
