"""Train the live vowel labeller (docs/research/prereg-live-vowels.md): a CNN phone classifier with at most `--right` frames of look-ahead
and causal feature normalisation (feats.causal_normalise), on augmented LibriSpeech train-clean-100 with our MFA labels. Exports `livevowel.bin`
(model format CNN3, src/cnn.rs).

usage: train_live.py --libri DIR --parquet FILE --pools DIR --speakers bench/livevowel/speakers.json --out DIR [--minutes M] [--width W]
       [--ahead 1,2,4] [--causal 8,16,32] [--k0 3] [--cv PACKS --p-cv P]
Layers: an input convolution of width k0 (centred), residual layers with dilations `ahead` (centred: each adds its dilation to the look-ahead)
and `causal` (taps t-2d, t-d, t only). The 40 stage-A speakers of `--speakers` (train-clean-100, held out) are never read.
Examples are 8 s crops normalised causally from the crop start (so the network sees cold and warm normaliser states); 25 % are two pre-rendered
codec segments back to back. With probability 0.3 a 0.3-1.5 s span is replaced by silence before augmentation, so added noise appears alone
(labelled silence/other).
With --cv (docs/research/prereg-live-vowels-2.md) a share P of the examples are Common Voice clips of one speaker joined with short silences
(cv_data.py, split `train` of the private packs): half of them through the same augmentation, half with a gain change only, so the network
also hears real devices as they are."""
import argparse, json, os, sys, time
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from scipy import signal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common, feats, data, pools as P
import augment as aug

ap = argparse.ArgumentParser()
ap.add_argument('--libri', required=True); ap.add_argument('--parquet', required=True); ap.add_argument('--pools', required=True)
ap.add_argument('--speakers', required=True); ap.add_argument('--out', required=True)
ap.add_argument('--minutes', type=float, default=10); ap.add_argument('--steps', type=int, default=0)
ap.add_argument('--width', type=int, default=160); ap.add_argument('--ahead', default='1,2,4'); ap.add_argument('--causal', default='8,16,32')
ap.add_argument('--k0', type=int, default=3); ap.add_argument('--batch', type=int, default=12)
ap.add_argument('--lr', type=float, default=2e-3); ap.add_argument('--seed', type=int, default=0); ap.add_argument('--threads', type=int, default=0)
ap.add_argument('--subset', type=float, default=1.0)
ap.add_argument('--cv', default=''); ap.add_argument('--p-cv', type=float, default=0.5)
a = ap.parse_args()
common.assert_not_locked(a.libri, a.parquet, a.pools, a.out)
torch.set_num_threads(a.threads or os.cpu_count()); torch.manual_seed(a.seed)
os.makedirs(a.out, exist_ok=True)
AHEAD = [int(v) for v in a.ahead.split(',') if v]; CAUSAL = [int(v) for v in a.causal.split(',') if v]
SEG2 = 2*data.SEG                      # 8 s
NF2 = feats.n_frames(SEG2)             # 798 frames
held = set()
lst = json.load(open(a.speakers))
for part in ('explore', 'confirm'):
    for v in lst['A'][part].values():
        held.update(v)
assert len(held) == 40

corpus = data.Corpus(a.libri, a.parquet, subset=a.subset, seed=a.seed)
train_idx = np.array([i for i, it in enumerate(corpus.items) if it[2] not in held and it[3] >= 8.5])
assert not ({corpus.items[i][2] for i in train_idx} & held)
print('corpus', len(corpus), 'train utts', len(train_idx), 'h', corpus.dur[train_idx].sum()/3600, 'held-out speakers', len(held), flush=True)
augm = P.make_augmenter(a.pools, 'train')
pool = P.load_codec_pool(a.pools)
pool_ok = np.array([j for j in range(len(pool)) if corpus.items[int(pool.utt[j])][2] not in held]) if pool is not None else np.array([], int)
print('codec pool segments usable', len(pool_ok), flush=True)
cv = None
if a.cv:
    import cv_data
    cv = cv_data.Packs(a.cv, 'train')
    print('Common Voice speakers', len(cv.names), 'clips', sum(len(v) for v in cv.spk.values()),
          'h %.1f' % (sum(c[2] for v in cv.spk.values() for c in v)/common.SR/3600), 'share of examples', a.p_cv, flush=True)
w_tr = corpus.dur[train_idx]/corpus.dur[train_idx].sum()


def example(rng):
    """(audio 8 s, frame labels NF2)."""
    if cv is not None and rng.random() < a.p_cv:
        x, y = cv.example(rng, SEG2, NF2)
        return (augm(x, rng) if rng.random() < 0.5 else aug.gain_clip(x, rng, p_clip=0.0)), y
    if len(pool_ok) and rng.random() < 0.25:
        xs, ys = [], []
        for _ in range(2):
            j = pool_ok[rng.integers(len(pool_ok))]
            xs.append(pool.data[j].astype(np.float32)/32768.0)
            ys.append(corpus.frame_labels(int(pool.utt[j]), int(pool.start[j]), data.NF))
        # frames 398, 399 straddle the junction: label them silence/other
        return np.concatenate(xs), np.concatenate([ys[0], np.zeros(NF2-2*data.NF, np.int64), ys[1]])
    i = int(train_idx[rng.choice(len(train_idx), p=w_tr)])
    f = rng.uniform(0.85, 1.2) if rng.random() < 0.5 else 1.0
    p = int(round(100/f)); f = 100/p
    n_src = int(np.ceil(SEG2*f))+2*160
    n_max = int(corpus.dur[i]*common.SR)
    s0 = 160*int(rng.integers(0, max((n_max-n_src)//160, 1)))
    x = data.read_crop(corpus.items[i], s0, n_src)
    if f != 1.0:
        x = signal.resample_poly(x, p, 100).astype(np.float32)
    x = x[:SEG2].copy()
    y = corpus.frame_labels(i, s0, NF2, f)
    if rng.random() < 0.3:
        g0 = int(rng.integers(0, SEG2-24000)); gl = int(rng.uniform(0.3, 1.5)*common.SR)
        x[g0:g0+gl] = 0.0
        t = 0.01*np.arange(NF2)*common.SR+200           # frame centres (samples)
        y = np.where((t >= g0) & (t < g0+gl), 0, y)
    return augm(x, rng), y


def batch(step, B, scale):
    rng = np.random.default_rng([a.seed, step])
    xs, ys = [], []
    for _ in range(B):
        x, y = example(rng)
        xs.append(feats.features_causal(x, scale)); ys.append(y)
    return np.stack(xs).transpose(0, 2, 1).copy(), np.stack(ys)


def stream(B, scale, depth=6, workers=2):
    from collections import deque
    from concurrent.futures import ThreadPoolExecutor
    ex = ThreadPoolExecutor(workers); futs = deque(); s = 0
    for _ in range(depth):
        futs.append(ex.submit(batch, s, B, scale)); s += 1
    while True:
        b = futs.popleft().result()
        futs.append(ex.submit(batch, s, B, scale)); s += 1
        yield b


sc = []
for s in range(80):
    rng = np.random.default_rng([a.seed, 10**6+s]); x, _ = example(rng); sc.append(feats.features_causal(x, 1.0))
scale = float(np.std(np.concatenate(sc))); del sc
print('feature scale', scale, flush=True)
prior = np.zeros(len(common.CLASSES))
for s in range(30):
    prior += np.bincount(batch(10**7+s, 4, scale)[1].ravel(), minlength=len(common.CLASSES))
prior = (prior+1.0)/(prior+1.0).sum()


class Net(nn.Module):
    """Layers as (conv, bn, k, dil, right); `right` = look-ahead frames of the layer (left pad = dil (k-1) - right)."""
    def __init__(s, w, nc):
        super().__init__()
        s.spec = [(a.k0, 1, (a.k0-1)//2)] + [(3, d, d) for d in AHEAD] + [(3, d, 0) for d in CAUSAL]
        s.convs = nn.ModuleList([nn.Conv1d(40 if i == 0 else w, w, k, dilation=d) for i, (k, d, _) in enumerate(s.spec)])
        s.bns = nn.ModuleList([nn.BatchNorm1d(w) for _ in s.spec])
        s.out = nn.Conv1d(w, nc, 1)

    def forward(s, x):
        h = None
        for i, ((k, d, r), c, b) in enumerate(zip(s.spec, s.convs, s.bns)):
            inp = x if i == 0 else h
            y = torch.relu(b(c(F.pad(inp, (d*(k-1)-r, r)))))
            h = y if i == 0 else h+y
        return s.out(h)


net = Net(a.width, len(common.CLASSES))
look = sum(r for _, _, r in net.spec)
print('params', sum(p.numel() for p in net.parameters()), 'look-ahead frames', look, flush=True)
opt = torch.optim.AdamW(net.parameters(), a.lr, weight_decay=1e-2)
t0 = time.time(); budget = a.minutes*60; step = 0; ema = None
st = stream(a.batch, scale)
while (step < a.steps) if a.steps else (time.time()-t0 < budget):
    frac = step/a.steps if a.steps else (time.time()-t0)/budget
    lr = a.lr*min(1.0, (step+1)/50)*0.5*(1+np.cos(np.pi*frac))
    for g in opt.param_groups:
        g['lr'] = lr
    xb, yb = next(st)
    net.train()
    loss = F.cross_entropy(net(torch.from_numpy(xb)), torch.from_numpy(yb))
    opt.zero_grad(); loss.backward(); opt.step(); step += 1
    ema = loss.item() if ema is None else 0.98*ema+0.02*loss.item()
    if step % 50 == 0:
        print(step, 'loss %.3f' % ema, 'lr %.5f' % lr, '%.0fs' % (time.time()-t0), flush=True)
print('steps', step, 'seconds %.0f' % (time.time()-t0), 'frames seen %.1f h' % (step*a.batch*NF2/100/3600), flush=True)
net.eval()
torch.save(net.state_dict(), f'{a.out}/net.pt')


def fold(c, b):
    s_ = b.weight/torch.sqrt(b.running_var+b.eps)
    return c.weight*s_[:, None, None], (c.bias-b.running_mean)*s_+b.bias


layers = [(fold(c, b), k, d, 0 if i == 0 else 1, r) for i, ((k, d, r), c, b) in enumerate(zip(net.spec, net.convs, net.bns))]
layers.append(((net.out.weight, net.out.bias), 1, 1, 2, 0))
hdr = [0x434e4e33, len(layers)]; blob = bytearray()
for (w, b), k, d, kind, r in layers:
    w = w.detach().numpy(); b = b.detach().numpy().astype(np.float32)
    sc_ = np.abs(w).max((1, 2))/127+1e-12; q = np.round(w/sc_[:, None, None]).astype(np.int8)
    hdr += [w.shape[0], w.shape[1], w.shape[2], d, kind, r]
    blob += sc_.astype(np.float32).tobytes()+b.tobytes()+np.ascontiguousarray(q.transpose(2, 1, 0)).tobytes()
hdr += [len(common.CLASSES), 1]          # classes, normalisation 1 = causal (feats.causal_normalise)
raw = np.array(hdr, np.int32).tobytes()+np.array([feats.RANGE, scale], np.float32).tobytes()+np.log(prior).astype(np.float32).tobytes()+bytes(blob)
open(f'{a.out}/livevowel.bin', 'wb').write(raw)
json.dump(dict(width=a.width, k0=a.k0, ahead=AHEAD, causal=CAUSAL, lookahead_frames=look, scale=scale, steps=step, seconds=time.time()-t0,
               batch=a.batch, bytes=len(raw), seed=a.seed, held_out=sorted(held),
               cv_speakers=len(cv.names) if cv else 0, p_cv=a.p_cv if cv else 0), open(f'{a.out}/train_info.json', 'w'))
print('livevowel.bin', len(raw), 'bytes')
