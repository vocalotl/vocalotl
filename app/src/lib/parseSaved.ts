// The shape of a saved result and sound check, checked like a fresh analysis (parseAnalysis.ts): exact keys, finite
// numbers, empty only where there is nothing to measure. Nothing is converted: an older result that lacks a measurement or
// what the recording check rejects is refused as damaged. JSON writes an empty number (NaN) as null, so both are empty.
import {
  count,
  fail,
  list,
  num,
  object,
  text,
  type Check,
} from './parseAnalysis';

const empty: Check = (v, at) => {
  if (v !== null && !Number.isNaN(v)) num(v, at);
};
const oneOf =
  (...of: string[]): Check =>
  (v, at) => {
    if (!of.includes(v as string)) fail(at, 'is not one of the known values');
  };
const orNull =
  (check: Check): Check =>
  (v, at) => {
    if (v !== null) check(v, at);
  };
const shape =
  (
    fields: Record<string, Check>,
    optional: Record<string, Check> = {},
  ): Check =>
  (v, at) =>
    void object(v, at, fields, optional);

/** `sTokens` and `vowelCategories` are counts that were added after the measurements they count. */
const cues = shape(
  {
    f0MedianHz: empty,
    f0MedianCi: orNull(list(num, 2)),
    f0P90Hz: empty,
    f0SdSt: empty,
    f0VoicedSeconds: num,
    scale: num,
    scaleCi: list(num, 2),
    ceilingHz: num,
    vowelTokens: count,
    f2NormMedian: empty,
    sPeakHzMedian: empty,
    vowelDispersion: empty,
    h1h2StarDb: empty,
    cppsDb: empty,
  },
  { vowelCategories: count, sTokens: count },
);

/** `wordsAt` is only used while a take is judged, and was added after the recording rule. */
const passage = shape(
  {
    durationS: num,
    wordsInScript: count,
    wordsFound: count,
    garbageFrac: num,
    creakFrac: num,
    vowelConfMean: empty,
    vowelIntervals: count,
    vowelTokens: count,
    snrDb: empty,
    clipFrac: num,
  },
  { wordsAt: list(count) },
);

/** `speech_band_db` is only used by the band check itself, and was added after the recording rule. */
const checks = shape(
  {
    sample_rate: count,
    seconds: num,
    peak_db: empty,
    peak_abs: num,
    clip_frac: num,
    voiced_seconds: num,
    noise_floor_db: empty,
    snr_db: empty,
    digital_silence_frac: empty,
    pause_floor_change_db: empty,
    pause_runs: list(list(num, 2)),
    band_db: list(empty),
    findings: list(
      shape({
        id: text,
        status: oneOf('pass', 'suspect', 'inconclusive'),
        value: empty,
        detail: text,
      }),
    ),
    thresholds: (v, at) => {
      if (typeof v !== 'object' || v === null) fail(at, 'is not an object');
    },
  },
  { speech_band_db: list(empty) },
);

const flag = shape({
  id: text,
  level: oneOf('problem', 'note'),
  title: text,
  fix: text,
  effect: text,
});

const reason = oneOf('noise', 'band', 'processing', 'few-vowels', 'isolation');
const quality = shape({
  excluded: shape({}, { scale: reason, weight: reason, breath: reason }),
  notes: list(text),
});

const reading = shape({
  value: empty,
  unit: oneOf('dB'),
  usable: count,
  tier: oneOf('measured'),
  suppressed: orNull(oneOf('not-computed', 'too-few-frames', 'no-pitch')),
});
const voice = shape({
  weight: shape({
    h1h2Star: reading,
    h2h4Star: reading,
    h1a3Star: reading,
    method: text,
    formantCeilingHz: empty,
    tokens: count,
    frames: count,
    trackerWorstErrorDb: empty,
  }),
  cpps: shape({ vowels: reading, method: text, fit: orNull(text) }),
  conditions: shape({ f0MedianHz: empty, problemFlags: list(text) }),
});

const flags = list(flag);
const result = shape({ cues, passage, checks, flags, quality, voice });

/** Throws when a saved result is not of exactly this shape. */
export const parseSavedResult = (v: unknown): void => result(v, 'result');
/** Throws when a saved sound check is not of exactly this shape. */
export const parseSavedCheck = (v: unknown): void => checks(v, 'sessionCheck');
