// Synthetic voices of the live pitch research (docs/research/prereg-live-pitch-smoothing.md): a harmonic source with cycle jitter,
// shimmer and a slow F0 wander, through three vowel formants (/a/), plus breath noise. `contour(t)` is the intended F0 (Hz); the true
// F0 also carries the wander and the jitter. Deterministic per seed.
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

export function voice(contour: (t: number) => number, seconds: number, rate: number, seed: number): Float32Array {
  const r = rng(seed);
  const n = Math.round(seconds * rate);
  const src = new Float32Array(n);
  let ph = 0;
  let wander = 0;
  let cyc = 1 + 0.005 * gauss(r);
  let amp = 1 + 0.03 * gauss(r);
  const a = Math.exp((-2 * Math.PI * 3) / rate); // the wander: one-pole low-passed noise, about 3 Hz wide, SD 0.3 %
  const wScale = 0.003 / Math.sqrt((1 - a) / (1 + a));
  for (let i = 0; i < n; i++) {
    wander = a * wander + (1 - a) * gauss(r);
    const f = contour(i / rate) * (1 + wScale * wander) * cyc;
    if (!(f > 0)) {
      src[i] = 0;
      continue;
    }
    const prev = ph;
    ph += f / rate;
    if (Math.floor(ph) !== Math.floor(prev)) {
      cyc = 1 + 0.005 * gauss(r);
      amp = 1 + 0.03 * gauss(r);
    }
    let v = 0;
    const kmax = Math.min(40, Math.floor(rate / 2 / f) - 1);
    for (let k = 1; k <= kmax; k++) v += Math.sin(2 * Math.PI * k * ph) / k;
    src[i] = amp * v;
  }
  // formants of /a/ (Hz, bandwidth Hz)
  let y: Float32Array = src;
  for (const [fc, bw] of [
    [700, 110],
    [1220, 120],
    [2600, 160],
  ]) {
    const R = Math.exp((-Math.PI * bw) / rate);
    const c1 = 2 * R * Math.cos((2 * Math.PI * fc) / rate);
    const c2 = -R * R;
    const g = 1 - c1 - c2;
    const out = new Float32Array(n);
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < n; i++) {
      const v = g * y[i] + c1 * y1 + c2 * y2;
      out[i] = v;
      y2 = y1;
      y1 = v;
    }
    y = out;
  }
  let e = 0;
  for (let i = 0; i < n; i++) e += y[i] * y[i];
  const rms = Math.sqrt(e / n) || 1;
  const noise = 0.1; // breath noise 20 dB under the voice
  for (let i = 0; i < n; i++) y[i] = (0.1 * y[i]) / rms + 0.1 * noise * gauss(r) * (contour(i / rate) > 0 ? 1 : 0.05);
  return y;
}

/** Every item starts with LEAD_S of room noise only (the breath-noise generator at its quiet level), as a live session does. */
export const LEAD_S = 0.5;
const lead = (c: (t: number) => number) => (t: number) => (t < LEAD_S ? 0 : c(t - LEAD_S));
export const steady = (f: number) => lead(() => f);
export const step = (f: number, stSize: number, at = 1.0) => lead((t: number) => (t < at ? f : f * 2 ** (stSize / 12)));
export const glide = (f: number, stSize: number, t0 = 0.5, dur = 1.0) =>
  lead((t: number) => f * 2 ** ((stSize / 12) * Math.min(1, Math.max(0, (t - t0) / dur))));
