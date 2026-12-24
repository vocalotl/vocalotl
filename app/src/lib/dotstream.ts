// The dots of the live vowel worker for one session, on the session's timeline (s since its first block, as the pitch
// frames count). Like breathiness it is optional: a worker that fails or stops answering gives no more dots.
import type { Dot } from './livedots';
import { LiveStream, type StreamWorker } from './livestream';

type Vowels = { type: 'vowels'; dots: Dot[]; session: number; upto: number };

export class DotStream {
  dots: Dot[] = [];
  /** How far (s of the session) the labeller has listened; null while it is not there. */
  heardS: number | null = null;
  readonly #stream: LiveStream<Vowels>;

  constructor(
    worker: StreamWorker,
    rate: number,
    onChange: () => void,
    keepS: number,
  ) {
    this.#stream = new LiveStream<Vowels>(worker, rate, {
      reply: (m) => {
        if (m.type !== 'vowels') return;
        const offset = this.#stream.baseS;
        this.heardS = offset + m.upto / rate;
        this.dots.push(...m.dots.map((d) => ({ t: offset + d.t, v: d.v })));
        const from = this.heardS - keepS;
        while (this.dots.length && this.dots[0].t < from) this.dots.shift();
        onChange();
      },
      restart: () => (this.heardS = null),
      fail: () => {
        this.heardS = null;
        onChange();
      },
    });
  }

  /** Call with every microphone block of the session, before its buffer is given away. */
  block(audio: Float32Array) {
    this.#stream.block(audio);
  }

  stop() {
    this.#stream.stop();
  }
}
