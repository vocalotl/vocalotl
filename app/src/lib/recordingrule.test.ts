// One row per line of the recording rule (docs/design/bad-recordings.md, "Revision after the recording-problems study").
import { describe, expect, it } from 'vitest';
import { claimsFor } from './claims';
import { goalRows, newGoal } from './goal';
import { firstCounting, series, trends } from './progress';
import { resolve } from 'node:path';
import { readDspThresholds } from '../../scripts/dsp-thresholds.mjs';
import {
  assessRecording,
  CHECK_COPY,
  findingsToFlags,
  flagsNow,
  INCONCLUSIVE_COPY,
  settingsFlag,
  assessPassage,
  REASON_TEXT,
  RECORDING_RULE,
  stoppedEarly,
  type PassageLike,
  type RecordingInput,
} from './quality';
import { mkSession } from './testkit';
import { summarize } from './summary';
import { voiceQualityMeasure } from './voicequality';
import type { Finding } from './dsp';

const f = (
  id: string,
  status: Finding['status'],
  value: number | null = null,
): Finding => ({ id, status, value, detail: '' });
const PASSING = [
  'level',
  'clipping',
  'noise',
  'gate',
  'agc-release',
  'bandlimit',
].map((id) => f(id, 'pass'));
/** The first n words of the script found (a reader who stopped early, or a full reading). */
const prefix = (n: number) => Array.from({ length: n }, (_, i) => i);
/** n words spread evenly over a 100-word script (another text: a match here and there). */
const scattered = (n: number) =>
  Array.from({ length: n }, (_, i) => Math.floor((i * 100) / n));
const good: PassageLike = {
  wordsInScript: 100,
  wordsFound: 98,
  wordsAt: prefix(98),
  garbageFrac: 0.03,
  creakFrac: 0,
  vowelConfMean: 0.8,
  vowelTokens: 40,
  snrDb: 25,
};
function run(over: {
  passage?: Partial<PassageLike> | null;
  findings?: Finding[];
  error?: RecordingInput['error'];
  processing?: boolean;
} = {}) {
  const base = over.findings
    ? PASSING.filter((p) => !over.findings!.some((x) => x.id === p.id))
    : PASSING;
  return assessRecording({
    checks: { findings: [...base, ...(over.findings ?? [])] },
    passage:
      over.passage === null
        ? null
        : {
            ...good,
            ...over.passage,
            // wordsAt follows wordsFound unless given: the first words of the script
            wordsAt:
              over.passage?.wordsAt ??
              (over.passage?.wordsFound !== undefined
                ? prefix(over.passage.wordsFound)
                : good.wordsAt),
          },
    error: over.error,
    browserProcessing: over.processing,
  });
}

describe('a clean take', () => {
  it('is not fatal, leaves nothing out, has no notes', () => {
    const r = run();
    expect(r.fatal).toBeNull();
    expect(r.quality).toEqual({ excluded: {}, notes: [] });
  });
});

describe('fatal: the take is not saved', () => {
  it('wrong text (garbage above 25%) is "text", with the words meter', () => {
    const r = run({
      passage: { wordsFound: 38, wordsAt: scattered(38), garbageFrac: 0.4 },
    });
    expect(r.fatal?.reason).toBe('text');
    expect(r.fatal?.meter).toMatchObject({
      label: 'Words',
      right: '38 / 100',
      need: 0.8,
    });
    expect(r.fatal?.meter?.sr).toBe('38 of 100 words heard; 80 needed.');
  });
  it('wrong text with little garbage is still "text", not "Too short" (QA round 2, O1: Rainbow read on Storm, 38 of 100 words)', () => {
    const r = run({
      passage: { wordsFound: 38, wordsAt: scattered(38), garbageFrac: 0.1 },
    });
    expect(r.fatal?.reason).toBe('text');
    expect(r.fatals).toEqual(['text']);
  });
  it('too few words, all from the start of the script (the reader stopped early), is "short"', () => {
    const r = run({ passage: { wordsFound: 41, garbageFrac: 0.1 } });
    expect(r.fatal?.reason).toBe('short');
    expect(r.fatal?.meter?.value).toBeCloseTo(0.41);
  });
  it('stopped early is "short" whatever the garbage, and a stray match near the end does not change it', () => {
    expect(
      run({ passage: { wordsFound: 41, garbageFrac: 0.4 } }).fatal?.reason,
    ).toBe('short');
    expect(
      run({
        passage: {
          wordsFound: 41,
          wordsAt: [...prefix(40), 97],
          garbageFrac: 0.05,
        },
      }).fatal?.reason,
    ).toBe('short');
    // a few words the aligner missed inside the part read
    const read = prefix(50).filter((w) => w % 10 !== 3);
    expect(
      run({ passage: { wordsFound: read.length, wordsAt: read } }).fatal
        ?.reason,
    ).toBe('short');
  });
  it('words from the start and the end with the middle skipped is "text"', () => {
    const at = [...prefix(30), ...prefix(35).map((w) => w + 65)];
    expect(
      run({ passage: { wordsFound: at.length, wordsAt: at } }).fatal?.reason,
    ).toBe('text');
  });
  it('enough words but too much unmatched audio is "text"', () => {
    expect(run({ passage: { garbageFrac: 0.3 } }).fatal?.reason).toBe('text');
  });
  it('stoppedEarly: dense from the start, at least 80% of the found words there', () => {
    expect(stoppedEarly({ wordsAt: [] })).toBe(false);
    expect(stoppedEarly({ wordsAt: prefix(10) })).toBe(true);
    expect(stoppedEarly({ wordsAt: [1, 2, 3, 4] })).toBe(true); // the first word missed
    expect(stoppedEarly({ wordsAt: scattered(38) })).toBe(false);
    expect(stoppedEarly({ wordsAt: [...prefix(8), 60, 90] })).toBe(true); // 8 of 10 in a dense prefix
    expect(stoppedEarly({ wordsAt: [...prefix(7), 60, 70, 90] })).toBe(false); // 7 of 10
  });
  it('the gate edges: 80% of the words and 25% garbage still pass', () => {
    expect(
      run({ passage: { wordsFound: 80, garbageFrac: 0.25 } }).fatal,
    ).toBeNull();
    expect(run({ passage: { wordsFound: 79 } }).fatal?.reason).toBe('short');
    expect(
      run({ passage: { wordsFound: 60, wordsAt: scattered(60) } }).fatal
        ?.reason,
    ).toBe('text');
    expect(run({ passage: { garbageFrac: 0.26 } }).fatal?.reason).toBe('text');
  });
  it('the pipeline errors: too-short is "short", no-alignment and no-vowels are "speech" (no meter)', () => {
    expect(run({ passage: null, error: 'too-short' }).fatal).toMatchObject({
      reason: 'short',
      meter: null,
    });
    expect(run({ passage: null, error: 'no-alignment' }).fatal).toMatchObject({
      reason: 'speech',
      meter: null,
    });
    expect(run({ passage: null, error: 'no-vowels' }).fatal).toMatchObject({
      reason: 'speech',
      meter: null,
    });
  });
  it('voice over noise under 11 dB is "noise"; 11 dB is not (the rejection-rate study moved it from 15)', () => {
    const r = run({ passage: { snrDb: 10.9 } });
    expect(r.fatal?.reason).toBe('noise');
    expect(r.fatal?.meter?.need).toBeCloseTo(11 / 30);
    expect(run({ passage: { snrDb: 11 } }).fatal).toBeNull();
    expect(run({ passage: { snrDb: 14.9 } }).fatal).toBeNull();
  });
  it('loud frames under -60 dBFS (the level check) is "quiet"', () => {
    const r = run({ findings: [f('level', 'suspect', -63)] });
    expect(r.fatal?.reason).toBe('quiet');
    expect(r.fatal?.meter?.value).toBeCloseTo(27 / 60);
    expect(r.fatal?.meter?.need).toBeCloseTo(0.5);
  });
  it('quiet is named even when the alignment failed (a quiet take does not align)', () => {
    const r = run({
      passage: null,
      error: 'no-alignment',
      findings: [f('level', 'suspect', -70)],
    });
    expect(r.fatal?.reason).toBe('quiet');
  });
  it('several reasons: the first of quiet, noise, text, short, speech is shown', () => {
    const r = run({
      passage: {
        snrDb: 10,
        wordsFound: 30,
        wordsAt: scattered(30),
        garbageFrac: 0.5,
      },
      findings: [f('level', 'suspect', -65)],
    });
    expect(r.fatals).toEqual(['quiet', 'noise', 'text']);
    expect(r.fatal?.reason).toBe('quiet');
    expect(
      run({ passage: { snrDb: 10, wordsFound: 30, garbageFrac: 0.5 } }).fatal
        ?.reason,
    ).toBe('noise');
  });
  it('Voice Isolation is no longer fatal', () => {
    expect(
      run({ findings: [f('voice-isolation', 'suspect', 4000)] }).fatal,
    ).toBeNull();
  });
  it('no measurable SNR is not fatal', () => {
    expect(run({ passage: { snrDb: null } }).fatal).toBeNull();
  });
});

describe('per measure: saved, the measure is not compared', () => {
  it('SNR 11-20 dB: breathiness and resonance, not weight, not pitch', () => {
    for (const snrDb of [11, 13, 17, 19.9]) {
      const r = run({ passage: { snrDb } });
      expect(r.fatal).toBeNull();
      expect(r.quality.excluded).toEqual({ breath: 'noise', scale: 'noise' });
    }
  });
  it('SNR 20 dB and above leaves nothing out', () => {
    expect(run({ passage: { snrDb: 20 } }).quality.excluded).toEqual({});
  });
  it('a band edge under 5 kHz: resonance and weight', () => {
    expect(
      run({ findings: [f('bandlimit', 'suspect', 3500)] }).quality.excluded,
    ).toEqual({ scale: 'band', weight: 'band' });
    // a native rate under 10 kHz: the check is inconclusive, its value is half the rate
    expect(
      run({ findings: [f('bandlimit', 'inconclusive', 4000)] }).quality
        .excluded,
    ).toEqual({ scale: 'band', weight: 'band' });
  });
  it('a band edge from 5 kHz up shows nothing', () => {
    const r = run({ findings: [f('bandlimit', 'suspect', 6000)] });
    expect(r.quality.excluded).toEqual({});
    expect(r.quality.notes).not.toContain('bandlimit');
  });
  it('browser processing on: weight only', () => {
    expect(run({ processing: true }).quality.excluded).toEqual({
      weight: 'processing',
    });
    expect(run({ processing: false }).quality.excluded).toEqual({});
  });
  it('fewer than 20 vowels: resonance only', () => {
    expect(run({ passage: { vowelTokens: 19 } }).quality.excluded).toEqual({
      scale: 'few-vowels',
    });
    expect(run({ passage: { vowelTokens: 20 } }).quality.excluded).toEqual({});
  });
  it('Voice Isolation: breathiness only', () => {
    expect(
      run({ findings: [f('voice-isolation', 'suspect', 4000)] }).quality
        .excluded,
    ).toEqual({ breath: 'isolation' });
  });
  it('noise wins over Voice Isolation for breathiness (one reason per measure)', () => {
    const r = run({
      passage: { snrDb: 18 },
      findings: [f('voice-isolation', 'suspect', 4000)],
    });
    expect(r.quality.excluded.breath).toBe('noise');
  });
  it('every reason has a label of 1-3 words', () => {
    for (const t of Object.values(REASON_TEXT))
      expect(t.split(' ').length).toBeLessThanOrEqual(3);
  });
});

describe('notes: shown in the checks list, nothing left out', () => {
  it.each(['clipping', 'gate', 'nr-hangover', 'agc-release', 'hum'])(
    '%s',
    (id) => {
      const r = run({ findings: [f(id, 'suspect', 1)] });
      expect(r.fatal).toBeNull();
      expect(r.quality.excluded).toEqual({});
      expect(r.quality.notes).toEqual([id]);
    },
  );
  it('no measurable SNR', () => {
    const r = run({ passage: { snrDb: null } });
    expect(r.quality).toEqual({ excluded: {}, notes: ['no-snr'] });
  });
  it('creak and low alignment confidence', () => {
    const r = run({ passage: { creakFrac: 0.2, vowelConfMean: 0.4 } });
    expect(r.quality).toEqual({
      excluded: {},
      notes: ['creaky', 'unsure-alignment'],
    });
  });
});

// ---- where an excluded measure is left out

const withWhy = (
  id: string,
  iso: string,
  why: 'noise' | 'few-vowels',
  o = {},
) => {
  const s = mkSession(id, iso, o);
  s.result.quality = { excluded: { scale: why }, notes: [] };
  return s;
};

describe('an excluded resonance makes no claim', () => {
  const a = mkSession('a', '2026-01-01T12:00:00Z', {
    scale: 1.0,
    f0MedianHz: 150,
  });
  const b = withWhy('b', '2026-01-08T12:00:00Z', 'noise', {
    scale: 1.4,
    scaleCi: [1.39, 1.41],
    f0MedianHz: 150,
  });
  it('claimsFor: resonance "Not compared · reason" even for a huge change; pitch unaffected', () => {
    const c = claimsFor(a, b);
    expect(c.scale).toMatchObject({
      verdict: 'excluded',
      words: 'Not compared',
      nums: 'Too noisy',
    });
    expect(c.pitch.verdict).toBe('none');
    expect(claimsFor(b, a).scale.verdict).toBe('excluded');
    expect(
      claimsFor(
        a,
        mkSession('c', '2026-01-09T12:00:00Z', {
          scale: 1.4,
          scaleCi: [1.39, 1.41],
        }),
      ).scale.verdict,
    ).toBe('up');
  });
  it('progress: the point carries the reason, the trend skips resonance, the baseline skips it', () => {
    expect(series([a, b], 'scale').map((p) => p.why ?? null)).toEqual([
      null,
      'noise',
    ]);
    expect(series([a, b], 'pitch').map((p) => p.why ?? null)).toEqual([
      null,
      null,
    ]);
    expect(trends([a, b]).some((t) => t.kind === 'scale')).toBe(false);
    expect(
      trends([
        a,
        mkSession('c', '2026-01-08T12:00:00Z', {
          scale: 1.4,
          scaleCi: [1.39, 1.41],
        }),
      ]).some((t) => t.kind === 'scale'),
    ).toBe(true);
    expect(firstCounting([b, a])?.id).toBe('a');
  });
  it('Home: the sparkline leaves the point out', () => {
    expect(summarize([b, a])!.points).toHaveLength(1);
  });
  it('goal: a target is not judged on it, a change is not claimed', () => {
    const g = newGoal(['sc'] as never, {} as never);
    const rows = goalRows(
      { ...g, obj: { ...g.obj!, sc: { o: 'raise' } } } as never,
      a,
      b,
    );
    expect(rows.find((r) => r.part === 'sc')).toMatchObject({
      label: 'Not compared',
      detail: 'Too noisy',
    });
  });
});

describe('an excluded weight or breathiness is not compared and not in the baseline', () => {
  const reading = (v: number) => ({
    value: v,
    unit: 'dB' as const,
    usable: 500,
    tier: 'measured' as const,
    suppressed: null,
  });
  const mk = (i: number, w: number, why?: 'noise') => ({
    id: `s${i}`,
    createdAt: new Date(Date.UTC(2026, 0, 1 + i * 7)).toISOString(),
    source: 'microphone' as const,
    device: { userAgent: 'ua', label: 'mic', sampleRate: 16000 },
    result: {
      voice: {
        weight: { h1h2Star: reading(w) },
        cpps: { vowels: reading(10) },
        conditions: { f0MedianHz: 190 },
      },
      quality: why ? { excluded: { breath: why }, notes: [] } : undefined,
    } as never,
  });
  it('breathiness: the excluded recording is state "excluded" with its value and change, and is not one of the baseline 3', () => {
    const m = voiceQualityMeasure(
      [mk(0, 5, 'noise'), mk(1, 5), mk(2, 5), mk(3, 5), mk(4, 5)],
      'breath',
    );
    expect(m.points[0]).toMatchObject({
      state: 'excluded',
      why: 'noise',
      value: 10,
      inBaseline: false,
    });
    expect(m.points.filter((p) => p.inBaseline).map((p) => p.id)).toEqual([
      's1',
      's2',
      's3',
    ]);
    expect(m.points[0].change).toBeCloseTo(0); // cpps is 10 everywhere: against the baseline mean
  });
  it('weight is unaffected by a breathiness exclusion', () => {
    const m = voiceQualityMeasure(
      [mk(0, 5, 'noise'), mk(1, 5), mk(2, 5), mk(3, 5)],
      'weight',
    );
    expect(m.points[0].state).not.toBe('excluded');
  });
});

describe('the rule has one source for each number', () => {
  it('"too quiet" is the dsp crate\'s QUIET_DBFS', () => {
    expect(RECORDING_RULE.quietDbfs).toBe(
      readDspThresholds(resolve(process.cwd(), '../')).quietDbfs,
    );
  });
  it("the noise and band copy names the rule's limits", () => {
    expect(CHECK_COPY.noise.effect).toBe(
      'Below 20 dB, breathiness and resonance are not compared. Below 11 dB the take is not saved. Pitch still counts, unless someone else was talking.',
    );
    expect(CHECK_COPY.noise.effect).toContain(
      `${RECORDING_RULE.measureSnrDb} dB`,
    );
    expect(CHECK_COPY.noise.effect).toContain(
      `${RECORDING_RULE.fatalSnrDb} dB`,
    );
    expect(CHECK_COPY.bandlimit.effect).toBe(
      'Below 5 kHz, resonance and weight are not compared. Pitch may be off too.',
    );
  });
});

describe('a recording with its high sounds cut off', () => {
  const PITCH_COUNTS = /still counts?|pitch[^.]*\bcounts?\b/i;
  const findings = [
    ...Object.keys(CHECK_COPY)
      .filter((id) => id !== 'bandlimit')
      .map((id) => f(id, 'suspect')),
    f('bandlimit', 'suspect', 4000),
  ];
  const settings = () =>
    settingsFlag({ noiseSuppression: false }, { noiseSuppression: true });
  const passage = mkSession('s', '2026-01-01T00:00:00Z').result.passage;
  const text = (flags: { title: string; fix: string; effect: string }[]) =>
    flags.map((x) => `${x.title} ${x.fix} ${x.effect}`).join('\n');

  it('has no text that says pitch counts', () => {
    const fresh = findingsToFlags(findings, settings());
    expect(fresh.length).toBeGreaterThan(8);
    const read = assessPassage(
      { ...passage, wordsAt: [], vowelTokens: 1, wordsFound: 1 },
      { ...mkSession('s', '2026-01-01T00:00:00Z').result.checks, findings },
    );
    // a result saved with the wording of an uncut recording is worded again when shown
    const saved = Object.entries(CHECK_COPY).map(([id, c]) => ({
      id,
      level: 'problem' as const,
      title: c.title,
      fix: c.fix,
      effect: c.effect,
    }));
    for (const flags of [fresh, read, flagsNow(saved, findings)]) {
      expect(text(flags)).not.toMatch(PITCH_COUNTS);
      expect(text(flags)).toContain('Pitch may be off too.');
    }
    expect(Object.values(INCONCLUSIVE_COPY).join()).not.toMatch(PITCH_COUNTS);
    expect(Object.values(REASON_TEXT).join()).not.toMatch(PITCH_COUNTS);
  });

  it('leaves the wording of an uncut recording as it was', () => {
    const uncut = findingsToFlags([f('noise', 'suspect')], settings());
    expect(text(uncut)).toContain(
      'Pitch still counts, unless someone else was talking.',
    );
    expect(text(uncut)).toContain('Pitch and resonance still count.');
  });
});
