// The one decision on what your recording is good for, "Heard as" (docs/architecture.md, "Decided" 1): every row of the
// table and its limits, what the estimate then is, and damaged saved sessions.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { range_factors } from '../../../data/app/constants.json';
import type { Finding } from './dsp';
import type { M3Model } from './m3';
import { perceptionView } from './perception';
import { heardUse } from './quality';
import {
  countDamaged,
  db,
  deleteAllAudio,
  listSessions,
  resetDb,
  saveSession,
} from './storage';
import { ownedSummary } from './reset';
import { mkSession } from './testkit';
import { panelRows, yourValues } from './voicePanel';
import { parseVoices } from './reference';

const band = (value: number | null, status: Finding['status'] = 'suspect') => ({
  findings: [{ id: 'bandlimit', status, value, detail: '' }],
});
const take = (
  snrDb: number | null = 30,
  vowelTokens = 50,
  checks: { findings: Finding[] } = { findings: [] },
) => ({ checks, cues: { f0MedianHz: 150 }, passage: { snrDb, vowelTokens } });
const use = (...a: Parameters<typeof take>) => {
  const u = heardUse(take(...a));
  return u.none ?? `${u.leftOut.join()}x${u.factor}`;
};
const F = range_factors.heard;
const good = `x${F.good}`;
const narrow = `ln_speakx${F.band_5_to_7_khz}`;
const noisy = `x${F.noise_15_to_20_db}`;
const few = `x${F.vowels_10_to_19}`;

describe('what Heard as may use of your recording', () => {
  it('band end: under 5 kHz none, 5 to under 7 kHz without "s", from 7 kHz all seven', () => {
    expect(use(30, 50, band(4999))).toBe('band');
    expect(use(30, 50, band(5000))).toBe(narrow);
    expect(use(30, 50, band(6999))).toBe(narrow);
    expect(use(30, 50, band(7000))).toBe(good);
  });
  it('a band that could not be checked is all seven; one a low sample rate caps is narrow', () => {
    expect(use(30, 50, band(null, 'inconclusive'))).toBe(good);
    expect(use(30, 50, band(NaN, 'inconclusive'))).toBe(good);
    expect(use(30, 50, band(6000, 'inconclusive'))).toBe(narrow);
    expect(use(30, 50, band(4000, 'pass'))).toBe(good);
  });
  it('noise: under 15 dB none, 15 to under 20 dB a wider range, from 20 dB good', () => {
    expect(use(14.99)).toBe('noise');
    expect(use(15)).toBe(noisy);
    expect(use(19.99)).toBe(noisy);
    expect(use(20)).toBe(good);
    expect(use(null)).toBe(good);
    expect(use(NaN)).toBe(good);
  });
  it('says when too few vowels is a reason, alone or with another', () => {
    const short = (...a: Parameters<typeof take>) =>
      heardUse(take(...a)).vowelsShort;
    expect(short(30, 9)).toBe(true);
    expect(short(30, 10)).toBe(false);
    expect(short(19, 19)).toBe(true);
    expect(short(19, 20)).toBe(false);
    expect(short(30, 19, band(6000))).toBe(true);
    expect(short(14, 50)).toBe(false);
    expect(short(14, 15)).toBe(true);
    expect(short(14, 9)).toBe(true);
  });
  it('vowels: under 10 none, 10 to 19 a wider range, from 20 good', () => {
    expect(use(30, 9)).toBe('vowels');
    expect(use(30, 10)).toBe(few);
    expect(use(30, 19)).toBe(few);
    expect(use(30, 20)).toBe(good);
  });
  it('two shortcomings give none: noise named before vowels', () => {
    expect(use(15, 19)).toBe('noise');
    expect(use(19, 10)).toBe('noise');
    expect(use(19, 50, band(6000))).toBe('noise');
    expect(use(19, 50, band(7000))).toBe(noisy);
    expect(use(30, 19, band(6000))).toBe('vowels');
    expect(use(12, 5)).toBe('noise');
    // the fault that rules it out by itself is named
    expect(use(17, 9)).toBe('vowels');
    expect(use(17, 9, band(6000))).toBe('vowels');
    expect(use(14, 15)).toBe('noise');
    expect(use(12, 5, band(3000))).toBe('band');
  });
});

const model = JSON.parse(
  readFileSync(resolve(process.cwd(), '../bench/m3/m3_model.json'), 'utf8'),
) as M3Model;
/** A recording with all seven measurements, from a voice the model knows well. */
const result = () => {
  const r = mkSession('a', '2026-12-24T00:00:00Z', {
    f0MedianHz: 165,
    f0P90Hz: 205,
    f0SdSt: 2.6,
    scale: 0.99,
    scaleCi: [0.97, 1.01],
    f2NormMedian: 0,
    sPeakHzMedian: 5500,
    vowelDispersion: 0.3,
    vowelCategories: 8,
  }).result;
  return r;
};
const estimate = (change: (r: ReturnType<typeof result>) => void) => {
  const r = result();
  change(r);
  const v = perceptionView(model, r);
  if (v.kind !== 'estimate') throw new Error(v.kind);
  return v;
};
const width = (v: ReturnType<typeof estimate>) => v.heard.hi - v.heard.lo;
const spread = (v: ReturnType<typeof estimate>) =>
  v.cues.find((c) => c.meta.id === 'ln_speak')!.missing;

describe('the estimate of a poorer recording', () => {
  const clean = estimate(() => {});
  it('noise and few vowels keep the position and widen the range, not by stretching it', () => {
    for (const [change, factor] of [
      [(r) => (r.passage.snrDb = 17), F.noise_15_to_20_db],
      [(r) => (r.passage.vowelTokens = 12), F.vowels_10_to_19],
    ] as [Parameters<typeof estimate>[0], number][]) {
      const v = estimate(change);
      expect(v.heard.at).toBe(clean.heard.at);
      expect(width(v)).toBeGreaterThan(width(clean));
      expect(width(v)).not.toBeCloseTo(width(clean) * factor, 6);
    }
  });
  it('a band end from 5 to 7 kHz leaves the "s" out: the same as a recording that has none', () => {
    const cut = estimate((r) => (r.checks = { ...r.checks, ...band(6000) }));
    expect(spread(cut)).toBe(true);
    expect(spread(clean)).toBe(false);
    const without = estimate((r) => (r.cues.sPeakHzMedian = null));
    expect(cut.heard.at).toBe(without.heard.at);
  });
  it('is none where the rule says so', () => {
    for (const [change, kind] of [
      [(r) => (r.passage.snrDb = 14), 'noise'],
      [(r) => (r.passage.vowelTokens = 9), 'vowels'],
    ] as [Parameters<typeof estimate>[0], string][]) {
      const r = result();
      change(r);
      expect(perceptionView(model, r).kind).toBe(kind);
    }
  });
  it('is none, as for too little speech, when the pitch could not be measured', () => {
    const r = result();
    r.cues.f0MedianHz = NaN;
    r.cues.f0P90Hz = NaN;
    r.cues.f0SdSt = NaN;
    expect(heardUse(r).none).toBe('short');
    expect(perceptionView(model, r).kind).toBe('short');
  });
  it('says why the "s" is left out, on the cue and on the map panel', () => {
    const cut = estimate((r) => (r.checks = { ...r.checks, ...band(6000) }));
    expect(cut.cues.filter((c) => c.leftOut).map((c) => c.meta.id)).toEqual([
      'ln_speak',
    ]);
    const r = result();
    r.checks = { ...r.checks, ...band(6000) };
    const ref = parseVoices(
      JSON.parse(
        readFileSync(resolve(process.cwd(), '../data/app/voices.json'), 'utf8'),
      ),
    );
    const row = panelRows(ref, 0, yourValues(r)).find(
      (x) => x.id === 'ln_speak',
    )!;
    expect(row.takes[1].value).toBe(
      'Left out: this microphone cuts high sounds.',
    );
  });
  it('the map panel leaves out the same "s"', () => {
    const r = result();
    r.checks = { ...r.checks, ...band(6000) };
    const y = yourValues(r);
    expect([y.rejected, y.values.ln_speak]).toEqual([['ln_speak'], null]);
  });
});

describe('a damaged saved session', () => {
  beforeEach(async () => {
    resetDb();
    await deleteAllAudio();
    await (await db()).clear('sessions');
  });
  it('is not listed, not wiped, and counted, so that it can be deleted', async () => {
    const old = mkSession('old', '2026-12-01T00:00:00Z');
    delete (old.result as Partial<typeof old.result>).quality;
    await saveSession(old);
    await saveSession(mkSession('new', '2026-12-24T00:00:00Z'));
    expect((await listSessions()).map((s) => s.id)).toEqual(['new']);
    expect(await countDamaged()).toBe(1);
    expect((await ownedSummary()).sessions).toBe(2);
    expect(await (await db()).count('sessions')).toBe(2);
  });
});
