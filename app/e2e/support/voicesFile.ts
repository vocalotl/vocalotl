/** A made-up map in the shape of data/app/voices.json, which the app parses strictly. */
export function voicesFile(v: {
  f0: number[];
  scale: number[];
  label: string[];
  corpus: string[];
  clip: string[];
}) {
  const n = v.f0.length;
  const none = v.f0.map(() => null);
  return {
    schema: 'vocalotl-voices/1',
    source: 'test',
    labels: 'test',
    n,
    label: v.label,
    corpus: v.corpus,
    clip: v.clip,
    dur: v.f0.map(() => 10),
    values: {
      f0_med: v.f0,
      f0_p90: none,
      f0_sd: none,
      ln_s: v.scale,
      f2n: v.f0.map(() => 0),
      ln_speak: none,
      vdisp: none,
    },
    heard: {
      less: v.f0.map(() => 1),
      at: none,
      lo: none,
      hi: none,
      q1: none,
      q3: none,
    },
  };
}
