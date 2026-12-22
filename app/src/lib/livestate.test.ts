import { describe, expect, it } from 'vitest';
import {
  gapOf,
  heard,
  NO_VOICE_FIRST_S,
  NO_VOICE_S,
  type LiveReading,
} from './livestate';
import { Classifier, reading } from './livepitch';
import { availableMeasures, MEASURES } from './livemeasures';

const r = (o: Partial<LiveReading>): LiveReading => ({
  hz: null,
  unsure: false,
  voiced: false,
  quietS: Infinity,
  ...o,
});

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
  it('a voice sounding from the start: no "No voice" before its first run is drawn; without a voice it comes at most 0.2 s after 1 s', () => {
    const c = new Classifier();
    const said: (string | null)[] = [];
    for (let k = 0; k < 300; k++) {
      c.push(190, 0.9, -20); // no pause, so no noise floor: the gate opens after GATE_FLOOR_WAIT_S and the first run shows 80 ms later
      said.push(
        gapOf(reading(c.frames), true, heard(c.frames.length, k / 100)),
      );
    }
    expect(said.filter((g) => g !== null)).toEqual([]);
    const q = new Classifier();
    let at = -1;
    for (let k = 0; k < 300 && at < 0; k++) {
      q.push(0, 0, -60);
      if (gapOf(reading(q.frames), true, heard(q.frames.length, k / 100)))
        at = q.frames.length / 100;
    }
    expect(at).toBeGreaterThanOrEqual(NO_VOICE_S);
    expect(at).toBeLessThanOrEqual(NO_VOICE_S + 0.2);
    expect(at).toBeCloseTo(NO_VOICE_FIRST_S, 5);
  });
  it('no frame at all (a microphone that delivers nothing): the wall clock counts', () => {
    expect(gapOf(reading([]), true, heard(0, 1.0))).toBeNull();
    expect(gapOf(reading([]), true, heard(0, 1.2))).toBe('silent');
  });
  it('noise, when the engine reports it, wins over silence', () => {
    expect(gapOf(r({ noise: true, quietS: 3 }), true, 5)).toBe('noise');
  });
  it('not listening: nothing', () => {
    expect(gapOf(r({ noise: true }), false, 5)).toBeNull();
  });
});

describe('measures', () => {
  it('pitch and breathiness are on; resonance and weight wait for their checks', () => {
    expect(availableMeasures()).toEqual(['pitch', 'breathiness']);
    expect(MEASURES.resonance.available || MEASURES.weight.available).toBe(
      false,
    );
  });
  it('a flag switches a measure on', () => {
    expect(
      availableMeasures({
        ...MEASURES,
        weight: { ...MEASURES.weight, available: true },
      }),
    ).toEqual(['pitch', 'weight', 'breathiness']);
  });
});
