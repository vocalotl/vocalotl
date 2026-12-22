// Hear it on the Live screen: a generated tone and a comparison voice picked by rule from the existing reference clips.
import { st } from './livepitch';
import type { Reference } from './reference';

/** A steady tone with a few harmonics and short fades, 16-bit mono (played through the audio element). */
export function tone(hz: number, seconds = 3, rate = 16000): Int16Array {
  const n = Math.round(seconds * rate);
  const x = new Int16Array(n);
  const fade = Math.round(0.08 * rate);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    let v = 0;
    for (let k = 1; k <= 4; k++)
      v += Math.sin(2 * Math.PI * hz * k * t) / k ** 1.5;
    const env = Math.min(1, i / fade, (n - 1 - i) / fade);
    x[i] = Math.round(v * 0.25 * env * 32767);
  }
  return x;
}

export interface Voice {
  clip: string;
  f0: number;
  scale: number;
  corpus: string;
}
export type Pick = 'nearest' | 'brighter' | 'darker' | 'typical';

/** Comparison voices with a clip, close to a pitch: within 1 semitone if there are at least 5, else 2, else 4. */
export function voicesNear(ref: Reference, hz: number): Voice[] {
  const all: Voice[] = [];
  for (let i = 0; i < ref.n; i++)
    if (ref.clip?.[i])
      all.push({
        clip: ref.clip[i],
        f0: ref.f0[i],
        scale: ref.scale[i],
        corpus: ref.corpus[i],
      });
  for (const w of [1, 2, 4, 12]) {
    const near = all.filter((v) => Math.abs(st(v.f0, hz)) <= w);
    if (near.length >= 5 || w === 12) return near;
  }
  return [];
}

/** One voice by rule; ties go to the table order, so the choice is the same every time. `around` is the scale of "typical" (default: the median of the voices near the pitch). */
export function pickVoice(
  ref: Reference,
  hz: number,
  how: Pick,
  around?: number,
): Voice | null {
  const near = voicesNear(ref, hz);
  if (!near.length) return null;
  if (how === 'nearest') {
    let best = near[0];
    let all = Infinity;
    for (let i = 0; i < ref.n; i++) {
      if (!ref.clip?.[i]) continue;
      const d = Math.abs(st(ref.f0[i], hz));
      if (d < all) {
        all = d;
        best = {
          clip: ref.clip[i],
          f0: ref.f0[i],
          scale: ref.scale[i],
          corpus: ref.corpus[i],
        };
      }
    }
    return best;
  }
  const by = [...near].sort((a, b) => a.scale - b.scale);
  if (how === 'brighter')
    return by[Math.min(by.length - 1, Math.floor(by.length * 0.85))];
  if (how === 'darker') return by[Math.floor(by.length * 0.15)];
  const s0 = around ?? by[by.length >> 1].scale;
  return by.reduce((a, b) =>
    Math.abs(b.scale - s0) < Math.abs(a.scale - s0) ? b : a,
  );
}
