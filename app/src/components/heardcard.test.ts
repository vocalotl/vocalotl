import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import PerceptionCard from './PerceptionCard.svelte';
import { perception, setPerception } from '../lib/perceptionStore.svelte';
import { toDisplay } from '../lib/perception';
import type { Session } from '../lib/storage';

const root = resolve(process.cwd(), '..');
const json = (p: string) => JSON.parse(readFileSync(resolve(root, p), 'utf8'));
const model = json('bench/m3/m3_model.json');
const c = (
  json('app/src/lib/m3_parity.fixture.json').cases as {
    values: Record<string, number | null>;
    p_true: number;
    less_certain: boolean;
  }[]
).find(
  (x) =>
    !x.less_certain &&
    x.p_true > 0.45 &&
    x.p_true < 0.55 &&
    Object.values(x.values).every((v) => v !== null),
)!;
const v = c.values as Record<string, number>;
const scale = Math.exp(v.ln_s);
const session = {
  id: 's1',
  createdAt: '2026-12-01T10:00:00Z',
  result: {
    cues: {
      f0MedianHz: toDisplay('f0_med', v.f0_med),
      f0P90Hz: toDisplay('f0_p90', v.f0_p90),
      f0SdSt: v.f0_sd,
      f0VoicedSeconds: 25,
      scale,
      scaleCi: [scale * 0.98, scale * 1.02],
      f2NormMedian: v.f2n,
      sPeakHzMedian: Math.exp(v.ln_speak),
      vowelDispersion: v.vdisp,
    },
    checks: { findings: [] },
    passage: {},
    flags: [],
  },
} as unknown as Session;

beforeEach(() =>
  vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => model })),
);
afterEach(() => setPerception('ask'));
afterAll(() => vi.unstubAllGlobals());

describe('your own result card', () => {
  it('draws one bar with this take, headlined from the range, and says it to a screen reader', async () => {
    setPerception('on');
    render(PerceptionCard, { session, onnew: () => {} });
    const img = await waitFor(() => screen.getByRole('img', { name: /take/ }));
    expect(screen.getByTestId('perception-answer')).toHaveTextContent(
      'Ambiguous',
    );
    expect(img).toHaveAccessibleName(
      /^This take: (ambiguous|the \w+ side)\. Possible range: from the masculine side to the feminine side, \d+ % of the scale\.$/,
    );
    expect(screen.getAllByTestId('heard-bar')).toHaveLength(1);
    expect(screen.getByTestId('heard-take')).toBeInTheDocument();
    expect(screen.getByTestId('heard-ends')).toHaveTextContent(
      /Masculine\s+Ambiguous\s+Feminine/,
    );
    expect(screen.getByTestId('heard-key')).toHaveTextContent(
      /This take\s+Possible range/,
    );
    expect(screen.getByTestId('perception-card')).toHaveTextContent(
      'Not your gender.',
    );
    expect(screen.getByTestId('perception-card')).toHaveTextContent(
      'Experimental',
    );
  });
  it('hides everything, the map too, with "Hide for good" on the card menu', async () => {
    setPerception('on');
    render(PerceptionCard, { session, onnew: () => {} });
    await fireEvent.keyDown(
      screen.getByRole('button', { name: 'Perception estimate options' }),
      { key: 'Enter' },
    );
    await fireEvent.click(await screen.findByTestId('perception-menu-hide'));
    await fireEvent.click(
      await screen.findByRole('button', { name: 'Hide for good' }),
    );
    expect(perception.setting).toBe('off');
  });
  it('turns "Never" on the invitation into "Map only": no card, the map keeps the voices', async () => {
    setPerception('ask');
    render(PerceptionCard, { session, onnew: () => {} });
    await fireEvent.click(screen.getByRole('button', { name: 'Never' }));
    expect(perception.setting).toBe('map');
    expect(screen.queryByTestId('perception-invite')).toBeNull();
    expect(screen.queryByTestId('perception-card')).toBeNull();
  });
  for (const setting of ['map', 'off'] as const)
    it(`puts nothing on a result while the setting is "${setting}"`, () => {
      setPerception(setting);
      const { container } = render(PerceptionCard, {
        session,
        onnew: () => {},
      });
      expect(container.textContent?.trim()).toBe('');
      expect(container.querySelector('[aria-label]')).toBeNull();
    });
});
