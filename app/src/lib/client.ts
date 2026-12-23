// Promise client of the analysis worker.
import type { Take } from './analysis';
import type { CheckReport } from './dsp';
import type { PassageId } from './passages';
import type { Request } from './worker';

/// Seconds of silence from the worker after which it is taken to be stuck. It reports the bytes of a download as they
/// arrive, and each computation as it starts.
export const LIMITS = {
  /** Before its first word: the script itself is being downloaded, which cannot be watched. */
  start: 120,
  /** A download with no new bytes, or a waiting call that is not taken up. */
  stall: 30,
  /** A computation: `perAudioSecond` for each second of audio, and never less than `compute`. */
  compute: 120,
  perAudioSecond: 4,
};

type Type = 'check' | 'analyze' | 'detect' | 'resample';
interface Call {
  ok: (v: never) => void;
  fail: (e: Error) => void;
  message: Request;
  retried: boolean;
}

let worker: Worker | null = null;
let next = 1;
const pending = new Map<number, Call>();

let warmDone: (bytes: number) => void = () => {};
/// Start the worker now and keep it: it loads the dsp, the aligner and the passage graph. Resolves with the bytes it fetched.
export function warmAnalysis(): Promise<number> {
  const done = new Promise<number>((ok) => (warmDone = ok));
  get();
  return done;
}

// Counted in ticks, not by the clock: a page the system has frozen does not count the time against its worker.
let ticker: ReturnType<typeof setInterval> | undefined;
let quiet = 0;
let allowed = LIMITS.start;

function watch() {
  if (ticker !== undefined) return;
  quiet = 0;
  ticker = setInterval(() => {
    if (++quiet >= allowed) giveUp();
  }, 1000);
}
function rest() {
  if (pending.size) return;
  clearInterval(ticker);
  ticker = undefined;
}

/// The worker died or is stuck: each waiting call is tried once more on a new one (its audio is still here), then fails.
function giveUp() {
  worker?.terminate();
  worker = null;
  clearInterval(ticker);
  ticker = undefined;
  for (const [id, call] of [...pending]) {
    if (call.retried) {
      pending.delete(id);
      call.fail(new Error('worker-failed'));
    } else {
      call.retried = true;
      send(call);
    }
  }
}

function send(call: Call) {
  get().postMessage(call.message);
  watch();
}

function heard(
  e: MessageEvent<{
    id?: number;
    ok?: boolean;
    result?: never;
    error?: string;
    warm?: boolean;
    bytes?: number;
    progress?: boolean;
    started?: boolean;
  }>,
) {
  quiet = 0;
  allowed = LIMITS.stall;
  if (e.data.progress) return;
  if (e.data.warm) return warmDone(e.data.bytes ?? 0);
  const call = pending.get(e.data.id!);
  if (!call) return;
  if (e.data.started) {
    const { audio, rate } = call.message;
    allowed = Math.max(
      LIMITS.compute,
      (LIMITS.perAudioSecond * audio.length) / rate,
    );
    return;
  }
  pending.delete(e.data.id!);
  rest();
  if (e.data.ok) call.ok(e.data.result as never);
  else call.fail(new Error(e.data.error));
}

function get(): Worker {
  if (!worker) {
    const w = new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
    });
    worker = w;
    allowed = LIMITS.start;
    w.onmessage = (e) => {
      if (w === worker) heard(e);
    };
    // The worker script is fetched on first use: offline (or after a failed load) it never starts, and every waiting
    // call would hang.
    w.onerror = () => {
      if (w === worker) giveUp();
    };
  }
  return worker;
}

function call<T>(
  type: Type,
  audio: Float32Array,
  rate: number,
  passage?: PassageId,
  processing?: boolean,
): Promise<T> {
  return new Promise<T>((ok, fail) => {
    const id = next++;
    const message = { id, type, audio, rate, passage, processing } as Request;
    const c = {
      ok: ok as (v: never) => void,
      fail,
      message,
      retried: false,
    };
    pending.set(id, c);
    send(c);
  });
}

export const checkAudio = (audio: Float32Array, rate: number) =>
  call<CheckReport>('check', audio, rate);
/// `processing`: the browser kept its sound processing on (the take's weight is then not compared).
export const analyze = (
  audio: Float32Array,
  rate: number,
  passage: PassageId,
  processing = false,
) => call<Take>('analyze', audio, rate, passage, processing);
/// A file: its text is detected (`last` is tried first) and the result is of that text.
export const analyzeFile = (
  audio: Float32Array,
  rate: number,
  last: PassageId,
) => call<{ passage: PassageId; take: Take }>('detect', audio, rate, last);
/// The recording at 16 kHz, the rate it is stored and analysed at.
export const resample16k = (audio: Float32Array, rate: number) =>
  call<Float32Array>('resample', audio, rate);
