// Plain-language copy for the audio checks and the passage-level quality flags.
//
// PROVISIONAL: the limits behind every "suspect" (crates/dsp/src/checks.rs) and the passage limits below are
// spike-level choices, not yet derived from how much each problem shifts the measures in the benchmark
// (docs/plan.md, "check every recording"). The app says so wherever it shows a problem.
import { range_factors } from '../../../data/app/constants.json';
import type { M3Cue } from './m3';
import { PASSAGE } from './measures';
import type { CheckReport, Finding } from './dsp';

export interface Flag {
  id: string;
  /// 'problem' lowers trust in the numbers, 'note' is information.
  level: 'problem' | 'note';
  title: string;
  fix: string;
  effect: string;
}

/// Band edge (Hz) from which a band-limit finding is not a problem and nothing is shown: an edge at or above this (Chrome's
/// 12 kHz default, a 5-8 kHz recording) is the same as no limit (docs/design/bad-recordings.md, "Band limit").
export const BAND_PASS_HZ = 5000;

export const RECORDING_RULE = {
  /** Voice over noise (aligner silence, `passage.snrDb`) below this: not saved. 11 dB is the registered limit: the largest whole dB at which at most 2%
   *  of honest readings overall and 5% per device class are turned away (1.3%, largest 4.1%; docs/research/rejection-rate-results.md). Pitch and
   *  weight hold in the 10-15 dB bin (docs/research/recording-problems-results.md). */
  fatalSnrDb: 11,
  /** Below this (and from `fatalSnrDb` up): breathiness and resonance are not compared. */
  measureSnrDb: 20,
  /** Loud frames below this (dBFS, p95 of 20 ms RMS; the `level` check, crates/dsp/src/checks.rs QUIET_DBFS): not saved. */
  quietDbfs: -60,
  /** Band edge (Hz) below which resonance and weight are not compared; from it up nothing is shown. */
  bandMeasureHz: BAND_PASS_HZ,
  /** Meter scales of the "Not saved" screen: where the take landed against what is needed. */
  meter: { loudnessFloorDbfs: -90, loudnessSpanDb: 60, snrSpanDb: 30 },
} as const;

interface Copy {
  title: string;
  fix: string;
  effect: string;
}
type CheckCopy = Copy & {
  /** `effect` when the high sounds are cut off (`bandCut`): then nothing may say the pitch or the numbers count. */
  cutEffect?: string;
};

/// One entry per check id that can come out 'suspect'.
export const CHECK_COPY: Record<string, CheckCopy> = {
  level: {
    title: 'The recording is too quiet.',
    fix: 'Move the microphone closer, about a hand’s width from your mouth. Speak at your normal volume.',
    effect:
      'This take would not be saved: quiet sound is hard to tell from background noise.',
  },
  clipping: {
    title: 'The recording is too loud, so the loudest parts are cut off.',
    fix: 'Move the microphone farther away or lower the input volume.',
    effect:
      'A little cut-off sound barely moves your numbers. They still count.',
    cutEffect: 'A little cut-off sound barely moves your numbers.',
  },
  'voice-held': {
    title: 'No voice was heard.',
    fix: 'Say “aaah” steadily while the bar fills.',
    effect: 'Without a voice, the level and noise checks cannot be trusted.',
  },
  noise: {
    title: 'There is too much background noise.',
    fix: 'Find a quieter room and hold the microphone closer.',
    effect: `Below ${RECORDING_RULE.measureSnrDb} dB, breathiness and resonance are not compared. Below ${RECORDING_RULE.fatalSnrDb} dB the take is not saved. Pitch still counts, unless someone else was talking.`,
    cutEffect: `Below ${RECORDING_RULE.measureSnrDb} dB, breathiness and resonance are not compared. Below ${RECORDING_RULE.fatalSnrDb} dB the take is not saved.`,
  },
  gate: {
    title:
      'Quiet moments are completely silent. Your microphone or device is cutting out quiet sound.',
    fix: 'Turn off noise reduction or Voice Isolation. On iPhone: open Control Center, tap Mic Mode, choose Standard. Or use another microphone.',
    effect:
      'Your numbers still count. A device that cuts out quiet sound can clip word ends.',
    cutEffect: 'A device that cuts out quiet sound can clip word ends.',
  },
  hum: {
    title: 'There is a steady hum in the background.',
    fix: 'Unplug nearby chargers or move away from them.',
    effect:
      'A hum can be mistaken for a very low voice. We removed it from your pitch, but a quieter room still gives a better result.',
  },
  'agc-release': {
    title: 'The microphone gets louder during pauses.',
    fix: 'Turn off automatic volume (also called auto gain) in your device settings, or use another microphone.',
    effect: 'Your numbers still count. Automatic volume barely moves them.',
    cutEffect: 'Automatic volume barely moves your numbers.',
  },
  'nr-hangover': {
    title: 'Background sound fades out after you speak. Noise reduction is on.',
    fix: 'Turn off noise reduction or Voice Isolation. On iPhone: open Control Center, tap Mic Mode, choose Standard. Or use another microphone.',
    effect:
      'Your numbers still count. Noise reduction can change your voice a little.',
    cutEffect: 'Noise reduction can change your voice a little.',
  },
  bandlimit: {
    title: 'This microphone does not pick up high sounds.',
    fix: 'Use the built-in microphone or a wired one. Do not use a Bluetooth headset.',
    effect: `Below ${RECORDING_RULE.bandMeasureHz / 1000} kHz, resonance and weight are not compared. Pitch may be off too.`,
  },
  'voice-isolation': {
    title: 'Voice Isolation is on. It changes your voice.',
    fix: 'Open Control Center, tap Mic Mode, choose Standard. Then make a new recording.',
    effect:
      'The filter changes how breathy your voice sounds, so breathiness is not compared. Pitch and resonance still count.',
    cutEffect:
      'The filter changes how breathy your voice sounds, so breathiness is not compared.',
  },
  'settings-ignored': {
    title: 'The browser did not turn off its sound processing.',
    fix: 'Try another browser or microphone.',
    effect: 'Weight is not compared. Pitch and resonance still count.',
    cutEffect: 'Weight is not compared.',
  },
};

export const INCONCLUSIVE_COPY: Record<string, string> = {
  voice: 'There was not enough speech for every check.',
  pause:
    'There was no quiet pause of at least 0.6 seconds, so the noise checks were skipped.',
  'agc-release':
    'There was no pause after you spoke, so the volume check was skipped.',
  bandlimit: 'The check for missing high sounds could not run.',
};

/// The status the app shows for a finding. One place, so the sound check, the session tiles and the flags (and so the Home
/// count) agree: a `suspect` band-limit finding with its edge at or above `BAND_PASS_HZ` is treated as passing.
export function shownStatus(f: Finding): Finding['status'] {
  return f.id === 'bandlimit' &&
    f.status === 'suspect' &&
    f.value !== null &&
    Number.isFinite(f.value) &&
    f.value >= BAND_PASS_HZ
    ? 'pass'
    : f.status;
}

export function findingsToFlags(
  findings: Finding[],
  extra: Flag[] = [],
): Flag[] {
  const flags: Flag[] = [...extra];
  for (const f of findings) {
    const c = CHECK_COPY[f.id];
    const status = shownStatus(f);
    if (status === 'suspect' && c)
      flags.push({
        id: f.id,
        level: 'problem',
        title: c.title,
        fix: c.fix,
        effect: c.effect,
      });
    else if (status === 'inconclusive' && INCONCLUSIVE_COPY[f.id]) {
      flags.push({
        id: `${f.id}-skipped`,
        level: 'note',
        title: INCONCLUSIVE_COPY[f.id],
        fix: '',
        effect: '',
      });
    }
  }
  return flagsNow(flags, findings);
}

/** Flags, fresh or saved with a result, with what each one does to the numbers worded for this recording. */
export function flagsNow(flags: Flag[], findings: Finding[]): Flag[] {
  const cut = bandCut(findings);
  return flags.map((f) => {
    const c = CHECK_COPY[f.id];
    return c && f.level === 'problem'
      ? { ...f, effect: (cut && c.cutEffect) || c.effect }
      : f;
  });
}

/// Flags that mean the recording itself, not only its numbers, should be redone before measuring.
export const BLOCKING = new Set([
  'gate',
  'nr-hangover',
  'voice-isolation',
  'settings-ignored',
  'level',
  'clipping',
]);

export function settingsFlag(
  requested: Record<string, boolean>,
  settings: Record<string, unknown>,
): Flag[] {
  const ignored = Object.keys(requested).filter(
    (k) => requested[k] === false && settings[k] === true,
  );
  return ignored.length
    ? [
        {
          id: 'settings-ignored',
          level: 'problem',
          title: `${CHECK_COPY['settings-ignored'].title} (${ignored.join(', ')})`,
          fix: CHECK_COPY['settings-ignored'].fix,
          effect: CHECK_COPY['settings-ignored'].effect,
        },
      ]
    : [];
}

export interface PassageLike {
  wordsInScript: number;
  wordsFound: number;
  /** Script positions of the words found, ascending (`PassageStats.wordsAt`). */
  wordsAt: number[];
  garbageFrac: number;
  creakFrac?: number;
  vowelConfMean: number;
  vowelTokens: number;
  snrDb: number | null;
}

/// The words and garbage limits alone: whether a reading matches this text (used to tell which text a file is of).
export function passesGate(p: {
  wordsFound: number;
  wordsInScript: number;
  garbageFrac: number;
}): boolean {
  return (
    p.wordsFound / p.wordsInScript >= PASSAGE.min_words_found_frac &&
    p.garbageFrac <= PASSAGE.max_garbage_frac
  );
}

/// The reader stopped early: the words found sit densely at the start of the script. Some prefix of the script has at least
/// `minWordsFoundFrac` of its words found (the part read is covered as densely as the gate asks of a whole reading) and holds at least
/// that share of all the words found (a stray match elsewhere, which the aligner can place anywhere, does not break it). The words of
/// another text match here and there over the whole script, never densely from the start.
export function stoppedEarly(p: Pick<PassageLike, 'wordsAt'>): boolean {
  const at = p.wordsAt;
  const f = PASSAGE.min_words_found_frac;
  // at is ascending: at[k] < L for the first k + 1 words, so the best prefix ending at a found word is L = at[k] + 1, count k + 1
  return at.some((w, k) => k + 1 >= f * (w + 1) && k + 1 >= f * at.length);
}

/// Flags of a read passage: the audio checks plus how well the reading matched the script.
export function assessPassage(p: PassageLike, checks: CheckReport): Flag[] {
  const flags = findingsToFlags(checks.findings);
  if (p.wordsFound / p.wordsInScript < PASSAGE.min_words_found_frac) {
    flags.push({
      id: 'incomplete-read',
      level: 'problem',
      title: `Only ${p.wordsFound} of ${p.wordsInScript} words from the passage were found.`,
      fix: 'Read the whole passage at a steady pace.',
      effect: 'With fewer words, the resonance number is less exact.',
    });
  }
  if (p.garbageFrac > PASSAGE.max_garbage_frac) {
    flags.push({
      id: 'unmatched-speech',
      level: 'problem',
      title: 'Much of the recording did not match the passage.',
      fix: 'Read the passage as written. Do not add extra words.',
      effect:
        'Sounds that do not match the passage are not used, so the result is less exact.',
    });
  }
  if (p.vowelTokens < PASSAGE.min_vowel_tokens) {
    flags.push({
      id: 'few-vowels',
      level: 'problem',
      title: `Only ${p.vowelTokens} sounds were long enough to measure.`,
      fix: 'Read the whole passage.',
      effect:
        'The resonance number uses only a few sounds, so it is less exact.',
    });
  }
  if ((p.creakFrac ?? 0) >= PASSAGE.creak_note_frac) {
    flags.push({
      id: 'creaky',
      level: 'note',
      title:
        'Part of your reading had creaky voice. We left it out of the pitch.',
      fix: '',
      effect: '',
    });
  }
  if (p.vowelConfMean < PASSAGE.min_vowel_conf) {
    flags.push({
      id: 'unsure-alignment',
      level: 'problem',
      title: 'The app could not find some sounds in your recording.',
      fix: 'Record in a quieter place, closer to the microphone.',
      effect:
        'If the sounds are found in the wrong place, the resonance number is less exact.',
    });
  }
  return flags;
}

// ---- What a take is worth: fatal, per measure, or a note
//
// One rule for the whole app (docs/design/bad-recordings.md, "Revision after the recording-problems study", numbers from
// docs/research/recording-problems-results.md). A recording that fails a hard check is NOT SAVED ("Not saved" screen). A saved
// take can have one measure left out of every comparison, trend and goal ("Not compared · reason"; the point is hollow on
// Progress). Everything else is a note in the Recording checks list and counts normally. Pitch is never left out: no simulated
// problem moved it by more than its threshold except truncation and the phone band.

/** The measures a problem can leave out (pitch never is). */
export type Measure = 'scale' | 'weight' | 'breath';
export type Reason =
  'noise' | 'band' | 'processing' | 'few-vowels' | 'isolation';
/** Why a take is not saved, in the order the screen names them when several apply. */
export type FatalReason = 'quiet' | 'noise' | 'text' | 'short' | 'speech';
export const FATAL_ORDER: FatalReason[] = [
  'quiet',
  'noise',
  'text',
  'short',
  'speech',
];
/** The errors the alignment pipeline throws (analysis.ts). */
export type PipelineError = 'too-short' | 'no-alignment' | 'no-vowels';

/** The reason of a per-measure exclusion, in 1-3 words (the second half of "Not compared · reason"). */
export const REASON_TEXT: Record<Reason, string> = {
  noise: 'Too noisy',
  band: 'No high sounds',
  processing: 'Sound processing',
  'few-vowels': 'Few vowels',
  isolation: 'Voice Isolation',
};

export interface Quality {
  /** Measures left out of comparisons, trends and goals, with the reason. */
  excluded: Partial<Record<Measure, Reason>>;
  /** Ids of the problems that are information only. */
  notes: string[];
}

export interface Meter {
  label: string;
  /** Where the take landed, 0-1. */
  value: number;
  /** Where the needed level is, 0-1. */
  need: number;
  /** Right-hand text with the numbers (words only). */
  right: string;
  /** Text alternative. */
  sr: string;
}
export interface Fatal {
  reason: FatalReason;
  meter: Meter | null;
}

export interface RecordingInput {
  checks: Pick<CheckReport, 'findings'>;
  /** The passage statistics; null when the alignment failed (`error` says how). */
  passage: PassageLike | null;
  error?: PipelineError | null;
  /** The browser kept its sound processing on although it was asked not to (`settings-ignored`). */
  browserProcessing?: boolean;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Where the microphone's high sounds end (Hz), or null when the band check found no end. An inconclusive check with a
 *  number says that nothing above it could be seen (a low sample rate). */
export function bandEnd(findings: Finding[]): number | null {
  const f = findings.find((g) => g.id === 'bandlimit');
  return f &&
    (f.status === 'suspect' || f.status === 'inconclusive') &&
    f.value !== null &&
    Number.isFinite(f.value)
    ? f.value
    : null;
}

/// The microphone cut off the high sounds: a band end under `bandMeasureHz`. Resonance and weight are then not compared.
export function bandCut(findings: Finding[]): boolean {
  const end = bandEnd(findings);
  return end !== null && end < RECORDING_RULE.bandMeasureHz;
}

// ---- What "Heard as" may use of your recording (docs/architecture.md, "Decided" 1)

/** The limits of that rule. A value on a limit belongs to the better side. */
export const HEARD_LIMITS = {
  /** Band end under this: no estimate. */
  noBandHz: BAND_PASS_HZ,
  /** Band end under this: the "s" is left out. */
  sBandHz: 7000,
  /** Voice over noise under this: no estimate. */
  noSnrDb: 15,
  /** Under this (and from `noSnrDb` up): a noisy recording. */
  snrDb: RECORDING_RULE.measureSnrDb,
  /** Fewer vowels than this: no estimate. */
  noVowels: 10,
  /** Fewer than this (and from `noVowels` up): few vowels. */
  vowels: PASSAGE.min_vowel_tokens,
} as const;

/** Why there is no estimate. */
export type NoEstimate = 'band' | 'noise' | 'vowels';

export interface HeardUse {
  /** No estimate, and why; null when there is one. */
  none: NoEstimate | 'short' | null;
  /** Measurements of yours that nothing uses: the "s" of a recording whose band ends under `sBandHz`. */
  leftOut: M3Cue[];
  /** By how much one take's error grows for this recording (data/app/constants.json `range_factors.heard`). */
  factor: number;
  /** Too few vowels is a reason there is no estimate, alone or with a shortcoming it was not measured with. */
  vowelsShort: boolean;
}

/** The one decision on what your recording is good for. Noise and vowels are looked at apart (`assessRecording` names
 *  only the first), and two shortcomings that were not measured together give no estimate. */
export function heardUse(result: {
  cues: { f0MedianHz: number | null };
  checks?: { findings?: Finding[] };
  passage: Pick<PassageLike, 'snrDb' | 'vowelTokens'>;
}): HeardUse {
  const L = HEARD_LIMITS;
  const end = bandEnd(result.checks?.findings ?? []);
  const { snrDb, vowelTokens } = result.passage;
  // no pause to measure the noise in: nothing is known against the recording
  const snr = snrDb !== null && Number.isFinite(snrDb) ? snrDb : Infinity;
  const narrow = end !== null && end < L.sBandHz;
  const noisy = snr < L.snrDb;
  const few = vowelTokens < L.vowels;
  // the fault that rules the estimate out by itself is named; noise first when both do, or when neither does alone
  const none: HeardUse['none'] =
    end !== null && end < L.noBandHz
      ? 'band'
      : snr < L.noSnrDb
        ? 'noise'
        : vowelTokens < L.noVowels
          ? 'vowels'
          : noisy && (few || narrow)
            ? 'noise'
            : few && narrow
              ? 'vowels'
              : Number.isFinite(result.cues.f0MedianHz)
                ? null
                : 'short';
  const factors = range_factors.heard;
  return {
    none,
    vowelsShort:
      none !== null && (vowelTokens < L.noVowels || (few && (noisy || narrow))),
    leftOut: narrow ? ['ln_speak'] : [],
    factor: narrow
      ? factors.band_5_to_7_khz
      : noisy
        ? factors.noise_15_to_20_db
        : few
          ? factors.vowels_10_to_19
          : factors.good,
  };
}

/// The one rule: every fatal reason (in `FATAL_ORDER`), the first of which is shown, the per-measure exclusions and the notes.
export function assessRecording(i: RecordingInput): {
  fatal: Fatal | null;
  fatals: FatalReason[];
  quality: Quality;
} {
  const R = RECORDING_RULE;
  const fs = i.checks.findings;
  const find = (id: string) => fs.find((f) => f.id === id);
  const suspect = (id: string) => find(id)?.status === 'suspect';
  const p = i.passage;
  const snr =
    p && p.snrDb !== null && Number.isFinite(p.snrDb) ? p.snrDb : null;

  const level = find('level');
  const quiet = level?.status === 'suspect';
  const noisy = snr !== null && snr < R.fatalSnrDb;
  const words = p ? p.wordsFound / p.wordsInScript : 1;
  // The gate failed: "Too short" when the reader stopped early (few words, and those at the start), else "Didn't match the text".
  const gate = p !== null && !passesGate(p);
  const early =
    p !== null && words < PASSAGE.min_words_found_frac && stoppedEarly(p);
  const short = i.error === 'too-short' || (gate && early);
  const text = gate && !early;
  const speech = i.error === 'no-alignment' || i.error === 'no-vowels';
  const on: Record<FatalReason, boolean> = {
    quiet,
    noise: noisy,
    text,
    short,
    speech,
  };
  const fatals = FATAL_ORDER.filter((r) => on[r]);
  const wordsMeter = (): Meter | null =>
    p
      ? {
          label: 'Words',
          value: clamp01(words),
          need: PASSAGE.min_words_found_frac,
          right: `${p.wordsFound} / ${p.wordsInScript}`,
          sr: `${p.wordsFound} of ${p.wordsInScript} words heard; ${Math.ceil(PASSAGE.min_words_found_frac * p.wordsInScript)} needed.`,
        }
      : null;
  const meterOf: Record<FatalReason, () => Meter | null> = {
    quiet: () => ({
      label: 'Loudness',
      value: clamp01(
        ((level?.value ?? R.meter.loudnessFloorDbfs) -
          R.meter.loudnessFloorDbfs) /
          R.meter.loudnessSpanDb,
      ),
      need: (R.quietDbfs - R.meter.loudnessFloorDbfs) / R.meter.loudnessSpanDb,
      right: '',
      sr: 'Loudness below what is needed.',
    }),
    noise: () => ({
      label: 'Voice over noise',
      value: clamp01((snr ?? 0) / R.meter.snrSpanDb),
      need: R.fatalSnrDb / R.meter.snrSpanDb,
      right: '',
      sr: 'Voice too close to the background noise.',
    }),
    text: wordsMeter,
    short: wordsMeter,
    speech: () => null,
  };
  const first = fatals[0];
  const fatal: Fatal | null = first
    ? { reason: first, meter: meterOf[first]() }
    : null;

  const excluded: Quality['excluded'] = {};
  const lowBand = bandCut(fs);
  const isolation = suspect('voice-isolation');
  // breathiness: its own noise rule (CPPS is the most noise-sensitive measure), then the Voice Isolation signature
  if (snr !== null && snr < R.measureSnrDb) excluded.breath = 'noise';
  else if (isolation) excluded.breath = 'isolation';
  // resonance: 11-20 dB, a band under 5 kHz, fewer than 20 vowels
  if (snr !== null && snr < R.measureSnrDb) excluded.scale = 'noise';
  else if (lowBand) excluded.scale = 'band';
  else if (p && p.vowelTokens < PASSAGE.min_vowel_tokens)
    excluded.scale = 'few-vowels';
  // weight: a band under 5 kHz (the phone-band row), browser processing
  if (lowBand) excluded.weight = 'band';
  else if (i.browserProcessing) excluded.weight = 'processing';

  const notes: string[] = [];
  for (const id of ['clipping', 'gate', 'nr-hangover', 'agc-release', 'hum'])
    if (suspect(id)) notes.push(id);
  if (p && snr === null) notes.push('no-snr');
  if (p && (p.creakFrac ?? 0) >= PASSAGE.creak_note_frac) notes.push('creaky');
  if (p && p.vowelConfMean < PASSAGE.min_vowel_conf)
    notes.push('unsure-alignment');
  return { fatal, fatals, quality: { excluded, notes } };
}

/// The reason a result leaves a measure out, or null.
/** A result's resonance for every reader that places, ranks, compares or draws by it: none (NaN, no range) where the
 *  page rejects it, with the reason. Only printing the result's own number reads `cues` directly, and drawing it as "Not compared" goes through
 *  `resonanceShownNotCompared`. */
export function resonanceOf(r: {
  cues: { scale: number; scaleCi?: [number, number] };
  quality?: Quality;
}): {
  scale: number;
  ci: [number, number] | null;
  why: Reason | null;
} {
  const why = excludedReason(r, 'scale');
  return why
    ? { scale: NaN, ci: null, why }
    : { scale: r.cues.scale, ci: r.cues.scaleCi ?? null, why };
}
/** The one other way to a rejected resonance: for a screen that shows it marked "Not compared" (the hollow point on
 *  Progress, docs/design/bad-recordings.md). Null when the resonance is usable, so it cannot stand in for one. */
export function resonanceShownNotCompared(r: {
  cues: { scale: number; scaleCi: [number, number] };
  quality?: Quality;
}): { scale: number; ci: [number, number]; why: Reason } | null {
  const why = excludedReason(r, 'scale');
  return why ? { scale: r.cues.scale, ci: r.cues.scaleCi, why } : null;
}
export const excludedReason = (
  r: { quality?: Quality } | undefined,
  m: Measure,
): Reason | null => r?.quality?.excluded[m] ?? null;
