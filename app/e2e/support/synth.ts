// Synthetic recordings for the bad-recording specs: variants of the committed fixture (tests/fixtures/fixture.wav, made by
// make_fixture.py). No recording of a person is used or written. The generators are deterministic.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const RATE = 16000;
const fixturePath = resolve(
  import.meta.dirname,
  '../../tests/fixtures/fixture.wav',
);

/** The fixture as floats (16 kHz, mono, 16 bit). */
export function fixtureSamples(): Float32Array {
  const b = readFileSync(fixturePath);
  const n = (b.length - 44) >> 1;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = b.readInt16LE(44 + 2 * i) / 32768;
  return x;
}

/** A mono 16 kHz, 16-bit WAV file. */
export function wav(x: Float32Array): Buffer {
  const b = Buffer.alloc(44 + 2 * x.length);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + 2 * x.length, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(2 * x.length, 40);
  for (let i = 0; i < x.length; i++)
    b.writeInt16LE(
      Math.round(Math.max(-1, Math.min(1, x[i])) * 32767),
      44 + 2 * i,
    );
  return b;
}

/** White noise from a fixed generator, `rms` times a uniform in [-1, 1] added to the take. */
export function withNoise(x: Float32Array, amp: number): Float32Array {
  let seed = 1;
  return x.map(
    (v) =>
      v + amp * (((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1),
  );
}

/** Windowed-sinc low-pass (Blackman, 255 taps) at `fc` Hz: a take with no high sounds. */
export function lowpass(x: Float32Array, fc: number, n = 255): Float32Array {
  const h = new Float32Array(n);
  const m = (n - 1) / 2;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const k = i - m;
    const w =
      0.42 -
      0.5 * Math.cos((2 * Math.PI * i) / (n - 1)) +
      0.08 * Math.cos((4 * Math.PI * i) / (n - 1));
    h[i] =
      (k === 0
        ? (2 * fc) / RATE
        : Math.sin(((2 * Math.PI * fc) / RATE) * k) / (Math.PI * k)) * w;
    sum += h[i];
  }
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    let a = 0;
    for (let j = 0; j < n && i - j >= 0; j++) a += (h[j] / sum) * x[i - j];
    y[i] = a;
  }
  return y;
}

/** One file per reason a take is not saved, and per measure that is left out. Each is a variant of the fixture. */
export function variants() {
  const x = fixtureSamples();
  return {
    /** 45 dB down: loud frames far below -60 dBFS. */
    quiet: wav(x.map((v) => v * 10 ** (-45 / 20))),
    /** White noise about 3 dB under the voice. */
    noise: wav(withNoise(x, 0.05)),
    /** The first half of the text. */
    short: wav(x.slice(0, x.length >> 1)),
    /** The take played backwards: no text matches. */
    text: wav(Float32Array.from([...x].reverse())),
    /** The same, then 40 s of digital silence: the unmatched audio falls under 25% of the take, the words are still scattered over
     * the script (another text, not a reading that stopped early). */
    textQuiet: wav(
      Float32Array.from([...[...x].reverse(), ...new Float32Array(RATE * 40)]),
    ),
    /** The first 32 s (about two thirds of the words), then 12 s of the fixture's own room tone (its last 2 s, noise only, six
     * times): the reader stopped early. */
    stopped: wav(
      Float32Array.from([
        ...x.subarray(0, RATE * 32),
        ...Array.from({ length: 6 }, () => [
          ...x.subarray(x.length - RATE * 2),
        ]).flat(),
      ]),
    ),
    /** A steady 200 Hz tone: no speech. */
    speech: wav(
      new Float32Array(RATE * 30).map(
        (_, i) => 0.2 * Math.sin((2 * Math.PI * 200 * i) / RATE),
      ),
    ),
    /** White noise about 17 dB under the voice: saved, breathiness and resonance not compared. */
    noisy17: wav(withNoise(x, 0.0105)),
    /** White noise about 13 dB under the voice (measured 13.0 dB): saved since the limit moved to 11 dB, breathiness and resonance not compared. */
    noisy13: wav(withNoise(x, 0.0166)),
    /** A 3 kHz low-pass: saved, resonance and weight not compared. */
    lowband: wav(lowpass(x, 3000)),
  };
}

/// A synthetic reading (espeak-ng) of `text`, padded with digital silence. Its pauses are short and not silent between phrases, so the
/// aligner's silence holds low-level speech tails and the voice-over-noise figure is only about 12 dB: breathiness and resonance would be
/// left out (under 20 dB), close to the 11 dB "Too noisy" limit. Silence at both ends adds silent aligner time and lifts the figure to what
/// a quiet room gives. Written to a temp file.
export function speakPadded(text: string, padS = 10): string {
  const dir = mkdtempSync(join(tmpdir(), 'vocalotl-speak-'));
  const raw = join(dir, 'raw.wav');
  execFileSync('espeak-ng', ['-v', 'en-us', '-s', '160', '-w', raw, text]);
  const b = readFileSync(raw);
  const rate = b.readUInt32LE(24);
  let at = 12;
  while (b.toString('latin1', at, at + 4) !== 'data')
    at += 8 + b.readUInt32LE(at + 4);
  const n = b.readUInt32LE(at + 4) >> 1;
  const x = new Float32Array(n + 2 * padS * rate);
  for (let i = 0; i < n; i++)
    x[padS * rate + i] = b.readInt16LE(at + 8 + 2 * i) / 32768;
  const out = join(dir, 'reading.wav');
  const w = wav(x);
  w.writeUInt32LE(rate, 24);
  w.writeUInt32LE(rate * 2, 28);
  writeFileSync(out, w);
  return out;
}
