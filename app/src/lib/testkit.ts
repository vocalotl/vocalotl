// Test helper: a stored session with chosen numbers.
import type { Cues } from './analysis';
import { METHOD_VERSION } from './method';
import { voiceMeasures, type VoiceMeasures } from './voice';
import type { Session } from './storage';

/// Weight and CPPS of a take that measured them well (counts like the Rainbow Passage fixture).
export function mkVoice(): VoiceMeasures {
  return voiceMeasures(
    {
      f0: { median_hz: 200, n_voiced: 2500 } as never,
      weight: {
        h1h2_star_db: 6,
        h2h4_star_db: 6,
        h1a3_star_db: 20,
        n_frames_corrected: 456,
        n_frames_h2h4_star: 456,
        n_frames_h1a3_star: 456,
        n_frames: 456,
        n_tokens: 34,
        formant_ceiling_hz: 5000,
        correction: 'iseli-alwan-2007-z',
        cpps_praat_vowels_db: 15,
        cpps_praat_vowels_frames: 4255,
        cpps_praat_fit: 'robust',
      },
    },
    [],
  );
}

export function mkSession(
  id: string,
  iso: string,
  o: Partial<Cues> & { bytes?: number } = {},
): Session {
  const { bytes, ...own } = o;
  const cues: Cues = {
    f0MedianHz: 200,
    f0MedianCi: [195, 206],
    f0P90Hz: 260,
    f0SdSt: 3,
    f0VoicedSeconds: 25,
    scale: 1.0,
    scaleCi: [0.98, 1.02],
    ceilingHz: 5000,
    vowelTokens: 50,
    f2NormMedian: null,
    sPeakHzMedian: null,
    vowelDispersion: null,
    h1h2StarDb: null,
    cppsDb: null,
    ...own,
  };
  return {
    id,
    createdAt: iso,
    source: 'file',
    passage: 'rainbow',
    device: { userAgent: 'test', sampleRate: 16000 },
    appVersion: '0.1.0',
    methodVersion: METHOD_VERSION,
    audio: bytes ? { rate: 16000, samples: bytes / 2, bytes } : undefined,
    result: {
      cues,
      passage: {
        durationS: 60,
        wordsInScript: 100,
        wordsFound: 100,
        wordsAt: Array.from({ length: 100 }, (_, i) => i),
        garbageFrac: 0,
        creakFrac: 0,
        vowelConfMean: 0.9,
        vowelIntervals: 60,
        vowelTokens: 50,
        snrDb: 30,
        clipFrac: 0,
      },
      checks: {
        sample_rate: 16000,
        seconds: 60,
        peak_db: -12,
        peak_abs: 0.25,
        clip_frac: 0,
        voiced_seconds: 25,
        noise_floor_db: -60,
        snr_db: 30,
        digital_silence_frac: 0,
        pause_floor_change_db: 0,
        pause_runs: [],
        band_db: [],
        speech_band_db: [],
        findings: [],
        thresholds: { provisional: true },
      },
      flags: [],
      quality: { excluded: {}, notes: [] },
      voice: mkVoice(),
    },
  };
}

/** A whispered copy of speech: each 20 ms keeps its spectral envelope (linear prediction) and is driven by noise instead
 *  of the voice, so there are formants and no pitch. `bw` under 1 blurs the formants. Synthetic, from a fixed generator. */
export function whisper(x: Float32Array, rate = 16000, bw = 1): Float32Array {
  const N = Math.round(rate * 0.02);
  const P = 18;
  const y = new Float32Array(x.length);
  let seed = 1;
  const noise = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
  for (let s = 0; s + N <= x.length; s += N) {
    const r = Array.from({ length: P + 1 }, (_, k) => {
      let v = 0;
      for (let i = s + k; i < s + N; i++) v += x[i] * x[i - k];
      return v;
    });
    if (r[0] <= 0) continue;
    r[0] *= 1.0001;
    // Levinson-Durbin
    let a = [1];
    let err = r[0];
    for (let m = 1; m <= P; m++) {
      let k = r[m];
      for (let i = 1; i < m; i++) k += a[i] * r[m - i];
      k = -k / err;
      a = [...a.map((v, i) => (i ? v + k * a[m - i] : 1)), k];
      err *= 1 - k * k;
    }
    // uniform noise in [-1, 1] has variance 1/3
    const gain = Math.sqrt((3 * err) / N);
    for (let i = s; i < s + N; i++) {
      let v = gain * noise();
      for (let j = 1; j <= P && i - j >= 0; j++) v -= a[j] * bw ** j * y[i - j];
      y[i] = v;
    }
  }
  return y;
}
