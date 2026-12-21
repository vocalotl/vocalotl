import { describe, expect, it } from 'vitest';
import { gapOf, NO_VOICE_S, type LiveReading } from './livestate';
import { availableMeasures, MEASURES } from './livemeasures';

const r = (o: Partial<LiveReading>): LiveReading => ({ hz: null, unsure: false, voiced: false, quietS: Infinity, ...o });

describe('what the meter says about the input', () => {
  it('voice: nothing', () => {
    expect(gapOf(r({ voiced: true, quietS: 0, hz: 190 }), true, 5)).toBeNull();
  });
  it('a pause between words is not "No voice"; a second of quiet is', () => {
    expect(gapOf(r({ quietS: 0.5 }), true, 5)).toBeNull();
    expect(gapOf(r({ quietS: NO_VOICE_S }), true, 5)).toBe('silent');
  });
  it('before any voice: after the first second listening', () => {
    expect(gapOf(r({}), true, 0.5)).toBeNull();
    expect(gapOf(r({}), true, 1.2)).toBe('silent');
  });
  it('noise, when the engine reports it, wins over silence', () => {
    expect(gapOf(r({ noise: true, quietS: 3 }), true, 5)).toBe('noise');
  });
  it('not listening: nothing', () => {
    expect(gapOf(r({ noise: true }), false, 5)).toBeNull();
  });
});

describe('measures', () => {
  it('only pitch is on; resonance, weight and breathiness wait for their checks', () => {
    expect(availableMeasures()).toEqual(['pitch']);
    expect(MEASURES.resonance.available || MEASURES.weight.available || MEASURES.breathiness.available).toBe(false);
  });
  it('a flag switches a measure on', () => {
    expect(availableMeasures({ ...MEASURES, weight: { ...MEASURES.weight, available: true } })).toEqual(['pitch', 'weight']);
  });
});
