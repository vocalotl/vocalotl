// A microphone that cuts off high sounds: resonance is not compared, and no screen gives a Heard-as estimate. The result
// card, the Cues and evidence page and your own row on the Map all say so instead.
// HEARD_SHOTS=<dir> also writes screenshots.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openMap, SESSION, start } from './support/heardSeed';

const SENTENCE =
  'This microphone cuts off high sounds, so we can’t estimate this.';
const CUT = {
  ...SESSION,
  result: {
    ...SESSION.result,
    checks: {
      ...SESSION.result.checks,
      findings: [
        { id: 'bandlimit', status: 'suspect', value: 3900, detail: '' },
      ],
    },
    quality: { excluded: { scale: 'band', weight: 'band' }, notes: [] },
  },
};

async function sound(page: Page, what: string) {
  await page.waitForTimeout(450);
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(over, `${what}: horizontal overflow`).toBeLessThanOrEqual(0);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(
    axe.violations.map((x) => `${x.id}: ${x.nodes[0]?.target}`),
    what,
  ).toEqual([]);
}

async function shot(page: Page, name: string, on: string) {
  const dir = process.env.HEARD_SHOTS;
  if (!dir) return;
  await page.getByTestId(on).first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${dir}/${name}.png` });
}

for (const width of [320, 1280])
  for (const scheme of ['light', 'dark'] as const)
    test(`no estimate with a cut band at ${width} px, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: width === 1280 ? 800 : 780 });
      const tag = `${width}-${scheme}`;
      await start(page, 'on', CUT);

      // a fresh load, so the app reads the stored choice
      await page.goto('about:blank');
      await page.goto(`./#/session/${SESSION.id}`);
      const card = page.getByTestId('perception-card');
      await expect(card.getByTestId('perception-answer')).toHaveText(
        'No high sounds',
      );
      await expect(card).toContainText(SENTENCE);
      await expect(card.getByTestId('heard-range')).toHaveCount(0);
      await expect(card.getByTestId('perception-cue')).toHaveCount(0);
      await shot(page, `result-${tag}`, 'perception-card');
      await sound(page, `result ${tag}`);

      await page.goto(`./#/perception?session=${SESSION.id}`);
      const why = page.getByTestId('perception-band');
      await expect(why).toContainText(SENTENCE);
      await expect(page.getByTestId('heard-range')).toHaveCount(0);
      await shot(page, `why-${tag}`, 'perception-band');
      await sound(page, `why ${tag}`);

      await openMap(page);
      await page.getByRole('button', { name: 'List', exact: true }).click();
      const you = page.getByTestId('list-you');
      await expect(you.getByTestId('you-band')).toHaveText('No high sounds');
      await expect(you).toContainText(SENTENCE);
      await expect(you.getByTestId('heard-range')).toHaveCount(0);
      await shot(page, `map-${tag}`, 'list-you');
      await sound(page, `map ${tag}`);
    });
