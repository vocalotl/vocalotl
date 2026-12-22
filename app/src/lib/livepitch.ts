// Live pitch (M4c). Two parts, both pure and testable without a browser:
//  - `PitchStream` turns microphone blocks into 10 ms frames with the dsp's F0 tracker (`vl_f0_track_vp`, the same pYIN tracker the
//    saved takes use, plus its voicing probability) on a short sliding window, so a reading is ready about 45 ms (the tracker's
//    look-ahead) plus one update step after the sound.
//  - `Classifier` decides, frame by frame, what is shown. A frame is final once sent: nothing is held back and redrawn later (the
//    earlier classifier flagged every jump over 4 semitones and redrew it 50 ms later, which is how speech "glitched and realigned").
//    Octave-like frames (12 or 24 semitones off the last shown pitch, kept across pauses up to 400 ms) are flagged; 8 in a row are
//    a real leap (round 2, docs/research/live-pitch-smoothing-results-2.md). Creak is flagged. Shipped since round 4
//    (docs/research/live-pitch-round4-results.md; the owner accepted more missed voice for a calmer line): a voicing gate (the level
//    above an adaptive noise floor, a shortest voiced run whose start is filled in once it is long enough) and a causal smoother in
//    semitones, so a room's noise draws little and the line is calm while staying close to the offline track.
export const HOP_S = 0.01;
/** Look-ahead of the tracker (s): 25 ms of window half-width plus the longest lag (tau_max, 17 ms), rounded up. */
export const LOOKAHEAD_S = 0.045;
/** Frames of earlier audio re-tracked in each window, so the Viterbi path starts on settled ground. */
const OVERLAP = 25;
/** New frames to wait for before tracking again (40 ms). */
const MIN_NEW = 4;
/** Frames at or below this are creak or the tracker's floor (crates/dsp/src/f0.rs F0_CENSOR_HZ). */
export const FLOOR_HZ = 63.57;
/** An octave error: the reading is within this many semitones of 1 or 2 octaves from the shown pitch. */
export const OCT_TOL_ST = 1.5;
/** Octave-like frames in a row (within OCT_TOL_ST of each other) that make an octave leap real: the smoother restarts there. */
export const HOLD_OCT = 8;
/** The last shown pitch stays the octave reference across a pause up to this long (s), so an octave error that starts a phrase is
 *  flagged (round 2; before, the reference went after 50 ms, the error was drawn and the true voice after it flagged). */
export const OCT_REF_S = 0.4;
/** With `Settings.seedCheck`: this many readings in a row at one octave (within OCT_TOL_ST) are settled, */
export const SETTLE_N = 5;
/** and no run is held back longer than this (frames). */
export const SETTLE_MAX = 20;
/** With `Settings.seed`: held readings further than this (semitones) from the median of their run are shown at the median. */
export const SEED_ST = 2;
/** A gap longer than this (frames) restarts the smoother. */
export const RESET_GAP = 5;
/** A gap of at most this many frames inside a shown run does not restart the shortest-run count. */
export const HANGOVER = 3;
/** The noise floor is the lowest level of the unvoiced frames among the last this many frames (3 s; see `Settings.floorS`). */
export const FLOOR_N = 300;

export type FrameState = 'ok' | 'unsure' | 'oct' | 'gap';
export interface Frame {
  /** Absolute frame number; its time is i * HOP_S. */
  i: number;
  /** Shown pitch (Hz) of a counted frame (smoothed); the raw reading of a flagged one; 0 for a gap. */
  f: number;
  st: FrameState;
}

export const st = (a: number, b: number) => 12 * Math.log2(a / b);
const toSt = (hz: number) => 12 * Math.log2(hz / 100);
const toHz = (s: number) => 100 * 2 ** (s / 12);
/** One or two octaves apart (semitones). */
const octaveApart = (a: number, b: number) => {
  const d = Math.abs(a - b);
  return Math.abs(d - 12) <= OCT_TOL_ST || Math.abs(d - 24) <= OCT_TOL_ST;
};
export const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Second smoothing stage, in semitones, one call per 10 ms frame. */
export interface Smoother {
  step(x: number): number;
}
/** No second stage. */
export class Pass implements Smoother {
  step(x: number) {
    return x;
  }
}
/** One Euro filter (Casiez, Roussel and Vogel 2012): a low-pass whose cutoff rises with the speed of the pitch. */
export class OneEuro implements Smoother {
  #x: number | null = null;
  #dx = 0;
  constructor(
    readonly minCutoff: number,
    readonly beta: number,
    readonly dCutoff = 1,
  ) {}
  static a(fc: number) {
    const tau = 1 / (2 * Math.PI * fc);
    return 1 / (1 + tau / HOP_S);
  }
  step(x: number): number {
    if (this.#x === null) return (this.#x = x);
    const dx = (x - this.#x) / HOP_S;
    this.#dx += OneEuro.a(this.dCutoff) * (dx - this.#dx);
    const fc = this.minCutoff + this.beta * Math.abs(this.#dx);
    this.#x += OneEuro.a(fc) * (x - this.#x);
    return this.#x;
  }
}

export interface Settings {
  /** Least pYIN voicing probability. */
  theta: number;
  /** Least level above the noise floor (dB), or null for no level test. */
  marginDb: number | null;
  /** Shortest voiced run shown (frames). */
  minRun: number;
  /** Running median length (frames; 1 = none). */
  medianN: number;
  /** The second stage, made new at each restart. */
  smoother: () => Smoother;
  /** Window of the noise floor (s): the quietest unvoiced frame of this long ago counts (default 3 s, FLOOR_N frames). */
  floorS?: number;
  /**
   * Start each voiced run from a short median: when a run held back by `minRun` is shown and the smoother has restarted, the smoother,
   * the running median and the octave check start at the median of the run's held readings, and held readings more than SEED_ST
   * from that median are shown at it, so stray first readings do not drag the start of a syllable.
   */
  seed?: boolean;
  /**
   * With `seed`: check the octave of a run before it starts (docs/research/prereg-live-pitch-round5.md). The tracker sometimes reads
   * the first 50-100 ms of a phrase an octave off. Undefined: a run starts from the median of its held readings, so such an error is
   * drawn as a reading and the true voice after it flagged. With it, the pitch last shown up to `refS` seconds ago is the reference and:
   *  - a run whose newest reading is an octave or two from the reference is held back until `leapRun` readings in a row agree (a real
   *    leap; it is then drawn from there), so an error that ends earlier is not drawn;
   *  - a run split between octaves whose newest reading is not an octave from the reference starts from its newest readings of that
   *    octave; without a reference, once its newest SETTLE_N agree.
   * No run is held longer than SETTLE_MAX frames. Runs that are neither start as before.
   * Not shipped (docs/research/live-pitch-round5-results.md): it mends synthetic onset errors, but wrong starts on real voices, which are
   * rare (0.6 % of start frames), stayed as they were. Kept for the research harness.
   */
  seedCheck?: { refS: number; leapRun: number };
  /** Only unvoiced runs of at least this many frames move the noise floor (default 1: every unvoiced frame). */
  floorRun?: number;
  /**
   * With a level test (`marginDb`): show nothing until the noise floor exists (the first unvoiced run of `floorRun` frames). Without
   * it, every frame the tracker calls voiced before that passes the level test, which draws a burst of a room's noise at the start
   * (round 3 addendum, docs/research/live-octave-ref-breath-floor-results.md: 12-14 frames in 3 of 120 e2e runs). Ends after
   * `floorWaitS`.
   */
  floorFirst?: boolean;
  /**
   * With `floorFirst`: wait for the noise floor at most this long (s) from the first frame, then let voiced frames pass until a floor
   * forms, so a held or sung note already sounding when the microphone opens, or speech over a steady hum, is drawn. Undefined: no
   * limit, as scored in round 4 (docs/research/prereg-live-pitch-round4.md, amendment of 2026-12-22).
   */
  floorWaitS?: number;
  /** Octave-like frames in a row that make an octave leap real (default HOLD_OCT). */
  holdOct?: number;
  /**
   * Keep the octave reference (the last shown pitch) across a gap of up to this long (s), for the octave check only, so an octave
   * error at the start of a phrase is flagged instead of drawn (and the true voice after it flagged). Shipped: OCT_REF_S; undefined:
   * the reference goes with the smoother after RESET_GAP frames.
   */
  octRefS?: number;
  /**
   * The octave reference is the median of the shown pitch of the last this many counted frames (default 1: the last frame), so a
   * transient last reading before a pause (the tracker often reports a voice that stops 1-2 st off for one or two frames) does not
   * become the reference that flags the next syllable (docs/research/prereg-live-octave-ref-breath-floor.md, part A: N 5 cut those
   * flags from 8.3 % to 0.4 % of onsets on confirm but failed one check, on-screen jumps at 20 dB SNR 19.0 against 18.4 a minute, so
   * it is not shipped).
   */
  octRefN?: number;
}
/**
 * The registered candidate (bench/livepitch/frozen.json, chosen on explore data): 10 dB above the noise floor, runs of 80 ms, a median
 * of 3, then One Euro (0.5 Hz, beta 0.5). It failed two of its registered ship checks on the confirm data (missed voice at 20 dB SNR
 * 6.6 points over no gate, limit 5; read-speech jump rate 2.7 a minute against 1.4 for the earlier classifier), so it is not shipped
 * (docs/research/live-pitch-smoothing-results.md). Round 2 (live-pitch-smoothing-results-2.md): no gate and smoother variant kept
 * missed voice within the limit either. Kept for the research harness.
 */
export const CANDIDATE: Settings = {
  theta: 0,
  marginDb: 10,
  minRun: 8,
  medianN: 3,
  smoother: () => new OneEuro(0.5, 0.5),
  // pinned to round 1 (octave handling as it was: 3 frames make a leap, the reference goes with the smoother; a 3 s floor moved by
  // every unvoiced frame; no seeding; a missing floor passes); without these it would inherit the shipped values through
  // {...SETTINGS, ...s}
  holdOct: 3,
  octRefS: undefined,
  octRefN: 1,
  floorS: undefined,
  floorRun: undefined,
  seed: false,
  floorFirst: false,
  floorWaitS: undefined,
  seedCheck: undefined,
};
/** Round 2's shipped settings (until round 4): no gate beyond the tracker's own voicing, no smoothing; the octave reference is kept
 *  across pauses up to OCT_REF_S and HOLD_OCT (8) octave-like frames make a leap (round 2 confirm: on-screen jumps on read speech
 *  11.2 a minute against 13.7, octave leaps followed in 110 ms). Kept for the research harness and tests. */
export const ROUND2: Settings = {
  theta: 0,
  marginDb: null,
  minRun: 1,
  medianN: 1,
  smoother: () => new Pass(),
  holdOct: HOLD_OCT,
  octRefS: OCT_REF_S,
};
/** Shipped gate (round 3's part C): a voiced frame is shown when it is at least this many dB above the noise floor, */
export const GATE_DB = 10;
/** in a run of at least this many such frames (80 ms; the run's start is filled in when it is shown), */
export const GATE_RUN = 8;
/** with the floor over this long (s), */
export const GATE_FLOOR_S = 1;
/** moved only by unvoiced runs of at least this many frames (50 ms: a pause or a noise, not a dropout inside the voice). */
export const GATE_FLOOR_RUN = 5;
/** The gate waits for its first floor at most this long (s), then voiced frames pass until a floor forms (a steady hum is drawn too). */
export const GATE_FLOOR_WAIT_S = 1;
/** One Euro filter of the shipped line: minimum cutoff (Hz) and beta (round 4: no running median). */
export const ONE_EURO = { minCutoff: 0.5, beta: 10 } as const;
/**
 * Shipped (round 4, docs/research/live-pitch-round4-results.md, P10; confirm run 50974140710 on fresh speakers): the gate (GATE_DB
 * over a GATE_FLOOR_S floor moved by unvoiced runs of GATE_FLOOR_RUN frames, runs of GATE_RUN frames, each run started from the
 * median of its held readings; nothing shown before the floor exists), no running median, One Euro (ONE_EURO), round 2's octave
 * handling. The cost, accepted by the owner: more voice not drawn (a short run, a quiet syllable). Added after the confirm run:
 * the wait for the floor ends after GATE_FLOOR_WAIT_S (the pre-registration's amendment; no harm on real voices, round 5), so of a voice
 * already sounding when the microphone opens only the first second is not drawn.
 */
export const SETTINGS: Settings = {
  theta: 0,
  marginDb: GATE_DB,
  minRun: GATE_RUN,
  medianN: 1,
  smoother: () => new OneEuro(ONE_EURO.minCutoff, ONE_EURO.beta),
  floorS: GATE_FLOOR_S,
  floorRun: GATE_FLOOR_RUN,
  seed: true,
  floorFirst: true,
  floorWaitS: GATE_FLOOR_WAIT_S,
  holdOct: HOLD_OCT,
  octRefS: OCT_REF_S,
};

export class Classifier {
  frames: Frame[] = [];
  #s: Settings;
  // gate
  #lv: { i: number; db: number }[] = []; // monotone deque of unvoiced frame levels: its head is the noise floor
  #uv: { i: number; db: number }[] = []; // unvoiced frames of the current run not yet counted (shorter than floorRun)
  #uvRun = 0;
  #pending: { fr: Frame; f: number }[] = [];
  #lastShown = -1e9;
  // smoother
  #gapRun = 1e9;
  #med: number[] = [];
  #sm: Smoother | null = null;
  #y: number | null = null; // last shown value (st)
  #oct: number[] = [];
  #ref: { i: number; y: number }[] = []; // the last octRefN shown pitches (st), oldest first: the octave reference (octRefS, octRefN)

  constructor(s: Partial<Settings> = {}) {
    this.#s = { ...SETTINGS, ...s };
  }

  /** The noise floor (dBFS), or null before any level. */
  get floorDb(): number | null {
    return this.#lv.length ? this.#lv[0].db : null;
  }

  /**
   * Classify the next frame: F0 (Hz, 0 = not voiced), pYIN's voicing probability and the frame level (dBFS); without the last two
   * those tests are skipped. Returns the frame number of the first earlier frame that changed (a voiced run filled in once it is
   * long enough to show), or null.
   */
  push(f: number, vp?: number, db?: number): number | null {
    const i = this.frames.length;
    const s = this.#s;
    // the noise floor: the quietest frame the tracker calls unvoiced in the last 3 s (`floorS`). It moves only on unvoiced frames, so
    // in a long held note it stays where it was (it does not rise to the last, loudest unvoiced frame before the note).
    // With `floorRun`, only unvoiced runs of at least that many frames count (a pause or a noise, not a dropout inside the voice).
    if (db !== undefined && !(f > 0)) {
      this.#uv.push({ i, db });
      if (++this.#uvRun >= (s.floorRun ?? 1)) {
        for (const u of this.#uv) {
          while (this.#lv.length && this.#lv[this.#lv.length - 1].db >= u.db) this.#lv.pop();
          this.#lv.push(u);
        }
        this.#uv = [];
        const floorN = s.floorS === undefined ? FLOOR_N : Math.round(s.floorS / HOP_S);
        while (this.#lv.length > 1 && this.#lv[0].i <= i - floorN) this.#lv.shift();
      }
    } else if (f > 0) {
      this.#uv = [];
      this.#uvRun = 0;
    }
    const floor = this.floorDb;
    const waiting = !!s.floorFirst && (s.floorWaitS === undefined || i < Math.round(s.floorWaitS / HOP_S));
    const pass =
      f > 0 &&
      (vp === undefined || vp >= s.theta) &&
      (s.marginDb === null || db === undefined || (floor === null ? !waiting : db - floor >= s.marginDb));
    const fr: Frame = { i, f: 0, st: 'gap' };
    this.frames.push(fr);
    if (!pass) {
      this.#pending = [];
      this.#gapRun++;
      if (this.#gapRun > RESET_GAP) this.#restart();
      return null;
    }
    if (s.minRun <= 1 || i - this.#lastShown <= HANGOVER + 1) {
      this.#show(fr, f);
      return null;
    }
    this.#pending.push({ fr, f });
    if (this.#pending.length < s.minRun) return null;
    const first = this.#pending[0].fr.i;
    let m: number | null = null;
    if (s.seed && this.#sm === null) {
      const from = this.#seedFrom(first);
      if (from === null) return null; // not settled yet: hold the run back
      m = this.#seed(from);
    }
    for (const p of this.#pending) this.#show(p.fr, m !== null && p.f > FLOOR_HZ && Math.abs(toSt(p.f) - m) > SEED_ST ? toHz(m) : p.f);
    this.#pending = [];
    return first < i ? first : null;
  }

  #restart() {
    this.#med = [];
    this.#sm = null;
    this.#y = null;
    this.#oct = [];
    if (this.#s.octRefS === undefined) this.#ref = [];
  }

  /** The held readings (Hz) whose median starts the run that began at frame `first`, or null to hold it back (`Settings.seedCheck`). */
  #seedFrom(first: number): number[] | null {
    const all = this.#pending.map((p) => p.f);
    const c = this.#s.seedCheck;
    const v = all.filter((f) => f > FLOOR_HZ);
    if (!c || !v.length) return all;
    const x = v.map(toSt);
    const newest = x[x.length - 1];
    let n = 1; // the newest readings that agree
    while (n < x.length && Math.abs(x[x.length - 1 - n] - newest) <= OCT_TOL_ST) n++;
    const last = this.#ref[this.#ref.length - 1];
    const ref = last && first - last.i <= Math.round(c.refS / HOP_S) ? last.y : null;
    const leap = ref !== null && octaveApart(newest, ref);
    const split = x.some((y) => octaveApart(y, newest));
    if (!leap && !split) return all;
    const enough = leap ? c.leapRun : ref !== null ? 1 : SETTLE_N;
    return n >= enough || this.#pending.length >= SETTLE_MAX ? v.slice(-n) : null;
  }

  /** Start the smoother, the running median and the octave check at the median of these readings (Hz; creak left out). */
  #seed(hz: number[]): number | null {
    const v = hz.filter((f) => f > FLOOR_HZ).map(toSt);
    if (!v.length) return null;
    const m = median(v);
    this.#sm = this.#s.smoother();
    this.#sm.step(m);
    this.#med = Array<number>(this.#s.medianN - 1).fill(m);
    this.#y = m;
    return m;
  }

  #show(fr: Frame, f: number) {
    this.#lastShown = fr.i;
    this.#gapRun = 0;
    if (f <= FLOOR_HZ) {
      fr.st = 'unsure';
      fr.f = f;
      return;
    }
    const x = toSt(f);
    const s = this.#s;
    const last = this.#ref[this.#ref.length - 1];
    const live = this.#y !== null || (s.octRefS !== undefined && last !== undefined && fr.i - last.i <= s.octRefS / HOP_S);
    // a reference older than octRefS is gone: the new phrase starts its own (in the version scored in part A, its first counted frame
    // joined the old phrase's pitches and their median flagged the rest of it until a leap)
    if (!live) this.#ref = [];
    const n = s.octRefN ?? 1;
    const ref = !live ? null : n > 1 && this.#ref.length ? median(this.#ref.map((r) => r.y)) : (this.#y ?? last?.y ?? null);
    if (ref !== null) {
      if (octaveApart(x, ref)) {
        const prev = this.#oct[this.#oct.length - 1];
        if (prev !== undefined && Math.abs(x - prev) > OCT_TOL_ST) this.#oct = [];
        this.#oct.push(x);
        fr.st = 'oct';
        fr.f = f;
        if (this.#oct.length >= (s.holdOct ?? HOLD_OCT)) {
          this.#restart();
          this.#ref = [];
        }
        return;
      }
    }
    this.#oct = [];
    this.#med.push(x);
    if (this.#med.length > this.#s.medianN) this.#med.shift();
    this.#sm ??= this.#s.smoother();
    const y = this.#sm.step(this.#med.length > 1 ? median(this.#med) : x);
    this.#y = y;
    this.#ref.push({ i: fr.i, y });
    if (this.#ref.length > (s.octRefN ?? 1)) this.#ref.shift();
    fr.st = 'ok';
    fr.f = toHz(y);
  }
}

export interface Reading {
  /** The median of the newest 3 counted frames (Hz), or null. */
  hz: number | null;
  /** The newest frame is flagged (unsure or octave): show "—" and the unsure note. */
  unsure: boolean;
  /** Voice in the last 300 ms. */
  voiced: boolean;
  /** Seconds since the last voiced frame (Infinity before any). */
  quietS: number;
}

/** What to show now, from the newest frames. */
export function reading(frames: Frame[]): Reading {
  const n = frames.length;
  let lastVoiced = -1;
  for (let k = n - 1; k >= 0; k--)
    if (frames[k].st !== 'gap') {
      lastVoiced = k;
      break;
    }
  const quietS = lastVoiced < 0 ? Infinity : (n - 1 - lastVoiced) * HOP_S;
  const voiced = quietS <= 0.3;
  const newest = frames[n - 1];
  const unsure = !!newest && (newest.st === 'unsure' || newest.st === 'oct');
  const recent = frames
    .slice(-5)
    .filter((x) => x.st === 'ok')
    .map((x) => x.f);
  const hz = voiced && !unsure && recent.length ? median(recent.slice(-3)) : null;
  return { hz, unsure, voiced, quietS };
}

/** The tracker: F0 (Hz, 0 = unvoiced) and pYIN's voicing probability per 10 ms frame of `pcm`, frame k centred at k * 10 ms. */
export type Track = (pcm: Float32Array, rate: number) => { f0: Float32Array; vp: Float32Array };

export interface Update {
  /** New frames, in order (already in `stream.cls.frames`). */
  frames: Frame[];
  /** Earlier frames that changed (the start of a voiced run, filled in), as they are now. */
  revised: Frame[];
}

/** Level (dBFS) of `x` from sample a to b. */
function levelDb(x: Float32Array, a: number, b: number): number {
  a = Math.max(0, a);
  b = Math.min(x.length, b);
  let e = 0;
  for (let k = a; k < b; k++) e += x[k] * x[k];
  return 10 * Math.log10(e / Math.max(1, b - a) + 1e-12);
}

export class PitchStream {
  readonly cls: Classifier;
  #buf = new Float32Array(0);
  /** Absolute sample index of #buf[0]. */
  #base = 0;
  #total = 0;
  #next = 0; // next absolute frame to emit
  constructor(
    private readonly track: Track,
    readonly rate: number,
    settings: Partial<Settings> = {},
    /** Called with every frame's raw values (tracker F0, voicing probability, level), for research and tests. */
    private readonly onRaw?: (f: number, vp: number, db: number) => void,
  ) {
    this.cls = new Classifier(settings);
  }

  /** Add a block of samples; returns the new frames when enough audio has arrived (else null). */
  push(block: Float32Array): Update | null {
    const need = this.#total + block.length - this.#base;
    if (need > this.#buf.length) {
      const grown = new Float32Array(Math.max(need, this.#buf.length * 2, 1 << 15));
      grown.set(this.#buf);
      this.#buf = grown;
    }
    this.#buf.set(block, this.#total - this.#base);
    this.#total += block.length;
    const kMax = Math.floor((this.#total / this.rate - LOOKAHEAD_S) / HOP_S);
    if (kMax - this.#next + 1 < MIN_NEW) return null;
    const k0 = Math.max(0, this.#next - OVERLAP);
    const s0 = Math.round(k0 * HOP_S * this.rate);
    const win = this.#buf.subarray(s0 - this.#base, this.#total - this.#base);
    const { f0, vp } = this.track(win, this.rate);
    const half = Math.round(0.0125 * this.rate);
    const before = this.cls.frames.length;
    let from = before;
    for (let k = this.#next; k <= kMax; k++) {
      const j = k - k0;
      const f = j < f0.length ? f0[j] : 0;
      const p = j < vp.length ? vp[j] : 0;
      const c = Math.round(j * HOP_S * this.rate);
      const db = levelDb(win, c - half, c + half);
      this.onRaw?.(f, p, db);
      const r = this.cls.push(f, p, db);
      if (r !== null) from = Math.min(from, r);
    }
    const all = this.cls.frames;
    const revised = all.slice(from, before).map((x) => ({ ...x }));
    const frames = all.slice(before).map((x) => ({ ...x }));
    this.#next = kMax + 1;
    // drop audio the next window will not need
    const keep = Math.max(0, this.#next - OVERLAP) * HOP_S * this.rate;
    const drop = Math.floor(keep) - this.#base;
    if (drop > this.rate * 2) {
      this.#buf = this.#buf.slice(drop);
      this.#base += drop;
    }
    return { frames, revised };
  }
}
