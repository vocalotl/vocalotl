import { render, screen, waitFor } from '@testing-library/svelte';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import MapPage from './MapPage.svelte';
import { setPerception } from '../lib/perceptionStore.svelte';
import { perceptionView } from '../lib/perception';

// MapPage's own check, apart from the map's (mapheard.test.ts): unless the estimate is shown everywhere, yours is not even
// computed.
vi.mock('../lib/perception', async (original) => {
  const real = await original<typeof import('../lib/perception')>();
  return { ...real, perceptionView: vi.fn(real.perceptionView) };
});
vi.mock('../lib/storage', async (original) => ({
  ...(await original<typeof import('../lib/storage')>()),
  listSessions: async () => [
    {
      id: 's1',
      createdAt: '2026-12-01T10:00:00Z',
      result: {
        cues: {
          f0MedianHz: 180,
          f0MedianCi: [175, 185],
          scale: 1,
          scaleCi: [0.97, 1.03],
          f0VoicedSeconds: 25,
        },
        passage: { snrDb: 30, vowelTokens: 50 },
      },
    },
  ],
}));

const model = JSON.parse(
  readFileSync(resolve(process.cwd(), '..', 'bench/m3/m3_model.json'), 'utf8'),
);
const reference = {
  n: 2,
  f0: [200, 110],
  scale: [1.1, 0.9],
  lo: [],
  hi: [],
  label: ['F', 'M'],
  corpus: ['VCTK', 'VCTK'],
  clip: ['c0', 'c1'],
};

afterAll(() => {
  setPerception('ask');
  vi.unstubAllGlobals();
});

describe('your estimate on the Map page', () => {
  it('is computed only when shown everywhere, not before a choice or with "Map only"', async () => {
    const fetched = vi.fn(async () => ({ ok: true, json: async () => model }));
    vi.stubGlobal('fetch', fetched);
    setPerception('ask');
    render(MapPage, { reference });
    await waitFor(() =>
      expect(screen.getByRole('application')).toBeInTheDocument(),
    );
    await new Promise((r) => setTimeout(r, 50));
    for (const setting of ['map', 'off', 'ask'] as const) {
      setPerception(setting);
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(fetched).not.toHaveBeenCalled();
    expect(perceptionView).not.toHaveBeenCalled();
    setPerception('on'); // the same page, once chosen
    await waitFor(() => expect(perceptionView).toHaveBeenCalled());
  });
});
