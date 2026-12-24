// The latest recording's resonance is rejected (a cut band, or noise): the number is still printed on its own page and in
// lists, its own page, Home and Progress show it hollow, marked "Not compared", and no screen places it on a map or picks
// voices by it (docs/design/bad-recordings.md). An earlier clean session is there to compare with.
// HEARD_SHOTS=<dir> also writes screenshots.
import { expect, test, type Page } from '@playwright/test';
import { openMap, SESSION, start } from './support/heardSeed';
import { goalOf, setGoal } from './support/seed';

const EARLIER = {
  ...SESSION,
  id: 'earlier',
  createdAt: '2026-12-10T10:00:00Z',
};
const rejected = (why: 'band' | 'noise') => ({
  ...SESSION,
  result: {
    ...SESSION.result,
    checks: {
      ...SESSION.result.checks,
      findings:
        why === 'band'
          ? [{ id: 'bandlimit', status: 'suspect', value: 3900, detail: '' }]
          : [],
    },
    quality: { excluded: { scale: why }, notes: [] },
  },
});
const GOAL = {
  ...goalOf('mix', {
    f0: { o: 'raise' },
    p90: { o: 'ignore' },
    var: { o: 'ignore' },
    sc: { o: 'raise' },
  }),
  baseId: 'earlier',
};

async function seed(page: Page, why: 'band' | 'noise') {
  await start(page, 'on', EARLIER);
  await start(page, 'on', rejected(why));
}
async function shot(page: Page, name: string) {
  const dir = process.env.HEARD_SHOTS;
  if (dir)
    await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

for (const [why, said] of [
  ['band', 'No high sounds'],
  ['noise', 'Too noisy'],
] as const)
  test.describe(`resonance rejected: ${said}`, () => {
    test('session page: the number, and nothing placed, ranked or drawn by it', async ({ page }) => {
      await seed(page, why);
      await page.goto('about:blank');
      await page.goto(`./#/session/${SESSION.id}`);
      const card = page.getByTestId('resonance');
      await expect(card).toContainText(`Not compared · ${said}`);
      // the approved caveat design: the strip, with a hollow marker and a dashed range
      await expect(card.getByTestId('you-hollow')).toHaveCount(1);
      await expect(card.getByTestId('you-mark')).toHaveCount(0);
      await expect(card.getByTestId('you-range')).toHaveAttribute(
        'stroke-dasharray',
        '4 3',
      );
      await expect(card.locator('.verdict')).toHaveCount(0);
      await expect(
        page.getByTestId('pitch').getByTestId('dist-strip'),
      ).toHaveCount(1);
      await expect(page.getByTestId('not-placed')).toHaveText(
        `${said}, so you are not on the map.`,
      );
      await expect(page.getByTestId('you-region')).toHaveCount(0);
      await page.getByTestId('near-voices').locator('summary').click();
      await expect(page.getByTestId('near-by-pitch')).toHaveText(
        `${said}: near you by pitch only.`,
      );
      await shot(page, `rejected-session-${why}`);

      // Home without a goal: the same hollow marker on the card's strip
      await page.goto('./#/');
      const latest = page.getByTestId('home-resonance-excluded');
      await expect(latest).toContainText(`Not compared · ${said}`);
      await expect(latest.getByTestId('you-hollow')).toHaveCount(1);
      await shot(page, `rejected-latest-${why}`);
    });

    test('Home, Progress and the goal pages', async ({ page }) => {
      await seed(page, why);
      await setGoal(page, GOAL);
      await page.goto('./#/');
      const latest = page.getByTestId('home-resonance-excluded');
      await expect(latest).toContainText(`Not compared · ${said}`);
      // with a goal: the hollow marker alone, no start and no target
      await expect(latest.getByTestId('strip-hollow')).toHaveCount(1);
      await expect(latest.getByTestId('strip-start')).toHaveCount(0);
      await expect(latest.getByTestId('strip-band')).toHaveCount(0);
      await expect(page.getByTestId('strip-f0')).toHaveCount(1);
      const row = page.getByTestId('goal-row-sc');
      await expect(row).toContainText('Not compared');
      await expect(row).not.toContainText('→');
      await shot(page, `rejected-home-${why}`);

      await page.goto('./#/progress');
      await expect(page.getByTestId('pt-pitch')).toHaveCount(2);
      // shown, hollow, with its reason (the approved design), and no line to it
      await expect(page.getByTestId('pt-scale')).toHaveCount(2);
      await expect(page.getByTestId('hollow-scale')).toHaveCount(1);
      await expect(page.getByTestId('hollow-label-scale')).toHaveText(said);

      await page.goto('./#/goal/edit');
      const map = page.getByTestId('goal-map');
      await expect(map).toBeVisible();
      await expect(map.getByTestId('goal-map-you')).toHaveCount(0);
      await page.goto('./#/goal/compare');
      await expect(page.getByTestId('compare')).toBeVisible();
      await expect(page.getByTestId('goal-map-you')).toHaveCount(0);
    });

    test('Map: no You marker, no resonance differences, closest by pitch', async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await seed(page, why);
      await openMap(page);
      await expect(page.getByTestId('not-placed')).toHaveText(
        `${said}, so you are not on the map.`,
      );
      await expect(page.getByTestId('you-region')).toHaveCount(0);
      await expect(page.getByText('You (dashed line: 95% range)')).toHaveCount(
        0,
      );
      await shot(page, `rejected-map-plot-${why}`);
      await page.getByRole('button', { name: 'List', exact: true }).click();
      const list = page.getByTestId('map-list');
      await expect(list.getByRole('heading')).toHaveText('Closest to you');
      await expect(list).not.toContainText('pts');
      await expect(list).not.toContainText('Resonance vs you');
      await expect(page.getByTestId('list-you')).toContainText(/You\s+156 Hz/);
      await expect(page.getByTestId('list-you')).not.toContainText('Hz ·');
      // closest by pitch: the first row is within half a semitone of yours
      await expect(page.getByTestId('list-row').first()).toContainText(
        /[+−]?0\.[0-4] /,
      );
      await shot(page, `rejected-map-list-${why}`);
      await page
        .getByTestId('list-row')
        .first()
        .getByRole('button', { name: /on the map$/ })
        .click();
      const inspector = page.getByTestId('inspector');
      const row = (name: RegExp) => inspector.getByRole('button', { name });
      await expect(row(/^Pitch\s*:/)).toHaveAccessibleName(/than you|as you/);
      await expect(row(/^Resonance\s*:/)).not.toHaveAccessibleName(/ you/);
      await expect(
        row(/^Resonance\s*:/).locator('[data-who="you"]'),
      ).toHaveCount(0);
      await row(/^Resonance\s*:/).click();
      await expect(inspector.getByRole('row', { name: /^You/ })).toContainText(
        'Not compared',
      );
      await shot(page, `rejected-map-voice-${why}`);
    });
  });
