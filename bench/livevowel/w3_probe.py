"""How well could a strong open speech model label vowels without the text? (docs/research/prereg-live-vowels-3.md): a frozen Hugging Face encoder with a
small trained head on the phones of a few hours of the training packs, run on the explore streams.
   w3_probe.py STREAMS PACKS_ROOT MODEL_ID NAME [--hours 4] [--layers 9,12,15,18] [--head-out FILE.pt]
PACKS_ROOT: directory of packs (cv_data.Packs layouts, one or more levels as PACKS_ROOT/<source>/<pack>/labels.parquet). Writes <cond>/<spk>.NAME.lp (as
livevowel_cli: 10 ms frames centred at 12.5 ms + 10 ms t; the encoder's 20 ms frames share that grid). Prints pooled figures only."""

import argparse, glob, os, sys, time
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, "../../crates/align/train")]
import cv_data, w3_eval as W

FS, SEG = 16000, 10


class Enc:
    def __init__(s, mid, layers):
        from transformers import AutoModel, AutoFeatureExtractor

        s.m = AutoModel.from_pretrained(mid).eval()
        s.layers = layers
        s.norm = getattr(
            AutoFeatureExtractor.from_pretrained(mid), "do_normalize", True
        )
        s.m.encoder.layers = s.m.encoder.layers[: max(layers)]

    @torch.inference_mode()
    def __call__(s, x):
        """(n,) audio -> (T20, L, D) float16; frame i centred at 12.5 ms + 20 ms i."""
        x = torch.from_numpy(np.asarray(x, np.float32))
        if s.norm:
            x = (x - x.mean()) / (x.std() + 1e-5)
        h = s.m(x[None], output_hidden_states=True).hidden_states
        return torch.stack([h[k][0] for k in s.layers], 1).to(torch.float16).numpy()


class Head(nn.Module):
    def __init__(s, L, D, w=256):
        super().__init__()
        s.a = nn.Parameter(torch.zeros(L))
        s.ln = nn.LayerNorm(D, elementwise_affine=False)
        s.i = nn.Linear(D, w)
        s.c = nn.ModuleList([nn.Conv1d(w, w, 3, padding=1) for _ in range(3)])
        s.o = nn.Conv1d(w, W.NC, 1)

    def forward(s, h):
        """(B, T20, L, D) -> (B, 2 T20, NC)"""
        z = (s.ln(h.float()) * torch.softmax(s.a, 0)[:, None]).sum(2)
        z = (
            F.gelu(s.i(F.dropout(z, 0.1, s.training)))
            .transpose(1, 2)
            .repeat_interleave(2, 2)
        )
        for c in s.c:
            z = z + F.gelu(c(z))
        return s.o(z).transpose(1, 2)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("streams")
    ap.add_argument("packs")
    ap.add_argument("mid")
    ap.add_argument("name")
    ap.add_argument("--hours", type=float, default=4)
    ap.add_argument("--layers", default="9,12,15,18")
    ap.add_argument("--head-out", default="")
    ap.add_argument("--steps", type=int, default=3000)
    a = ap.parse_args()
    enc = Enc(a.mid, [int(v) for v in a.layers.split(",")])
    src = [cv_data.Packs(d, "train") for d in sorted(glob.glob(f"{a.packs}/*/"))]
    for k in src:
        k.by_sex = [b for b in k.by_sex if b]
        k.by_sex = k.by_sex if len(k.by_sex) == 2 else [k.by_sex[0]] * 2
    rng = np.random.default_rng(0)
    n = int(a.hours * 3600 / SEG)
    X, Y = None, []
    t0 = time.time()
    nf = SEG * 100 - 2
    for i in range(n):
        x, y = src[i % len(src)].example(rng, SEG * FS, nf, p_speed=0.0)
        h = enc(x)
        if i == 0:
            X = np.zeros((n, *h.shape), np.float16)
        X[i] = h
        Y.append(y)
        if i % 100 == 0:
            print("encoded", i, "%.0fs" % (time.time() - t0), flush=True)
    Y = np.stack(Y)
    m = min(2 * X.shape[1], nf) // 2
    X, Y = X[:, :m], torch.from_numpy(Y[:, : 2 * m])
    head = Head(X.shape[2], X.shape[3])
    opt = torch.optim.AdamW(head.parameters(), 1e-3, weight_decay=1e-2)
    ho = max(1, n // 20)
    for s in range(a.steps):
        for g in opt.param_groups:
            g["lr"] = 1e-3 * 0.5 * (1 + np.cos(np.pi * s / a.steps))
        j = rng.integers(ho, n, 16)
        head.train()
        loss = F.cross_entropy(
            head(torch.from_numpy(X[np.sort(j)])).flatten(0, 1), Y[np.sort(j)].flatten()
        )
        opt.zero_grad()
        loss.backward()
        opt.step()
        if s % 300 == 0:
            head.eval()
            with torch.no_grad():
                p = torch.cat(
                    [head(torch.from_numpy(X[k : k + 8])) for k in range(0, ho, 8)]
                )
            print(
                s,
                "loss %.3f" % loss.item(),
                "held-out frame accuracy %.3f"
                % (p.argmax(-1) == Y[:ho]).float().mean(),
                flush=True,
            )
    if a.head_out:
        torch.save(dict(head=head.state_dict(), mid=a.mid, layers=a.layers), a.head_out)
    del X
    head.eval()
    for s in W.load(a.streams):
        x = s.audio()
        T = 1 + (len(x) - 400) // 160
        out = np.zeros((T, W.NC), np.float32)
        hop, win = 15 * FS, 20 * FS
        for o in range(0, max(len(x) - FS // 2, 1), hop):  # 20 s windows, the middle 15 s of each kept
            with torch.no_grad():
                p = torch.log_softmax(
                    head(torch.from_numpy(enc(x[o : o + win])[None])), -1
                )[0].numpy()
            a0 = o // 160
            k = 250 if o else 0
            e = min(len(p), T - a0)
            out[a0 + k : a0 + e] = p[k:e]
            if o + win >= len(x):
                out[a0 + e :] = p[e - 1]
                break
        out.tofile(f"{s.base}.{a.name}.lp")
    print("done", "%.0fs" % (time.time() - t0))


if __name__ == "__main__":
    main()
