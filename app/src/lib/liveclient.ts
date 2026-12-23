// Main-thread side of live pitch: sends microphone blocks to the pitch worker (and a copy to the breathiness worker), keeps the frames of the last seconds and the
// readings the screen shows. Nothing is stored; the worker holds about two seconds of audio and drops it as it goes.
// Breathiness is optional: only the pitch worker is needed to start, and a breathiness worker that fails gives no reading and is
// made anew at the next Start.
import type { Mic, Recorder } from './capture';
import { DotStream } from './dotstream';
import type { BreathReading } from './dsp';
import { Classifier, HOP_S, type Frame } from './livepitch';
import { MEASURES } from './livemeasures';

/** A worker that has not loaded, or answered a session, within this is given up (ms). */
export const READY_MS = 20_000;
/** A breathiness reading of audio this much older than the newest sent is not shown (s). */
export const STALE_S = 1;
/** With this much audio sent and not yet taken in, the breathiness stream is dropped and started again (s): the queue stays bounded. */
export const BACKLOG_S = 3;

interface Live {
  w: Worker;
  /** The bytes it fetched, once its WASM is in. */
  loaded: Promise<number>;
  /** Rejects if it fails: it cannot load, it throws, or it does not load in time. It is then ended and the next use makes a new one. */
  failed: Promise<never>;
}

/** One cached worker of a kind: made on first use, kept while it works, never cached once it has failed. */
function keeper(make: () => Worker) {
  let live: Live | null = null;
  return (): Live => {
    if (live) return live;
    const w = make();
    let loaded!: (bytes: number) => void;
    let fail!: (e: Error) => void;
    const failed = new Promise<never>((_, no) => (fail = no));
    const entry: Live = {
      w,
      loaded: Promise.race([
        new Promise<number>((ok) => (loaded = ok)),
        failed,
      ]),
      failed,
    };
    failed.catch(() => {});
    entry.loaded.catch(() => {});
    const drop = () => {
      clearTimeout(timer);
      if (live === entry) live = null;
      w.terminate();
      fail(new Error('worker-failed'));
    };
    const timer = setTimeout(drop, READY_MS);
    w.addEventListener('error', drop);
    w.addEventListener('messageerror', drop);
    w.addEventListener('message', (e: MessageEvent) => {
      const m = e.data as { type?: string; bytes?: number };
      if (m.type === 'error') drop();
      if (m.type === 'loaded') {
        clearTimeout(timer);
        loaded(m.bytes ?? 0);
      }
    });
    return (live = entry);
  };
}

const pitchWorker = keeper(
  () =>
    new Worker(new URL('./livepitch.worker.ts', import.meta.url), {
      type: 'module',
    }),
);
const breathKept = keeper(
  () =>
    new Worker(new URL('./livebreath.worker.ts', import.meta.url), {
      type: 'module',
    }),
);
/** The live breathiness worker (its own, so that a reading never delays the pitch display), when breathiness is available. */
const breathWorker = (): Live | null =>
  MEASURES.breathiness.available ? breathKept() : null;
const vowelKept = keeper(
  () =>
    new Worker(new URL('./livevowel.worker.ts', import.meta.url), {
      type: 'module',
    }),
);
/** The worker of the resonance dots, when resonance is available: nothing of it is fetched otherwise. */
const vowelWorker = (): Live | null =>
  MEASURES.resonance.available ? vowelKept() : null;

/** Create the live workers, which starts loading the dsp WASM at once. They stay (each holds only the dsp, about 0.4 MB) so the next visit needs no network offline. */
export function warmUp() {
  breathWorker();
  vowelWorker();
  pitchWorker();
}
/** Start the workers and resolve with the bytes they fetched; rejects if either fails. */
export async function warmLive(): Promise<number> {
  const bytes = await Promise.all([
    pitchWorker().loaded,
    breathWorker()?.loaded ?? 0,
    vowelWorker()?.loaded ?? 0,
  ]);
  return bytes[0] + bytes[1] + bytes[2];
}

let sessions = 0;

export class LiveSession {
  /** All frames of this session, the newest last (trimmed to `keepS`). */
  frames: Frame[] = [];
  /** Frame number of frames[0]. */
  first = 0;
  /** The latest live breathiness reading (null before the first, when it lags and when its worker failed). */
  breath: BreathReading | null = null;
  /** Latency samples (ms) of the session, for the e2e measurement. */
  latencies: number[] = [];
  readonly #id = ++sessions;
  readonly #pitch: Live;
  readonly #breathW: Live | null;
  /** The resonance dots of this session; null while resonance is not available. */
  readonly vowels: DotStream | null;
  /** The id of the breathiness stream: a new one after a backlog, so that nothing of the dropped one is taken. */
  #breathId = this.#id;
  /** Whether the breathiness worker has answered `init`: until then no audio is sent to it. */
  #breathOn = false;
  /** Samples sent in the breathiness stream, and those its worker has said it took in. */
  #sent = 0;
  #taken = 0;
  #rec: Recorder | null = null;
  #stopped = false;
  /** Ends the wait for the pitch worker: nothing will answer a stopped session. */
  #abort: () => void = () => {};
  #listener: (e: MessageEvent) => void = () => {};
  #breathListener: (e: MessageEvent) => void = () => {};
  #ready: Promise<void>;
  constructor(
    private readonly mic: Mic,
    private readonly onChange: () => void,
    private readonly keepS = 40,
    private readonly onBlock?: (block: Float32Array) => void,
  ) {
    this.#pitch = pitchWorker();
    this.#breathW = breathWorker();
    const vowels = vowelWorker();
    this.vowels = vowels && new DotStream(vowels, mic.rate, onChange, keepS);
    if (this.#breathW) {
      this.#breathListener = (e: MessageEvent) => this.#breathMessage(e);
      this.#breathW.w.addEventListener('message', this.#breathListener);
      this.#breathW.w.postMessage({
        type: 'init',
        rate: mic.rate,
        session: this.#breathId,
      });
      this.#breathW.failed.catch(() => {
        this.#breathOn = false;
        this.#show(null);
      });
    }
    let timer: ReturnType<typeof setTimeout>;
    const ready = new Promise<void>((ok, no) => {
      timer = setTimeout(() => no(new Error('worker-failed')), READY_MS);
      this.#abort = ok;
      this.#listener = (e: MessageEvent) => {
        const m = e.data as
          | { type: 'ready'; session: number }
          | { type: 'loaded' | 'error'; session?: undefined }
          | {
              type: 'frames';
              frames: Frame[];
              revised: Frame[];
              sent: number;
              session: number;
            };
        // replies to an earlier session may still be on their way
        if (m.session !== this.#id) return;
        if (m.type === 'ready') return ok();
        if (m.type !== 'frames') return;
        this.#apply(m.frames, m.revised);
        const end = performance.now();
        const ms = end - m.sent;
        this.latencies.push(ms);
        if (this.latencies.length > 400) this.latencies.shift();
        // readable from tests and devtools: performance.getEntriesByName('vl-live-latency')
        performance.measure('vl-live-latency', { start: m.sent, end });
        this.onChange();
      };
      this.#pitch.w.addEventListener('message', this.#listener);
    });
    this.#ready = Promise.race([ready, this.#pitch.failed]).finally(() =>
      clearTimeout(timer),
    );
    this.#ready.catch(() => {});
    this.#pitch.w.postMessage({
      type: 'init',
      rate: mic.rate,
      session: this.#id,
    });
  }

  #show(reading: BreathReading | null) {
    if (this.#stopped || (reading === null && this.breath === null)) return;
    this.breath = reading;
    this.onChange();
  }

  #breathMessage(e: MessageEvent) {
    const m = e.data as
      | { type: 'ready'; session: number }
      | { type: 'loaded' | 'error'; session?: undefined }
      | {
          type: 'breath';
          reading: BreathReading | null;
          session: number;
          upto: number;
        };
    if (m.session !== this.#breathId) return;
    if (m.type === 'ready') {
      this.#breathOn = true;
      this.#sent = 0;
      this.#taken = 0;
    } else if (m.type === 'breath') {
      this.#taken = m.upto;
      this.#show(
        this.#sent - m.upto > STALE_S * this.mic.rate ? null : m.reading,
      );
    }
  }

  /** A copy of the block for the breathiness worker, unless it is not there. A worker too far behind gets a new stream: audio left
   *  out of a stream would join what is on both sides of the gap. */
  #breathBlock(block: Float32Array) {
    if (!this.#breathW || !this.#breathOn) return;
    if (this.#sent - this.#taken > BACKLOG_S * this.mic.rate) {
      this.#breathW.w.postMessage({ type: 'reset', session: this.#breathId });
      this.#breathId = ++sessions;
      this.#breathOn = false;
      this.#breathW.w.postMessage({
        type: 'init',
        rate: this.mic.rate,
        session: this.#breathId,
      });
      this.#show(null);
      return;
    }
    this.#sent += block.length;
    const copy = block.slice();
    this.#breathW.w.postMessage(
      { type: 'block', audio: copy, sent: 0, session: this.#breathId },
      [copy.buffer],
    );
    if (this.#sent - this.#taken > STALE_S * this.mic.rate) this.#show(null);
  }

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

  /** Calls `then` if the pitch worker fails while this session is in use. */
  onFail(then: () => void) {
    this.#pitch.failed.catch(() => {
      if (!this.#stopped) then();
    });
  }

  /** Start listening, once the pitch worker is ready (breathiness joins when its own worker is). Rejects if the pitch worker
   *  fails; does nothing if the session was stopped meanwhile. */
  async start(onLevel?: (rms: number, clipped: number, n: number) => void) {
    await this.#ready;
    if (this.#stopped) return;
    performance.clearMeasures('vl-live-latency');
    this.#rec = this.mic.start(
      onLevel,
      (audio) => {
        this.onBlock?.(audio);
        // before the pitch post, which takes the block's buffer away
        this.#breathBlock(audio);
        this.vowels?.block(audio);
        this.#pitch.w.postMessage(
          { type: 'block', audio, sent: performance.now(), session: this.#id },
          [audio.buffer],
        );
      },
      false,
    );
  }

  /** Stop listening and end the session in the workers. */
  stop() {
    if (this.#stopped) return;
    this.#stopped = true;
    this.#abort();
    this.#rec?.stop();
    this.#rec = null;
    this.#pitch.w.removeEventListener('message', this.#listener);
    this.#pitch.w.postMessage({ type: 'reset', session: this.#id });
    this.#breathW?.w.removeEventListener('message', this.#breathListener);
    this.#breathW?.w.postMessage({ type: 'reset', session: this.#breathId });
    this.vowels?.stop();
  }
}

/** The classifier is exported so a screen can classify frames of a replay the same way. */
export { Classifier };
