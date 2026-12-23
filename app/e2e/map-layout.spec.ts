// Layout of the map (plot, list, sheet, inspector, chips) and the result card: nothing overlaps, clips or wraps a control,
// from 320 to 1920 px, light and dark. LAYOUT_SHOTS=<dir> also writes screenshots.
import { expect, test, type Locator, type Page } from '@playwright/test';
import { overlaps } from './support/overlap';
import { openMap, SESSION, start, voice } from './support/heardSeed';

test.use({ deviceScaleFactor: 2 });

const WIDTHS = [320, 360, 390, 768, 1280, 1920];
const HEIGHT: Record<number, number> = {
  320: 780,
  360: 780,
  390: 780,
  768: 1024,
  1280: 800,
  1920: 1080,
};
const soft = !!process.env.LAYOUT_SOFT; // screenshots of an unfixed build: report, do not stop

async function check(page: Page, name: string, roots: Locator[]) {
  const dir = process.env.LAYOUT_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
  const found: string[] = [];
  for (const r of roots) found.push(...(await overlaps(r, '.favstar'))); // favourites are drawn last by design
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  if (over > 0) found.push(`page scrolls sideways by ${over} px`);
  if (soft) found.forEach((f) => console.log(`${name}: ${f}`));
  else expect(found, name).toEqual([]);
}

/** How many lines of text an element takes. */
const lines = (l: Locator) =>
  l.evaluate((e) =>
    Math.round(
      e.getBoundingClientRect().height /
        parseFloat(getComputedStyle(e).lineHeight),
    ),
  );

for (const width of WIDTHS)
  for (const scheme of ['light', 'dark'] as const)
    test(`map and result card at ${width} px, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: HEIGHT[width] });
      const tag = `${width}-${scheme}`;
      await start(page, 'on');
      const ranged = await voice(page, 'clear');
      const less = await voice(page, 'less');
      const map = page.locator('.map');
      const inspector = page.getByTestId('inspector');

      await openMap(page);
      await check(page, `plot-${tag}`, [map]);

      // the zoomed plot with the voice selected: inspector or sheet, the densest the axis hints get
      await openMap(page, `?voice=${ranged}`);
      await expect(page.getByTestId('heard')).toBeVisible();
      await check(page, `inspector-${tag}`, [map, inspector]);
      const close = (await inspector
        .getByRole('button', { name: 'Close' })
        .boundingBox())!;
      const head = (await inspector
        .locator('.top .name, .top h2')
        .boundingBox())!;
      if (!soft) {
        expect(close.x, 'close is right of the title').toBeGreaterThan(
          head.x + head.width - 1,
        );
        expect(close.y, 'close is on the title row').toBeLessThan(
          head.y + head.height,
        );
        expect(close.y + close.height).toBeGreaterThan(head.y);
        const gaps = await page
          .getByRole('group', { name: 'Zoom' })
          .getByRole('button')
          .evaluateAll((b) =>
            b
              .slice(1)
              .map((e, i) =>
                Math.round(
                  e.getBoundingClientRect().left -
                    b[i].getBoundingClientRect().right,
                ),
              ),
          );
        expect(gaps, 'zoom buttons are 4 px apart').toEqual([4, 4, 4]);
      }
      if (width >= 640) {
        await page.getByTestId('heard').scrollIntoViewIfNeeded();
        await check(page, `inspector-heard-${tag}`, [inspector]);
      }

      await openMap(page, `?voice=${less}`);
      await expect(page.getByTestId('heard')).toContainText('Less certain');
      await check(page, `less-${tag}`, [map, inspector]);

      // a goal with a favourite: the widest legend, a star on the sheet, "Compared with your target"
      await page.evaluate(
        (clip) =>
          localStorage.setItem(
            'vocalotl-goal',
            JSON.stringify({
              v: 1,
              id: 'g1',
              name: 'A goal with a rather long name for the chips and legend',
              start: 'mix',
              baseId: null,
              obj: {
                f0: { o: 'target', lo: 175, hi: 215 },
                p90: { o: 'ignore' },
                var: { o: 'keep' },
                sc: { o: 'target', lo: 1.05, hi: 1.15 },
              },
              favs: [clip],
              updatedAt: 1,
            }),
          ),
        ranged,
      );
      await openMap(page, `?voice=${ranged}`);
      await expect(inspector.getByTestId('inspector-fav')).toBeVisible();
      await check(page, `goal-${tag}`, [map, inspector]);
      // the star shares the title row with the close button
      const star = (await inspector
        .getByTestId('inspector-fav')
        .boundingBox())!;
      const x = (await inspector
        .getByRole('button', { name: 'Close' })
        .boundingBox())!;
      if (!soft)
        expect(
          Math.abs(star.y - x.y),
          'star and close on one row',
        ).toBeLessThan(2);

      await openMap(page);
      await page.getByRole('button', { name: 'Gender labels' }).click();
      await page.getByRole('button', { name: /Heard as ambiguous/ }).click();
      await check(page, `between-${tag}`, [map]);
      // label-free: the longest title the sheet and the panel have, with the star
      await openMap(page, `?voice=${ranged}`);
      await page
        .getByRole('button', { name: 'Gender labels' })
        .dispatchEvent('click'); // at 768 px the panel lies over the chips
      await expect(inspector).toContainText('Comparison voice');
      await check(page, `unlabelled-${tag}`, [map, inspector]);
      await inspector.getByRole('button', { name: 'Close' }).click();

      await page.getByRole('button', { name: 'List', exact: true }).click();
      await expect(page.getByTestId('map-list')).toBeVisible();
      await check(page, `list-${tag}`, [map]);

      await page.goto(`./#/session/${SESSION.id}`);
      const card = page.getByTestId('perception-card');
      await expect(card.getByTestId('heard-range')).toBeVisible();
      await card.scrollIntoViewIfNeeded();
      const dir = process.env.LAYOUT_SHOTS;
      if (dir) await card.screenshot({ path: `${dir}/card-${tag}.png` });
      await check(page, `session-${tag}`, [card]);
      if (!soft)
        expect(
          await lines(card.getByRole('heading', { name: 'Heard as' })),
          '"Heard as" on one line',
        ).toBe(1);
    });

test('a disabled map button does not answer the pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await start(page, 'on');
  await openMap(page);
  const reset = page.getByRole('button', { name: 'Reset view' });
  await expect(reset).toBeDisabled();
  const look = () =>
    reset.evaluate((e) => [
      getComputedStyle(e).backgroundColor,
      getComputedStyle(e).color,
      getComputedStyle(e).cursor,
    ]);
  const still = await look();
  expect(still[2]).toBe('default');
  await reset.hover({ force: true });
  await page.waitForTimeout(400); // past the colour transition
  expect(await look()).toEqual(still);
});
