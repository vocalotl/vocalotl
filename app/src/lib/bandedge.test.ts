// A band-limit finding is a problem only below 5 kHz; 5 kHz and above shows nothing
// (docs/design/bad-recordings.md, "Band limit"). Flags, tiles and the sound check share `shownStatus`.
import { describe, expect, it } from 'vitest';
import type { Finding } from './dsp';
import {
  assessRecording,
  findingsToFlags,
  shownStatus,
  BAND_PASS_HZ,
} from './quality';
import { checkTiles } from './sessionview';
import { mkSession } from './testkit';

const band = (hz: number): Finding => ({
  id: 'bandlimit',
  status: 'suspect',
  value: hz,
  detail: '',
});

describe('band edge', () => {
  it.each([
    [4900, true],
    [5000, false],
    [7900, false],
    [8000, false],
    [11000, false],
  ])('edge %i Hz: problem flag %s', (hz, problem) => {
    const flags = findingsToFlags([band(hz)]);
    expect(
      flags.some((f) => f.id === 'bandlimit' && f.level === 'problem'),
    ).toBe(problem);
    expect(shownStatus(band(hz))).toBe(problem ? 'suspect' : 'pass');
    const s = mkSession('x', new Date().toISOString());
    s.result.checks = {
      peak_db: -18,
      clip_frac: 0,
      snr_db: 30,
      findings: [band(hz)],
    } as never;
    const tile = checkTiles(s.result).find((t) => t.id === 'band')!;
    expect(tile).toMatchObject(
      problem
        ? { status: 'warn', value: 'missing' }
        : { status: 'ok', value: 'present' },
    );
    // the Home and session counts are flags of level problem
    expect(flags.filter((f) => f.level === 'problem')).toHaveLength(
      problem ? 1 : 0,
    );
  });

  it('the recording rule: under 5 kHz leaves resonance and weight out, 5 kHz and above nothing', () => {
    const run = (hz: number) =>
      assessRecording({
        checks: { findings: [band(hz)] },
        passage: null,
      } as never).quality;
    expect(run(4900).excluded).toEqual({ scale: 'band', weight: 'band' });
    expect(run(5000)).toEqual({ excluded: {}, notes: [] });
    expect(run(7900)).toEqual({ excluded: {}, notes: [] });
    expect(run(8000)).toEqual({ excluded: {}, notes: [] });
    expect(run(BAND_PASS_HZ)).toEqual({ excluded: {}, notes: [] });
    expect(run(11000)).toEqual({ excluded: {}, notes: [] });
  });
});
