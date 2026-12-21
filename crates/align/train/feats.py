"""Log-mel front-end, python mirror of src/features.rs (see there for the definition)."""
import numpy as np
NMEL, NFFT, WIN, HOP_S = 40, 512, 400, 160
FMIN, FMAX = 60.0, 7600.0
PCTL = 0.999
RANGE = 18.42          # nats = 8 decades of log10 power / 2.3026 * ... (Whisper: 8 in log10 amplitude-squared units -> 80 dB): 80 dB = 18.42 nats


def mel_fb():
    mel = lambda f: 2595*np.log10(1+f/700)
    inv = lambda m: 700*(10**(m/2595)-1)
    pts = inv(np.linspace(mel(FMIN), mel(FMAX), NMEL+2))
    freqs = np.arange(NFFT//2+1)*16000/NFFT
    fb = np.zeros((NMEL, NFFT//2+1))
    for i in range(NMEL):
        l, c, r = pts[i:i+3]
        fb[i] = np.clip(np.minimum((freqs-l)/(c-l), (r-freqs)/(r-c)), 0, None)
    return fb.astype(np.float32)


FB = mel_fb()
HANN = (0.5-0.5*np.cos(2*np.pi*np.arange(WIN)/WIN)).astype(np.float32)


def n_frames(n):
    return 0 if n < WIN else 1+(n-WIN)//HOP_S


def raw_logmel(x):
    n = n_frames(len(x))
    idx = np.arange(WIN)[None]+HOP_S*np.arange(n)[:, None]
    fr = x[idx].astype(np.float32)*HANN
    p = np.abs(np.fft.rfft(fr, NFFT, axis=1))**2
    return np.log(p.astype(np.float32)@FB.T+1e-6).astype(np.float32)


def normalise(m, scale, rng=RANGE):
    k = int(np.floor((m.size-1)*PCTL))
    ref = np.partition(m.ravel(), k)[k]
    m = np.maximum(m, ref-rng)
    return ((m-m.mean(0, dtype=np.float64).astype(np.float32))/scale).astype(np.float32)


def features(x, scale):
    return normalise(raw_logmel(x), scale)


# ---- causal normalisation (live vowel labeller, docs/research/prereg-live-vowels.md); mirror of src/features.rs `CausalNorm` ----
# Per frame, with statistics of frames <= t only:
#   peak P[t] = max(max_b L[t,b], P[t-1] - DECAY); clamp C[t,b] = max(L[t,b], P[t] - RANGE)
#   level e[t] = mean_b L[t,b], E[t] = max(e[t], E[t-1] - DECAY); frame t is "loud" if e[t] >= E[t] - GATE
#   band mean M[t] over loud frames: k-th loud frame M_k = M_{k-1} + max(1/k, 1/N0) (C_k - M_{k-1}); unchanged on other frames
#   output (C[t] - M[t]) / scale.
DECAY = 0.0046        # nats per frame (about 2 dB/s)
GATE = 6.91           # 30 dB
N0 = 1000             # frames: running mean over the first 10 s of loud frames, then an EMA with that time constant


def causal_normalise(m, scale, rng=RANGE):
    """m: raw log-mel (T, NMEL) float32 -> causally normalised features (T, NMEL) float32."""
    T = m.shape[0]
    if T == 0:
        return m.astype(np.float32)
    mx = m.max(1).astype(np.float64); lv = m.mean(1, dtype=np.float64)
    P = np.empty(T); E = np.empty(T); p = e = -np.inf
    for t in range(T):
        p = max(mx[t], p-DECAY); e = max(lv[t], e-DECAY); P[t] = p; E[t] = e
    C = np.maximum(m.astype(np.float64), (P-rng)[:, None])
    loud = lv >= E-GATE
    idx = np.nonzero(loud)[0]
    S = C[idx]; K = len(idx)
    M = np.empty_like(S)
    acc = np.zeros(m.shape[1])
    for k in range(K):
        a = max(1.0/(k+1), 1.0/N0)
        acc = acc + a*(S[k]-acc)
        M[k] = acc
    cnt = np.cumsum(loud)-1          # index of the last loud frame <= t (frame 0 is always loud)
    out = (C-M[cnt])/scale
    return out.astype(np.float32)


def features_causal(x, scale):
    return causal_normalise(raw_logmel(x), scale)
