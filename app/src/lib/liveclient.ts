// Main-thread side of live pitch: sends microphone blocks to the pitch worker (and a copy to the breathiness worker), keeps the frames of the last seconds and the
// readings the screen shows. Nothing is stored; the worker holds about two seconds of audio and drops it as it goes.
import type { Mic, Recorder } from './capture';
import type { BreathReading } from './dsp';
import { Classifier, HOP_S, type Frame } from './livepitch';
import { MEASURES } from './livemeasures';

let shared: Worker | null = null;
let breathShared: Worker | null = null;
/** The live breathiness worker (its own, so that a reading never delays the pitch display), created with the pitch worker when breathiness is available; it stays, as that one. */
function breathWorker(): Worker | null {
  if (!MEASURES.breathiness.available) return null;
  breathShared ??= new Worker(new URL('./livebreath.worker.ts', import.meta.url), { type: 'module' });
  return breathShared;
}
let loaded: Promise<number> | null = null;
/** The one live-pitch worker. Opening the Live screen creates it, which starts loading the dsp WASM at once. The worker stays (it holds only the dsp, about 0.4 MB) so the next visit needs no network offline. */
export function warmUp(): Worker {
  breathWorker();
  if (!shared) {
    const w = new Worker(new URL('./livepitch.worker.ts', import.meta.url), { type: 'module' });
    shared = w;
    loaded = new Promise((ok) => {
      const on = (e: MessageEvent) => {
        if ((e.data as { type?: string }).type !== 'loaded') return;
        w.removeEventListener('message', on);
        ok((e.data as { bytes?: number }).bytes ?? 0);
      };
      w.addEventListener('message', on);
    });
  }
  return shared;
}
/** Start the worker and resolve with the bytes it fetched. */
export function warmLive(): Promise<number> {
  warmUp();
  return loaded!;
}

export class LiveSession {
  /** All frames of this session, the newest last (trimmed to `keepS`). */
  frames: Frame[] = [];
  /** Frame number of frames[0]. */
  first = 0;
  /** The latest live breathiness reading (null before the first). */
  breath: BreathReading | null = null;
  /** Latency samples (ms) of the session, for the e2e measurement. */
  latencies: number[] = [];
  #worker: Worker;
  #breathW: Worker | null;
  #rec: Recorder | null = null;
  #listener: (e: MessageEvent) => void = () => {};
  #breathListener: (e: MessageEvent) => void = () => {};
  #ready: Promise<void>;
  constructor(
    private readonly mic: Mic,
    private readonly onChange: () => void,
    private readonly keepS = 40,
    onBlock?: (block: Float32Array) => void,
  ) {
    this.#worker = warmUp();
    this.#breathW = breathWorker();
    const breathReady = new Promise<void>((ok) => {
      this.#breathListener = (e: MessageEvent) => {
        const m = e.data as { type: 'ready' } | { type: 'breath'; reading: BreathReading | null };
        if (m.type === 'ready') return ok();
        this.breath = m.reading;
        this.onChange();
      };
      if (!this.#breathW) return ok();
      this.#breathW.addEventListener('message', this.#breathListener);
      this.#breathW.postMessage({ type: 'init', rate: mic.rate });
    });
    const pitchReady = new Promise<void>((ok) => {
      this.#listener = (e: MessageEvent) => {
        const m = e.data as
          | { type: 'ready' }
          | { type: 'loaded' }
          | {
              type: 'frames';
              frames: Frame[];
              revised: Frame[];
              sent: number;
            };
        if (m.type === 'ready') return ok();
        if (m.type === 'loaded') return;
        this.#apply(m.frames, m.revised);
        const end = performance.now();
        const ms = end - m.sent;
        this.latencies.push(ms);
        if (this.latencies.length > 400) this.latencies.shift();
        // readable from tests and devtools: performance.getEntriesByName('vl-live-latency')
        performance.measure('vl-live-latency', { start: m.sent, end });
        this.onChange();
      };
      this.#worker.addEventListener('message', this.#listener);
    });
    this.#ready = Promise.all([pitchReady, breathReady]).then(() => {});
    this.#worker.postMessage({ type: 'init', rate: mic.rate });
    this.#onBlock = onBlock;
  }
  #onBlock: ((block: Float32Array) => void) | undefined;

  /** New frames, and earlier ones that changed (only the start of a voiced run, filled in from a gap once the run is long enough). */
  #apply(add: Frame[], revised: Frame[]) {
    for (const r of revised) {
      const k = r.i - this.first;
      if (k >= 0 && k < this.frames.length) this.frames[k] = r;
    }
    this.frames.push(...add);
    const maxN = Math.round(this.keepS / HOP_S);
    if (this.frames.length > maxN) {
      this.frames.splice(0, this.frames.length - maxN);
    }
    this.first = this.frames[0]?.i ?? 0;
  }

  /** Start listening. Resolves when the worker is ready. */
  async start(onLevel?: (rms: number, clipped: number, n: number) => void) {
    await this.#ready;
    performance.clearMeasures('vl-live-latency');
    this.#rec = this.mic.start(
      onLevel,
      (block) => {
        const audio = block;
        this.#onBlock?.(audio);
        if (this.#breathW) {
          const copy = audio.slice();
          this.#breathW.postMessage({ type: 'block', audio: copy, sent: 0 }, [copy.buffer]);
        }
        this.#worker.postMessage({ type: 'block', audio, sent: performance.now() }, [audio.buffer]);
      },
      false,
    );
  }

  /** Stop listening and end the worker. */
  stop() {
    this.#rec?.stop();
    this.#rec = null;
    this.#worker.removeEventListener('message', this.#listener);
    this.#worker.postMessage({ type: 'reset' });
    this.#breathW?.removeEventListener('message', this.#breathListener);
    this.#breathW?.postMessage({ type: 'reset' });
  }
}

/** The classifier is exported so a screen can classify frames of a replay the same way. */
export { Classifier };
