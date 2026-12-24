// What the screens say about each measurement, and that data/measures.json gives it. The texts were typed where they are
// shown before; only three changed: vowel spread needs 3 vowels (not 5), "s" is not left out for noise, and the one name is
// "Pitch variation". data/test_measures.py checks the definitions against the model's code and the studies.
import { describe, expect, it } from 'vitest';
import { PARTS, PART_IDS } from './goal';
import { MEASURES as LIVE } from './livemeasures';
import {
  CUE_IDS,
  fmtCue,
  MEASURES,
  MIN_VOICED_S,
  noiseFigure,
  noiseRel,
  noiseText,
  toDisplay,
  toModel,
} from './measures';
import { CUES } from './perception';

describe('every shown text', () => {
  it('cues: name, noise, why missing, which way it pulls', () => {
    expect(
      CUES.map((c) => [c.name, noiseText(c.id), c.missing, c.pull]),
    ).toEqual([
      ['Pitch', '3.8 st', 'Under 2 s of voiced speech.', 1],
      ['Upper pitch', '6.8 st', 'Under 2 s of voiced speech.', 1],
      ['Pitch variation', '2.6 st', 'Under 2 s of voiced speech.', 0],
      ['Resonance', '7.6 %', 'No usable range for the resonance.', 1],
      ['Vowel brightness', '0.11', 'Too few clear vowels.', 1],
      ['“s” brightness', '×/÷ 1.24', 'No clear “s” sounds.', 1],
      [
        'Vowel spread',
        '0.14',
        'Too few different vowels were clear (at least 3 are needed).',
        1,
      ],
    ]);
    expect(MIN_VOICED_S).toBe(2);
  });
  it('goal parts and Live measures', () => {
    expect(
      PART_IDS.map((id) => {
        const p = PARTS[id];
        return [p.name, p.help, p.unit, p.dec, p.k, p.icon];
      }),
    ).toEqual([
      ['Pitch', 'Middle of your speaking pitch', 'Hz', 0, 1, 'audio-lines'],
      ['Upper pitch', 'Your highest 10%', 'Hz', 0, 1, 'trending-up'],
      ['Pitch variation', 'How much it moves', 'st', 1, 1, 'activity'],
      ['Resonance', 'Higher is brighter', '%', 0, 100, 'waves'],
    ]);
    expect([LIVE.pitch.name, LIVE.resonance.name]).toEqual([
      'Pitch',
      'Resonance',
    ]);
  });
  it('values in their units', () => {
    expect(
      CUE_IDS.map((id) => fmtCue(id, id === 'f2n' ? -0.104 : 5.249)),
    ).toEqual(['5 Hz', '5 Hz', '5.2 st', '5 %', '−0.10', '5.2 kHz', '5.25']);
    expect(fmtCue('f2n', 0.06)).toBe('+0.06');
    for (const [id, v] of [
      ['f0_med', 180],
      ['ln_speak', 5200],
      ['vdisp', 0.4],
    ] as const)
      expect(toDisplay(id, toModel(id, v))).toBeCloseTo(
        id === 'ln_speak' ? v / 1000 : v,
        10,
      );
    expect(toDisplay('ln_s', toModel('ln_s', 1.07))).toBeCloseTo(107, 10);
  });
});

describe('noise limits', () => {
  it('pitch and resonance as relative changes, as registered', () => {
    expect(noiseRel('f0_med')).toBe(2 ** (3.8 / 12) - 1);
    expect(noiseRel('ln_s')).toBe(0.076);
  });
  it('are Experimental for the five that did not repeat', () => {
    expect(CUE_IDS.filter((id) => MEASURES[id].noise.experimental)).toEqual([
      'f0_p90',
      'f0_sd',
      'f2n',
      'ln_speak',
      'vdisp',
    ]);
  });
  it('vowel spread gives a figure only with the 5 vowels it was tested with', () => {
    expect(noiseFigure('vdisp', { vowelCategories: 5 })).toBe('0.14');
    expect(noiseFigure('vdisp', { vowelCategories: 4 })).toBeNull();
    expect(noiseFigure('vdisp', {})).toBeNull();
    expect(noiseFigure('vdisp')).toBe('0.14');
    expect(noiseFigure('f0_med', { vowelCategories: 0 })).toBe('3.8 st');
    expect(noiseFigure('ln_speak', { sTokens: 8 })).toBe('×/÷ 1.24');
    expect(noiseFigure('ln_speak', { sTokens: 7 })).toBeNull();
    expect(noiseFigure('ln_speak', {})).toBeNull();
    expect(noiseFigure('ln_speak')).toBe('×/÷ 1.24');
  });
});
