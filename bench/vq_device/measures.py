"""Weight readings of one take from vocalotl-cues output (docs/research/prereg-vq-device.md). Standard library only.

`reading(line, m)`: the app's value of measure m with its usable rule, or None. Measures: h12 (H1*-H2*), h24 (H2*-H4*), h13
(H1*-A3*), cpps (CPPS, vowels), and the candidates computed from the frame list (`--weight-frames`):
- h12_lf: H1*-H2* with a low-frequency roll-off removed. The take is fitted as y_t = theta - D(f0_t; fc), where D is the
  H1-H2 change a 2nd-order high-pass at fc causes, D(f; fc) = A(f) - A(2f), A(f) = 10 log10(1 + (fc/f)^4); fc on FC_GRID, theta
  the median of y_t + D; the fc with the smallest mean absolute residual is kept only if it beats fc = 0 by LF_MARGIN dB.
- h12_tm: H1*-H2* as the mean of per-token medians (each vowel token counts once, however long)."""

import math

MIN_WEIGHT_FRAMES = 150
MIN_CPPS_FRAMES = 1000
FC_GRID = [0] + list(range(60, 401, 10))
LF_MARGIN = 0.10


def median(v):
    v = sorted(v)
    n = len(v)
    if n == 0:
        return float("nan")
    return v[n // 2] if n % 2 else 0.5 * (v[n // 2 - 1] + v[n // 2])


def atten(f, fc):
    return 10.0 * math.log10(1.0 + (fc / f) ** 4) if fc > 0 else 0.0


def lf_fit(frames):
    """frames: [(f0, h1h2_star)] -> (theta, fc)."""
    best = None
    for fc in FC_GRID:
        d = [atten(f, fc) - atten(2 * f, fc) for f, _ in frames]
        z = [y + di for (_, y), di in zip(frames, d)]
        th = median(z)
        loss = sum(abs(v - th) for v in z) / len(z)
        if fc == 0:
            base = (loss, th, 0)
        if best is None or loss < best[0]:
            best = (loss, th, fc)
    if best[2] != 0 and base[0] - best[0] < LF_MARGIN:
        best = base
    return best[1], best[2]


def frames_of(line):
    w = line.get("dsp", {}).get("weight") or {}
    out = []
    for fr in w.get("frames") or []:
        f, y = fr.get("f0"), fr.get("h1h2_star")
        if (
            isinstance(f, (int, float))
            and isinstance(y, (int, float))
            and f > 0
            and math.isfinite(y)
        ):
            out.append((fr.get("token"), f, y))
    return out


def reading(line, m):
    if line.get("status") != "ok":
        return None
    w = line.get("dsp", {}).get("weight") or {}
    num = lambda k: w.get(k) if isinstance(w.get(k), (int, float)) else None
    if m == "h12":
        return (
            num("h1h2_star_db")
            if (num("n_frames_corrected") or 0) >= MIN_WEIGHT_FRAMES
            else None
        )
    if m == "h24":
        return (
            num("h2h4_star_db")
            if (num("n_frames_h2h4_star") or 0) >= MIN_WEIGHT_FRAMES
            else None
        )
    if m == "h13":
        return (
            num("h1a3_star_db")
            if (num("n_frames_h1a3_star") or 0) >= MIN_WEIGHT_FRAMES
            else None
        )
    if m == "cpps":
        return (
            num("cpps_praat_vowels_db")
            if (num("cpps_praat_vowels_frames") or 0) >= MIN_CPPS_FRAMES
            else None
        )
    fr = frames_of(line)
    if len(fr) < MIN_WEIGHT_FRAMES:
        return None
    if m == "h12_lf":
        return lf_fit([(f, y) for _, f, y in fr])[0]
    if m == "h12_tm":
        tok = {}
        for t, _, y in fr:
            tok.setdefault(t, []).append(y)
        return sum(median(v) for v in tok.values()) / len(tok)
    raise ValueError(m)


def lf_cutoff(line):
    fr = frames_of(line)
    return (
        lf_fit([(f, y) for _, f, y in fr])[1] if len(fr) >= MIN_WEIGHT_FRAMES else None
    )
