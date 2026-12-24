import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/svelte';
import ClaimsHow from './ClaimsHow.svelte';

afterEach(cleanup);

describe('How we decide', () => {
  it('gives the false alarm rate as the bound the locked results print', () => {
    const { container } = render(ClaimsHow, { open: true });
    expect(container.textContent!.replace(/\s+/g, ' ')).toContain(
      'False alarms: under 1 in 20.',
    );
  });
});
