"""Train the whole-vowel labeller (docs/research/prereg-live-vowels-3.md): a phone classifier with about 0.3 s of look-ahead, larger than
train_live.py's, on LibriSpeech train-clean-100 (MFA labels, codec pool) and any number of packs (cv_data.Packs layout: LibriSpeech
train-other-500, AMI, Common Voice). Exports a CNN4 model (src/cnn.rs).

usage: train_vowel3.py --libri DIR --parquet FILE --pools DIR --speakers bench/livevowel/speakers.json --out DIR --minutes M
         [--packs NAME=DIR:SHARE:PAUG ...] [--arch sep:320x12 | dil:256] [--norm 1|2] [--resume DIR --total-minutes M0]
SHARE: share of the examples; PAUG: share of that source's examples put through the augmentation (the rest get a gain change only). What the packs
leave is train-clean-100 as in train_live.py. Augmentation as train_live.py plus: a vowel held for 0.6-4 s (HOLD, overlap-add of a vowel's middle), and
band masks. A run may stop after --minutes and be continued with --resume (state.pt); the learning rate follows the total."""

import argparse, json, multiprocessing as mp, os, sys, time
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common, feats, feats3, data, pools as P, cv_data
import augment as aug
from scipy import signal

ap = argparse.ArgumentParser()
ap.add_argument("--libri", required=True)
ap.add_argument("--parquet", required=True)
ap.add_argument("--pools", required=True)
ap.add_argument("--speakers", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--packs", nargs="*", default=[])
ap.add_argument("--minutes", type=float, default=10)
ap.add_argument("--total-minutes", type=float, default=0)
ap.add_argument("--resume", default="")
ap.add_argument("--steps", type=int, default=0)
ap.add_argument("--arch", default="sep:320x12")
ap.add_argument("--norm", type=int, default=2)
ap.add_argument("--batch", type=int, default=16)
ap.add_argument("--lr", type=float, default=2e-3)
ap.add_argument("--seed", type=int, default=0)
ap.add_argument("--procs", type=int, default=2)
ap.add_argument("--threads", type=int, default=4)
ap.add_argument("--subset", type=float, default=1.0)
ap.add_argument("--p-hold", type=float, default=0.12)
a = ap.parse_args()
common.assert_not_locked(a.libri, a.parquet, a.pools, a.out, *a.packs)
os.makedirs(a.out, exist_ok=True)
SEG2 = 2 * data.SEG
NF2 = feats.n_frames(SEG2)
NCLS = len(common.CLASSES)
VOW10 = [common.CID[v] for v in "aa ae ah ao eh er ih iy uh uw".split()]
held = {
    v
    for part in ("explore", "confirm")
    for vs in json.load(open(a.speakers))["A"][part].values()
    for v in vs
}
assert len(held) == 40
corpus = data.Corpus(a.libri, a.parquet, subset=a.subset, seed=0)
train_idx = np.array(
    [i for i, it in enumerate(corpus.items) if it[2] not in held and it[3] >= 8.5]
)
w_tr = corpus.dur[train_idx] / corpus.dur[train_idx].sum()
augm = P.make_augmenter(a.pools, "train")
pool = P.load_codec_pool(a.pools)
pool_ok = (
    np.array(
        [j for j in range(len(pool)) if corpus.items[int(pool.utt[j])][2] not in held]
    )
    if pool is not None
    else np.array([], int)
)
PK = []
for s in a.packs:
    n, r = s.split("=", 1)
    d, share, paug = r.rsplit(":", 2)
    k = cv_data.Packs(d, "train")
    k.by_sex = [b for b in k.by_sex if b]
    PK.append((n, k, float(share), float(paug)))
    print(
        "pack",
        n,
        "speakers",
        len(k.names),
        "clips",
        sum(len(v) for v in k.spk.values()),
        "h %.1f" % (sum(c[2] for v in k.spk.values() for c in v) / common.SR / 3600),
        flush=True,
    )
SH = np.cumsum([p[2] for p in PK]) if PK else np.zeros(1)
assert SH[-1] <= 1


def hold(x, y, rng):
    """A vowel of the crop held for 0.6-4 s: its middle 40-80 ms repeated by overlap-add, put over the crop from there on (labels follow). Half of the
    time what surrounds it is silent, as in a held-vowel exercise."""
    r = np.flatnonzero(np.diff(np.concatenate([[-1], y, [-1]])) != 0)
    c = [(p, q) for p, q in zip(r[:-1], r[1:]) if y[p] in VOW10 and 8 <= q - p <= 40]
    if not c:
        return x, y
    p, q = c[rng.integers(len(c))]
    m = (p + q) // 2
    n = int(rng.integers(4, 9)) * 160
    s = 160 * m + 200 - n // 2
    if s < 0 or s + n > len(x):
        return x, y
    g = x[s : s + n] * np.hanning(n).astype(np.float32)
    L = int(rng.uniform(0.6, 4.0) * common.SR) // 160 * 160
    o = np.zeros(L + 2 * n, np.float32)
    h = n // 2
    t = 0
    # align the grains by correlation so that the pitch pulses add up
    prev = None
    while t < L + n // 2:
        j = 0
        if prev is not None:
            cc = [float(np.dot(o[t + d : t + d + h], g[:h])) for d in range(0, 200, 8)]
            j = 8 * int(np.argmax(cc))
        o[t + j : t + j + n] += g[: max(0, min(n, len(o) - t - j))]
        prev = t
        t += j + h
    k0 = int(rng.integers(0, max(len(y) - L // 160 - 1, 1)))
    L = min(L, len(x) - 160 * k0)
    lab = y[m]
    x = x.copy()
    y = y.copy()
    if rng.random() < 0.5:
        x[:] = 0
        y[:] = 0
    v = o[h : h + L] * np.interp(
        np.arange(L), [0, L // 8, 7 * L // 8, L], rng.uniform(0.5, 1.2, 4)
    ).astype(np.float32)
    x[160 * k0 : 160 * k0 + L] = v
    y[k0 : k0 + L // 160] = lab
    return x, y


def example(rng):
    u = rng.random()
    src = int(np.searchsorted(SH, u, side="right")) if PK else 0
    if PK and src < len(PK):
        _, k, _, paug = PK[src]
        x, y = k.example(rng, SEG2, NF2) if len(k.by_sex) == 2 else one_sex(k, rng)
        full = rng.random() < paug
    else:
        full = True
        if len(pool_ok) and rng.random() < 0.25:
            xs, ys = [], []
            for _ in range(2):
                j = pool_ok[rng.integers(len(pool_ok))]
                xs.append(pool.data[j].astype(np.float32) / 32768.0)
                ys.append(
                    corpus.frame_labels(int(pool.utt[j]), int(pool.start[j]), data.NF)
                )
            return np.concatenate(xs), np.concatenate(
                [ys[0], np.zeros(NF2 - 2 * data.NF, np.int64), ys[1]]
            )
        i = int(train_idx[rng.choice(len(train_idx), p=w_tr)])
        f = rng.uniform(0.85, 1.2) if rng.random() < 0.5 else 1.0
        p = int(round(100 / f))
        f = 100 / p
        n_src = int(np.ceil(SEG2 * f)) + 2 * 160
        n_max = int(corpus.dur[i] * common.SR)
        s0 = 160 * int(rng.integers(0, max((n_max - n_src) // 160, 1)))
        x = data.read_crop(corpus.items[i], s0, n_src)
        if f != 1.0:
            x = signal.resample_poly(x, p, 100).astype(np.float32)
        x = x[:SEG2].copy()
        y = corpus.frame_labels(i, s0, NF2, f)
    if rng.random() < a.p_hold:
        x, y = hold(x, y, rng)
    elif rng.random() < 0.25:
        g0 = int(rng.integers(0, SEG2 - 24000))
        gl = int(rng.uniform(0.3, 1.5) * common.SR)
        x[g0 : g0 + gl] = 0.0
        t = 0.01 * np.arange(NF2) * common.SR + 200
        y = np.where((t >= g0) & (t < g0 + gl), 0, y)
    return (augm(x, rng) if full else aug.gain_clip(x, rng, p_clip=0.0)), y


def one_sex(k, rng):
    b = k.by_sex
    k.by_sex = [b[0], b[0]]
    try:
        return k.example(rng, SEG2, NF2)
    finally:
        k.by_sex = b


def feat(x, prior, scale):
    return (
        feats3.features2(x, prior, scale)
        if a.norm == 2
        else feats.features_causal(x, scale)
    )


def batch(step, B, prior, scale):
    rng = np.random.default_rng([a.seed, step])
    xs, ys = [], []
    for _ in range(B):
        x, y = example(rng)
        f = feat(x, prior, scale)
        if rng.random() < 0.3:
            n = int(rng.integers(1, 6))
            b = int(rng.integers(0, 40 - n))
            f[:, b : b + n] = 0
        xs.append(f)
        ys.append(y)
    return np.stack(xs).transpose(0, 2, 1).astype(np.float32).copy(), np.stack(ys)


def worker(k, n, s0, B, prior, scale, q):
    s = s0 + k
    while True:
        q.put((s, batch(s, B, prior, scale)))
        s += n


def spec_of(arch):
    """[(kind, width in, width out, k, dil, right)]: kind 0 input conv, 1 dilated residual conv, 3 separable residual (depthwise k, then pointwise)."""
    t, r = arch.split(":")
    if t == "dil":
        w = int(r)
        return (
            [(0, 40, w, 3, 1, 1)]
            + [(1, w, w, 3, d, d) for d in (1, 2, 4, 8)]
            + [(1, w, w, 3, d, x) for d, x in ((8, 8), (16, 0), (32, 0))]
            + [(1, w, w, 3, 2, 2)]
        )
    w, n = map(int, r.split("x"))
    dils = [1] * (n // 3) + [2] * (n // 3) + [4] * (n - 2 * (n // 3))
    left = 27
    out = [(0, 40, w, 5, 1, 2)]
    for i, d in enumerate(dils):
        x = min(4 if i < n // 3 else 2, left)
        left -= x
        out.append((3, w, w, 9, d, x))
    return out


if __name__ == "__main__":
    import torch, torch.nn as nn, torch.nn.functional as F

    torch.set_num_threads(a.threads)
    torch.manual_seed(a.seed)
    st = torch.load(f"{a.resume}/state.pt", weights_only=False) if a.resume else None
    if st:
        prior, scale, lprior = st["prior"], st["scale"], st["lprior"]
    else:
        ex = [example(np.random.default_rng([a.seed, 10**6 + s])) for s in range(120)]
        prior = np.mean([feats3.shape_of(x) for x, _ in ex], 0).astype(np.float32)
        scale = float(np.std(np.concatenate([feat(x, prior, 1.0) for x, _ in ex])))
        lprior = np.bincount(np.concatenate([y for _, y in ex]), minlength=NCLS) + 1.0
        lprior = np.log(lprior / lprior.sum())
    print(
        "scale",
        scale,
        "train utts",
        len(train_idx),
        "codec segments",
        len(pool_ok),
        flush=True,
    )
    SPEC = spec_of(a.arch)

    class Net(nn.Module):
        def __init__(s):
            super().__init__()
            s.dw = nn.ModuleList(
                [
                    nn.Conv1d(i, i, k, dilation=d, groups=i, bias=False)
                    if t == 3
                    else nn.Identity()
                    for t, i, o, k, d, r in SPEC
                ]
            )
            s.pw = nn.ModuleList(
                [
                    nn.Conv1d(i, o, 1 if t == 3 else k, dilation=1 if t == 3 else d)
                    for t, i, o, k, d, r in SPEC
                ]
            )
            s.bn = nn.ModuleList([nn.BatchNorm1d(o) for _, _, o, *_ in SPEC])
            s.out = nn.Conv1d(SPEC[-1][2], NCLS, 1)

        def forward(s, x):
            h = x
            for (t, i, o, k, d, r), dw, pw, bn in zip(SPEC, s.dw, s.pw, s.bn):
                z = F.pad(h, (d * (k - 1) - r, r))
                y = torch.relu(bn(pw(dw(z))))
                h = y if t == 0 else h + y
            return s.out(F.dropout(h, 0.1, s.training))

    net = Net()
    ema = Net()
    ema.load_state_dict(net.state_dict())
    opt = torch.optim.AdamW(net.parameters(), a.lr, weight_decay=1e-2)
    step, spent = 0, 0.0
    if st:
        net.load_state_dict(st["net"])
        ema.load_state_dict(st["ema"])
        opt.load_state_dict(st["opt"])
        step, spent = st["step"], st["spent"]
    print(
        "arch",
        a.arch,
        "params",
        sum(p.numel() for p in net.parameters()),
        "look-ahead",
        sum(s[5] for s in SPEC),
        "from step",
        step,
        flush=True,
    )
    ctx = mp.get_context("fork")
    qs = [ctx.Queue(4) for _ in range(a.procs)]
    ps = [
        ctx.Process(
            target=worker,
            args=(k, a.procs, step, a.batch, prior, scale, qs[k]),
            daemon=True,
        )
        for k in range(a.procs)
    ]
    for p in ps:
        p.start()
    total = (a.total_minutes or a.minutes) * 60
    t0 = time.time()
    run = None
    s0 = step
    wait = 0.0
    while (step < a.steps) if a.steps else (time.time() - t0 < a.minutes * 60):
        frac = min(
            step / a.steps if a.steps else (spent + time.time() - t0) / total, 1.0
        )
        lr = (
            a.lr
            * min(1.0, (step + 1) / 300)
            * (0.02 + 0.98 * 0.5 * (1 + np.cos(np.pi * frac)))
        )
        for g in opt.param_groups:
            g["lr"] = lr
        t1 = time.time()
        s, (xb, yb) = qs[(step - s0) % a.procs].get(timeout=600)
        wait += time.time() - t1
        assert s == step
        net.train()
        loss = F.cross_entropy(
            net(torch.from_numpy(xb)), torch.from_numpy(yb), label_smoothing=0.02
        )
        opt.zero_grad(set_to_none=True)
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 5.0)
        opt.step()
        step += 1
        with torch.no_grad():
            m = min(0.999, (step + 1) / (step + 10))
            for p, q in zip(ema.state_dict().values(), net.state_dict().values()):
                p.lerp_(q, 1 - m) if p.dtype.is_floating_point else p.copy_(q)
        run = loss.item() if run is None else 0.98 * run + 0.02 * loss.item()
        if step % 100 == 0:
            print(
                step,
                "loss %.3f" % run,
                "lr %.5f" % lr,
                "%.0fs" % (time.time() - t0),
                "waiting %.0fs" % wait,
                flush=True,
            )
    spent += time.time() - t0
    for p in ps:
        p.terminate()
    print(
        "steps",
        step,
        "hours heard %.0f" % (step * a.batch * NF2 / 100 / 3600),
        "minutes %.0f" % (spent / 60),
        flush=True,
    )
    torch.save(
        dict(
            net=net.state_dict(),
            ema=ema.state_dict(),
            opt=opt.state_dict(),
            step=step,
            spent=spent,
            prior=prior,
            scale=scale,
            lprior=lprior,
        ),
        f"{a.out}/state.pt",
    )
    ema.eval()

    # CNN4: magic, layers x 6 i32 (cout, cin, k, dil, kind, right), classes, norm, range, scale, log prior, shape prior (40, norm 2 only), then per layer: kind 3 first
    # its depthwise part (cin scales, int8 (K, C)); all: cout scales, cout biases, int8 (K, Cin, Cout)
    def q8(w, dims):
        s_ = np.abs(w).max(dims) / 127 + 1e-12
        return s_.astype(np.float32), np.round(
            w / s_.reshape(-1, *[1] * (w.ndim - 1))
        ).astype(np.int8)

    blob = bytearray()
    hdr = [0x434E4E34, len(SPEC) + 1]
    for (t, i, o, k, d, r), dw, pw, bn in zip(SPEC, ema.dw, ema.pw, ema.bn):
        hdr += [o, i, k, d, t, r]
        if t == 3:
            s_, q = q8(dw.weight.detach().numpy()[:, 0], 1)
            blob += s_.tobytes() + np.ascontiguousarray(q.T).tobytes()
        g = bn.weight / torch.sqrt(bn.running_var + bn.eps)
        w = (pw.weight * g[:, None, None]).detach().numpy()
        b = (
            ((pw.bias - bn.running_mean) * g + bn.bias).detach()
            .numpy()
            .astype(np.float32)
        )
        s_, q = q8(w, (1, 2))
        blob += (
            s_.tobytes()
            + b.tobytes()
            + np.ascontiguousarray(q.transpose(2, 1, 0)).tobytes()
        )
    w, b = ema.out.weight.detach().numpy(), ema.out.bias.detach().numpy().astype(
        np.float32
    )
    hdr += [NCLS, w.shape[1], 1, 1, 2, 0]
    s_, q = q8(w, (1, 2))
    blob += (
        s_.tobytes()
        + b.tobytes()
        + np.ascontiguousarray(q.transpose(2, 1, 0)).tobytes()
    )
    raw = (
        np.array(hdr + [NCLS, a.norm], np.int32).tobytes()
        + np.array([feats.RANGE, scale], np.float32).tobytes()
        + lprior.astype(np.float32).tobytes()
    )
    raw += (prior.astype(np.float32).tobytes() if a.norm == 2 else b"") + bytes(blob)
    open(f"{a.out}/vowel3.bin", "wb").write(raw)
    # parity vector for the Rust test: a synthetic signal, its features and log posteriors
    json.dump(
        dict(
            arch=a.arch,
            norm=a.norm,
            lookahead=sum(s[5] for s in SPEC),
            steps=step,
            minutes=spent / 60,
            batch=a.batch,
            seed=a.seed,
            bytes=len(raw),
            packs=a.packs,
            p_hold=a.p_hold,
        ),
        open(f"{a.out}/train_info.json", "w"),
    )
    print("vowel3.bin", len(raw), "bytes")
