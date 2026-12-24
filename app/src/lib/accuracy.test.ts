import { describe, expect, it } from 'vitest';
import { accuracyHref, backOf, noteArrival, pageOf } from './accuracy';

describe('accuracy addresses', () => {
  it('an address that names no page is the overview', () => {
    for (const sub of ['constructor', '__proto__', 'toString', 'nothing'])
      expect(pageOf(`#/accuracy/${sub}`), sub).toBe('overview');
  });
  it('Back names the screen it goes to', () => {
    for (const [from, label] of [
      ['#/map', 'Map'],
      ['#/map?voice=x', 'Map'],
      ['#/progress', 'Progress'],
      ['#/live', 'Live'],
      ['#/session/a', 'Result'],
      ['#/', 'Result'],
    ]) {
      noteArrival(from, accuracyHref());
      expect(backOf('overview'), from).toEqual({ href: from, label });
    }
  });
});
