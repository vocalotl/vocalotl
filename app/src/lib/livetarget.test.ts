import { describe, expect, it } from 'vitest';
import { newGoal, setAim, withBand } from './goal';
import {
  axisFor,
  choiceName,
  defaultChoice,
  goalTarget,
  inRangeShare,
  PITCH_DOMAIN,
  PITCH_PRESETS,
  pitchStatus,
  resolvePitch,
  toneHz,
  type PitchTarget,
  type TargetChoice,
} from './livetarget';

describe('preset ranges', () => {
  it('are the middle 80% of each reference group, with Androgynous the gap between them', () => {
    expect(PITCH_PRESETS).toEqual({
      masc: [95, 145],
      andro: [145, 175],
      fem: [175, 230],
    });
    expect(PITCH_PRESETS.masc[1]).toBe(PITCH_PRESETS.andro[0]);
    expect(PITCH_PRESETS.andro[1]).toBe(PITCH_PRESETS.fem[0]);
  });
});

describe('the goal as a target', () => {
  it('a pitch band is a band', () => {
    const g = withBand(
      setAim(newGoal('custom'), 'f0', 'target'),
      'f0',
      180,
      220,
    );
    expect(goalTarget(g, 200)).toEqual({
      kind: 'band',
      lo: 180,
      hi: 220,
      preset: null,
    });
    expect(goalTarget(g, null)).toEqual({
      kind: 'band',
      lo: 180,
      hi: 220,
      preset: null,
    });
  });
  it('Raise and Lower stay directions from the start pitch, not a band', () => {
    expect(goalTarget(newGoal('higher'), 168.4)).toEqual({
      kind: 'above',
      start: 168,
    });
    expect(goalTarget(newGoal('lower'), 168.4)).toEqual({
      kind: 'below',
      start: 168,
    });
  });
  it('Keep is one semitone either side of the start', () => {
    expect(goalTarget(setAim(newGoal('custom'), 'f0', 'keep'), 200)).toEqual({
      kind: 'band',
      lo: 189,
      hi: 212,
      preset: null,
    });
  });
  it('Explore, an ignored pitch, no goal, or a direction with no start: none', () => {
    expect(goalTarget(newGoal('explore'), 200)).toBeNull();
    expect(goalTarget(newGoal('custom'), 200)).toBeNull();
    expect(goalTarget(null, 200)).toBeNull();
    expect(goalTarget(newGoal('higher'), null)).toBeNull();
  });
});

describe('the default target', () => {
  it('is the goal when it has a pitch part, else Feminine', () => {
    expect(defaultChoice(newGoal('higher'), 170)).toEqual({ kind: 'goal' });
    expect(defaultChoice(null, 170)).toEqual({ kind: 'preset', id: 'fem' });
    expect(defaultChoice(newGoal('explore'), 170)).toEqual({
      kind: 'preset',
      id: 'fem',
    });
    expect(defaultChoice(newGoal('higher'), null)).toEqual({
      kind: 'preset',
      id: 'fem',
    });
  });
  it('choosing a preset does not touch the goal', () => {
    const g = newGoal('higher');
    const before = JSON.stringify(g);
    resolvePitch({ kind: 'preset', id: 'masc' }, g, 170);
    expect(JSON.stringify(g)).toBe(before);
    expect(resolvePitch({ kind: 'goal' }, g, 170)).toEqual({
      kind: 'above',
      start: 170,
    });
  });
});

describe('resolving a choice', () => {
  const g = newGoal('higher');
  it('presets, none and the goal', () => {
    expect(resolvePitch({ kind: 'preset', id: 'andro' }, g, 170)).toEqual({
      kind: 'band',
      lo: 145,
      hi: 175,
      preset: 'andro',
    });
    expect(resolvePitch({ kind: 'none' }, g, 170)).toEqual({ kind: 'none' });
  });
  const custom = (
    aim: 'raise' | 'lower' | 'keep' | 'range' | 'off',
    lo = 165,
    hi = 200,
  ): TargetChoice => ({ kind: 'custom', pitch: { aim, lo, hi } });
  it('Custom: Range, Raise, Lower, Keep near my usual, Off', () => {
    expect(resolvePitch(custom('range'), null, null)).toEqual({
      kind: 'band',
      lo: 165,
      hi: 200,
      preset: null,
    });
    expect(resolvePitch(custom('range', 200, 180), null, null)).toEqual({
      kind: 'none',
    });
    expect(resolvePitch(custom('raise'), null, 170)).toEqual({
      kind: 'above',
      start: 170,
    });
    expect(resolvePitch(custom('lower'), null, 170)).toEqual({
      kind: 'below',
      start: 170,
    });
    expect(resolvePitch(custom('keep'), null, 200)).toEqual({
      kind: 'band',
      lo: 189,
      hi: 212,
      preset: null,
    });
    expect(resolvePitch(custom('keep'), null, null)).toEqual({ kind: 'none' });
    expect(resolvePitch(custom('off'), null, 170)).toEqual({ kind: 'none' });
  });
});

describe('status', () => {
  const band = resolvePitch({ kind: 'preset', id: 'fem' }, null, null);
  it('a band: in range, above, below; the edges are inside', () => {
    expect(pitchStatus(band, 200)).toBe('in');
    expect(pitchStatus(band, 175)).toBe('in');
    expect(pitchStatus(band, 230)).toBe('in');
    expect(pitchStatus(band, 231)).toBe('above');
    expect(pitchStatus(band, 174)).toBe('below');
  });
  it('judges the whole hertz that are shown', () => {
    expect(pitchStatus(band, 174.7)).toBe('in');
    expect(pitchStatus(band, 174.4)).toBe('below');
    expect(pitchStatus(band, 230.4)).toBe('in');
    expect(pitchStatus(band, 230.6)).toBe('above');
    expect(pitchStatus({ kind: 'above', start: 168 }, 168.3)).toBeNull();
  });
  it('a direction: above or below the start', () => {
    expect(pitchStatus({ kind: 'above', start: 168 }, 176)).toBe('abovestart');
    expect(pitchStatus({ kind: 'above', start: 168 }, 150)).toBe('belowstart');
    expect(pitchStatus({ kind: 'below', start: 168 }, 150)).toBe('belowstart');
    expect(pitchStatus({ kind: 'above', start: 168 }, 168)).toBeNull();
  });
  it('no reading or no target: no status', () => {
    expect(pitchStatus(band, null)).toBeNull();
    expect(pitchStatus({ kind: 'none' }, 200)).toBeNull();
  });
});

describe('share in range', () => {
  const band = resolvePitch({ kind: 'preset', id: 'fem' }, null, null);
  it('counts voiced readings only', () => {
    expect(inRangeShare(band, [180, 190, 100, 200])).toBe(0.75);
    expect(
      inRangeShare({ kind: 'above', start: 168 }, [170, 160, 200, 210]),
    ).toBe(0.75);
    expect(inRangeShare({ kind: 'below', start: 168 }, [170, 160])).toBe(0.5);
  });
  it('is null with nothing voiced or no target', () => {
    expect(inRangeShare(band, [])).toBeNull();
    expect(inRangeShare({ kind: 'none' }, [180])).toBeNull();
  });
});

describe('names and the tone', () => {
  it('the chip names the goal, the preset, Custom or No target', () => {
    const g = newGoal('higher');
    expect(choiceName({ kind: 'goal' }, g)).toBe(g.name);
    expect(choiceName({ kind: 'preset', id: 'andro' }, g)).toBe('Androgynous');
    expect(choiceName({ kind: 'none' }, g)).toBe('No target');
    expect(
      choiceName({ kind: 'custom', pitch: { aim: 'range', lo: 1, hi: 2 } }, g),
    ).toBe('Custom');
  });
  it('the tone is the geometric middle of a band, a step beyond the start for a direction', () => {
    expect(toneHz({ kind: 'band', lo: 170, hi: 230, preset: 'fem' })).toBe(198);
    expect(toneHz({ kind: 'above', start: 168 })).toBe(188);
    expect(toneHz({ kind: 'below', start: 168 })).toBe(150);
  });
});

describe('pill words', () => {
  it('are short; the screen reader gets the longer ones', async () => {
    const { PILL_TEXT, STATUS_TEXT } = await import('./livetarget');
    expect(PILL_TEXT).toEqual({
      in: 'In range',
      above: 'Above',
      below: 'Below',
      abovestart: 'Above start',
      belowstart: 'Below start',
    });
    expect(STATUS_TEXT.above).toBe('Above range');
  });
});

describe('axisFor', () => {
  const fem: PitchTarget = { kind: 'band', lo: 170, hi: 230, preset: 'fem' };
  it('is the usual axis for a usual voice', () => {
    const [lo, hi] = axisFor(fem, 190, [180, 200]);
    expect(lo).toBe(PITCH_DOMAIN[0]);
    expect(hi).toBeLessThan(265);
  });
  it('reaches below a bass voice, with a margin', () => {
    const [lo] = axisFor(fem, 75, [70, 80]);
    expect(lo).toBeLessThan(65);
  });
  it('reaches above a high voice and a high start for a glide', () => {
    const [, hi] = axisFor({ kind: 'above', start: 320 }, 320, null);
    expect(hi).toBeGreaterThan(400);
  });
  it('takes in a custom range outside the usual axis', () => {
    const [lo, hi] = axisFor(
      { kind: 'band', lo: 60, hi: 400, preset: null },
      null,
      null,
    );
    expect(lo).toBeLessThan(60);
    expect(hi).toBeGreaterThan(400);
  });
  it('ignores values that are not pitches', () => {
    expect(axisFor({ kind: 'none' }, NaN, [0, Infinity])).toEqual(PITCH_DOMAIN);
  });
});
