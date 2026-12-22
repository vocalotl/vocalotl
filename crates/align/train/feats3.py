"""Causal feature normalisation, kind 2 (whole-vowel labeller, docs/research/prereg-live-vowels-3.md); mirror of src/features.rs `CausalNorm2`.
Kind 1 (feats.causal_normalise) takes the running mean of each band, so a vowel held for seconds becomes its own mean and vanishes. Kind 2 keeps
the running level and a spectral shape apart: the shape starts from a prior (mean speech spectrum, weight PRIOR_N frames) and learns only from
frames that change, so a held sound or steady noise does not pull it.
Per raw log-mel frame L[t, b], statistics of frames <= t only:
  P = max(max_b L, P - DECAY); C = max(L, P - RANGE); e = mean_b L; E = max(e, E - DECAY); loud: e >= E - GATE (as kind 1)
  c = mean_b C; D = C - c; slow shape F += (D - F) / FAST (F = D on the first frame); novelty r = rms_b(D - F) before the update
  loud frames, k-th: level A += max(1/k, 1/N0) (c - A); w = clip((r - NOV0) / NOV1, 0, 1); W = min(W + w, N0); S += w / W (D - S)
  output (C - A - S) / scale;  W starts at PRIOR_N, S at the prior."""

import numpy as np
import feats

DECAY, GATE, N0 = feats.DECAY, feats.GATE, float(feats.N0)
PRIOR_N, FAST, NOV0, NOV1 = 200.0, 30.0, 0.4, 0.6

try:
    from numba import njit
except ImportError:

    def njit(f=None, **k):
        return f if f else (lambda g: g)


@njit(cache=False)
def _norm2(L, prior, scale, rng):
    T, B = L.shape
    out = np.empty((T, B), np.float32)
    P = E = -1e30
    A = 0.0
    k = 0
    W = PRIOR_N
    S = prior.copy()
    F = np.zeros(B)
    C = np.zeros(B)
    D = np.zeros(B)
    for t in range(T):
        mx = -1e30
        e = 0.0
        for b in range(B):
            v = L[t, b]
            if v > mx:
                mx = v
            e += v
        e /= B
        P = max(mx, P - DECAY)
        E = max(e, E - DECAY)
        c = 0.0
        for b in range(B):
            C[b] = max(L[t, b], P - rng)
            c += C[b]
        c /= B
        r = 0.0
        for b in range(B):
            D[b] = C[b] - c
            if t == 0:
                F[b] = D[b]
            r += (D[b] - F[b]) ** 2
            F[b] += (D[b] - F[b]) / FAST
        r = np.sqrt(r / B)
        if e >= E - GATE:
            k += 1
            A += max(1.0 / k, 1.0 / N0) * (c - A)
            w = min(max((r - NOV0) / NOV1, 0.0), 1.0)
            if w > 0:
                W = min(W + w, N0)
                for b in range(B):
                    S[b] += w / W * (D[b] - S[b])
        for b in range(B):
            out[t, b] = (C[b] - A - S[b]) / scale
    return out


def features2(x, prior, scale, rng=feats.RANGE):
    return _norm2(
        feats.raw_logmel(x).astype(np.float64),
        np.asarray(prior, np.float64),
        float(scale),
        float(rng),
    )


def shape_of(x, rng=feats.RANGE):
    """Mean spectral shape of the loud frames of x (for the prior)."""
    L = feats.raw_logmel(x).astype(np.float64)
    L = np.maximum(L, L.max() - rng)
    e = L.mean(1)
    L = L[e >= e.max() - GATE]
    return (L - L.mean(1, keepdims=True)).mean(0)
