// The map's voice panel (docs/design/mockups/map-measures-final.html): seven measurements, each a button that opens on
// its full picture, then "Heard as". 320, 390, 768 and 1280 px, light and dark, and 200 % text: nothing sideways or on
// top of each other, buttons large enough, keyboard, axe. MEASURE_SHOTS=<dir> also writes screenshots.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { openMap, start, voice } from './support/heardSeed';
import { overlaps } from './support/overlap';

async function sound(page: Page, panel: Locator, what: string) {
  expect(await overlaps(panel), `${what}: collisions`).toEqual([]);
  expect(
    await panel.evaluate((p) => p.scrollWidth - p.clientWidth),
    `${what}: sideways`,
  ).toBeLessThanOrEqual(0);
  const small = await panel
    .getByRole('button')
    .evaluateAll((all) =>
      all
        .map((b) => b.getBoundingClientRect())
        .filter((r) => r.width && Math.min(r.width, r.height) < 43.5),
    );
  expect(small, `${what}: small buttons`).toEqual([]);
  const axe = await new AxeBuilder({ page }).analyze();
  expect(
    axe.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`),
    what,
  ).toEqual([]);
}

/** Whether "Male" and "Female" over the first picture stand under each other. */
const folded = (panel: Locator) =>
  panel
    .locator('[aria-hidden="true"]:has(> span.male)')
    .first()
    .evaluate((d) => d.classList.contains('fold'));

async function shot(page: Page, name: string) {
  const dir = process.env.MEASURE_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

for (const [width, scheme, text] of [
  [320, 'light', 100],
  [320, 'dark', 100],
  [390, 'light', 100],
  [390, 'dark', 100],
  [768, 'light', 100],
  [768, 'dark', 100],
  [1280, 'light', 100],
  [1280, 'dark', 100],
  [320, 'light', 200],
  [390, 'light', 200],
  [1280, 'light', 200],
] as const)
  test(`voice panel at ${width} px, ${scheme}, ${text} % text`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width, height: width < 640 ? 780 : 900 });
    await start(page, 'on');
    await openMap(page, `?voice=${await voice(page, 'clear')}`);
    await page.evaluate(
      (size) => (document.documentElement.style.fontSize = `${size}%`),
      text,
    );
    const panel = page.getByTestId('inspector');
    const rows = panel.getByTestId('measure');
    const tag = `${width}-${scheme}-${text}`;
    const phone = width < 640;
    await expect(rows).toHaveCount(phone ? 2 : 7);
    if (text === 100) await expect.poll(() => folded(panel)).toBe(false);
    await shot(page, tag);
    await sound(page, panel, 'closed');
    if (phone) {
      const more = panel.getByRole('button', { name: 'More measurements' });
      await more.focus();
      await page.keyboard.press('Enter');
      await expect(rows).toHaveCount(7);
      await expect(
        panel.getByRole('button', { name: 'Fewer measurements' }),
      ).toHaveAttribute('aria-expanded', 'true');
      await shot(page, `${tag}-more`);
      await sound(page, panel, 'more measurements');
    }
    const pitch = panel.getByRole('button', { name: /^Pitch\s*:/ });
    await pitch.focus();
    await page.keyboard.press('Enter');
    await expect(pitch).toHaveAttribute('aria-expanded', 'true');
    await expect(
      panel.getByRole('img', { name: /^Typical female voice \d+ Hz/ }),
    ).toBeVisible();
    await expect(panel.getByRole('table')).toContainText(
      'Other recordings, usually',
    );
    await shot(page, `${tag}-open`);
    await sound(page, panel, 'Pitch open');
    // one row open at a time
    await panel.getByRole('button', { name: /^Resonance\s*:/ }).click();
    await expect(pitch).toHaveAttribute('aria-expanded', 'false');
    await expect(panel.getByRole('table')).toHaveCount(1);
    // the sheet scrolls to the end of what it holds
    const end = await panel.evaluate((p) => {
      p.scrollTo(0, p.scrollHeight);
      const ends = p.querySelector('[data-testid="heard-ends"]')!;
      return (
        ends.getBoundingClientRect().bottom - p.getBoundingClientRect().bottom
      );
    });
    expect(end).toBeLessThanOrEqual(0);
  });

for (const width of [390, 1280])
  test(`no recording, and labels off, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('./');
    await page.evaluate(() =>
      localStorage.setItem('vocalotl-perception', 'on'),
    );
    await openMap(page);
    const clip = await voice(page, 'clear');
    await openMap(page, `?voice=${clip}`);
    const panel = page.getByTestId('inspector');
    await expect(panel).toContainText('Make a recording to see yours here.');
    await expect(panel.locator('[data-who="you"]')).toHaveCount(0);
    await sound(page, panel, 'no recording');
    // labels off: one grey shape, no name of a gender
    await page.getByRole('button', { name: 'Gender labels' }).click();
    await expect(panel).toContainText('Comparison voice');
    await expect(panel.locator('span.male, span.female')).toHaveCount(0);
    await sound(page, panel, 'labels off');
  });
