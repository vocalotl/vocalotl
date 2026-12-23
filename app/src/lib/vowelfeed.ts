// What the live vowel worker (livevowel.worker.ts) does with each message. Its own worker, as breathiness: the labeller never
// delays the pitch display. The audio goes in as the study's streams did (docs/research/prereg-live-vowels-3.md): resampled to
// 16 kHz, F0 from the app's PitchStream on 128-sample quanta, the labeller every 100 ms with the frames finished by then.
import type { Dsp } from './dsp';
import type { Dot } from './livedots';
import type { LiveIn } from './livefeed';
import { PitchStream } from './livepitch';
import { Resampler } from './livereplay';
import { isShown, LiveVowels, RATE, type VowelLabeller } from './livevowel';

const QUANTUM = 128;
const BLOCK = 1600;

/** One stream: push microphone blocks, get the dots of the vowels finished by them. */
function open(d: Dsp, labeller: VowelLabeller, rate: number) {
  const vowels = new LiveVowels(labeller, d);
  const resampler = rate === RATE ? null : new Resampler(rate, RATE);
  let fresh: number[] = [];
  let f0: number[] = [];
  const pitch = new PitchStream(
    (p, r) => d.f0TrackVp(p, r),
    RATE,
    {},
    (f) => fresh.push(f),
  );
  const quantum = new Float32Array(QUANTUM);
  let q = 0;
  const block = new Float32Array(BLOCK + QUANTUM);
  let n = 0;
  const flush = (dots: Dot[]) => {
    for (const v of vowels.push(block.slice(0, BLOCK), Float32Array.from(f0)))
      if (isShown(v)) dots.push({ t: (v.start + v.end) / 2, v: v.value });
    f0 = [];
    block.copyWithin(0, BLOCK, n);
    n -= BLOCK;
  };
  return {
    push(audio: Float32Array): Dot[] {
      const x = resampler ? resampler.push(audio) : audio;
      const dots: Dot[] = [];
      for (let i = 0; i < x.length;) {
        const take = Math.min(QUANTUM - q, x.length - i);
        quantum.set(x.subarray(i, i + take), q);
        q += take;
        i += take;
        if (q < QUANTUM) break;
        q = 0;
        block.set(quantum, n);
        n += QUANTUM;
        pitch.push(quantum);
        // a quantum that ends past the block releases its frames after it
        if (n > BLOCK) flush(dots);
        f0.push(...fresh);
        fresh = [];
        if (n === BLOCK) flush(dots);
      }
      return dots;
    },
    close: () => vowels.close(),
  };
}

export class VowelFeed {
  #stream: ReturnType<typeof open> | null = null;
  #session = 0;
  #upto = 0;

  constructor(
    private readonly d: Dsp,
    private readonly labeller: VowelLabeller,
    private readonly post: (m: object) => void,
  ) {}

  handle(m: LiveIn) {
    if (m.type === 'reset') {
      if (m.session !== this.#session) return;
      this.#stream?.close();
      this.#stream = null;
      return;
    }
    if (m.type === 'init') {
      this.#stream?.close();
      this.#stream = open(this.d, this.labeller, m.rate);
      this.#session = m.session;
      this.#upto = 0;
      this.post({ type: 'ready', session: m.session });
      return;
    }
    // blocks still on their way after a reset are dropped
    if (!this.#stream || m.session !== this.#session) return;
    this.#upto += m.audio.length;
    const dots = this.#stream.push(m.audio);
    this.post({
      type: 'vowels',
      dots,
      session: this.#session,
      upto: this.#upto,
    });
  }
}
