// The "Heard as" scale draws its ambiguous zone and its ends from the same limits its words use (lib/heard.ts).
import { render } from '@testing-library/svelte';
import { expect, it, vi } from 'vitest';

vi.mock('../lib/heard', async (actual) => ({
  ...(await actual<typeof import('../lib/heard')>()),
  SCALE_END: 2,
  AMBIGUOUS: 0.5,
}));

it('takes the zone and the ends of the scale from lib/heard.ts', async () => {
  const { default: HeardRange } = await import('./HeardRange.svelte');
  const { container } = render(HeardRange, {
    lanes: [],
  });
  const width = Number(container.querySelector('svg')!.getAttribute('width'));
  const zone = container.querySelector('.ambiguous')!;
  expect(Number(zone.getAttribute('x'))).toBeCloseTo((1.5 / 4) * width, 1);
  expect(Number(zone.getAttribute('width'))).toBeCloseTo((1 / 4) * width, 1);
});
