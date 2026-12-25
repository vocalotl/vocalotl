// "How accurate is it?": the ways in, every link and Back, the old evidence address, accessibility, and the layout at
// phone to desktop widths, in both themes and with text at 200 %.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { seed } from './support/seed';

const PAGES: [string, string][] = [
  ['', 'How accurate is it?'],
  ['/heard-as', 'Heard as'],
  ['/pitch', 'Pitch'],
  ['/resonance', 'Resonance'],
  ['/weight-and-breathiness', 'Weight and breathiness'],
  ['/live', 'Live'],
  ['/references', 'References'],
];

const h1 = (page: Page) => page.locator('.acc h1');
const back = (page: Page) => page.locator('.acc .up a');
/** On page `path` under #/accuracy, titled `title`, with the focus on the title and at the top. */
async function at(page: Page, path: string, title: string) {
  await expect(page).toHaveURL(new RegExp(`#/accuracy${path}$`));
  await expect(h1(page)).toHaveText(title);
  await expect(h1(page)).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
}

test('from Settings to every page and back again', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByTestId('accuracy-link').click();
  await at(page, '', 'How accurate is it?');
  for (const [path, title] of PAGES.slice(1)) {
    await page.locator(`.acc a.ds-row[href="#/accuracy${path}"]`).click();
    await expect(h1(page)).toHaveText(title);
    await expect(back(page)).toHaveText('How accurate is it?');
    await back(page).click();
    await at(page, '', 'How accurate is it?');
    await expect(back(page)).toHaveText('Settings');
  }
  await back(page).click();
  await expect(page).toHaveURL(/#\/settings$/);
});

test('every source link opens References at its entry, and Back returns to the page', async ({ page }) => {
  for (const [path, title] of PAGES.slice(1, -1)) {
    await page.goto(`./#/accuracy${path}`);
    await expect(h1(page)).toHaveText(title);
    const links = page.locator('.acc a[href^="#/accuracy/references?ref="]');
    const hrefs = await links.evaluateAll((els) =>
      els.map((e) => e.getAttribute('href')!),
    );
    expect(hrefs.length, title).toBeGreaterThan(1);
    for (const href of hrefs) {
      await page.locator(`.acc a[href="${href}"]`).click();
      const entry = page.locator(`#ref-${href.split('ref=')[1]}`);
      await expect(entry).toBeFocused();
      await expect(entry).toBeInViewport();
      await expect(entry).toHaveClass(/here/);
      await expect(back(page)).toHaveText(title);
      await back(page).click();
      await at(page, path, title);
      // the way up still leads to the overview
      await expect(back(page)).toHaveText('How accurate is it?');
    }
  }
});

test('from How it works to Heard as and back, and from Heard as to How it works', async ({ page }) => {
  await page.goto('./#/perception');
  await page.getByTestId('perception-accuracy-link').click();
  await at(page, '/heard-as', 'Heard as');
  await expect(back(page)).toHaveText('How it works');
  await page.locator('.acc a[href="#/accuracy/references?ref=ears"]').click();
  await back(page).click();
  await expect(back(page)).toHaveText('How it works');
  await back(page).click();
  await expect(page).toHaveURL(/#\/perception$/);
  await page.goto('./#/accuracy/heard-as');
  await page.getByRole('link', { name: 'How the estimate works' }).click();
  await expect(
    page.getByRole('heading', { name: 'How it works' }),
  ).toBeVisible();
});

test('from the foot of a result, and Back returns to it', async ({ page }) => {
  await seed(page);
  await page.goto('./#/session/f');
  await page.locator('summary', { hasText: 'How this is measured' }).click();
  await page
    .getByTestId('how-measured')
    .getByRole('link', { name: 'How accurate is it?' })
    .click();
  await at(page, '', 'How accurate is it?');
  await expect(back(page)).toHaveText('Result');
  await page.locator('.acc a.ds-row[href="#/accuracy/pitch"]').click();
  await back(page).click();
  await back(page).click();
  await expect(page).toHaveURL(/#\/session\/f$/);
});

test('the old evidence address opens Heard as, in place of itself', async ({ page }) => {
  await page.goto('./#/settings');
  await page.goto('./#/perception/evidence');
  await expect(page).toHaveURL(/#\/accuracy\/heard-as$/);
  await expect(h1(page)).toHaveText('Heard as');
  await page.goBack();
  await expect(page).toHaveURL(/#\/settings$/);
  // also on a first load
  await page.goto('about:blank');
  await page.goto('./#/perception/evidence');
  await expect(page).toHaveURL(/#\/accuracy\/heard-as$/);
  await expect(h1(page)).toHaveText('Heard as');
});

for (const scheme of ['light', 'dark'] as const)
  for (const width of [320, 390, 768, 1280])
    test(`${width} px, ${scheme}: no sideways scroll, also with text at 200 %, targets of 44 px, and axe passes`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height: 800 });
      for (const [path, title] of PAGES) {
        await page.goto(`./#/accuracy${path}`);
        await expect(h1(page)).toHaveText(title);
        const over = () =>
          page.evaluate(() => ({
            page: document.documentElement.scrollWidth - innerWidth,
            // and nothing inside the page sticks out of it
            out: Array.from(document.querySelectorAll('.acc *:not(.sr-only)'))
              .filter((e) => {
                const r = e.getBoundingClientRect();
                return r.width > 1 && (r.right > innerWidth + 1 || r.left < -1);
              })
              .map((e) => `${e.tagName} ${e.textContent!.slice(0, 30)}`),
          }));
        expect(await over(), title).toEqual({ page: 0, out: [] });
        const small = await page.locator('.acc a').evaluateAll((els) =>
          els
            .map((e) => e.getBoundingClientRect())
            .filter((r) => r.height < 43.5 || r.width < 43.5)
            .map((r) => `${r.width}x${r.height}`),
        );
        expect(small, title).toEqual([]);
        const axe = await new AxeBuilder({ page }).analyze();
        expect(
          axe.violations.map((v) => `${v.id}: ${v.nodes[0].target}`),
          title,
        ).toEqual([]);
        await page.evaluate(
          () => (document.documentElement.style.fontSize = '200%'),
        );
        expect(await over(), `${title} at 200 %`).toEqual({ page: 0, out: [] });
        await page.evaluate(
          () => (document.documentElement.style.fontSize = ''),
        );
      }
    });

test('only what can be clicked changes under the pointer', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const [path] of PAGES) {
    await page.goto(`./#/accuracy${path}`);
    await expect(h1(page)).toBeVisible();
    // every card, row and line of text that is not a link and holds none that fills it
    const still = page.locator(
      '.acc section.card, .acc section.card li, .acc h2, .acc p, .acc dl > div',
    );
    const look = (i: number) =>
      still.nth(i).evaluate((e) => {
        const s = getComputedStyle(e);
        return [
          s.backgroundColor,
          s.boxShadow,
          s.transform,
          s.borderColor,
          s.cursor,
        ].join();
      });
    for (let i = 0; i < (await still.count()); i++) {
      const before = await look(i);
      await still.nth(i).hover({ position: { x: 2, y: 2 }, force: true });
      await page.waitForTimeout(250);
      // a list row is its link: the pointer is then on the link
      const onLink = await still
        .nth(i)
        .evaluate((e) => !!e.querySelector(':scope > a.ds-row'));
      if (!onLink) expect(await look(i), `${path} ${i}`).toBe(before);
    }
  }
});

test('an unknown page or entry still shows a page with its title in focus', async ({ page }) => {
  for (const hash of ['constructor', '__proto__', 'toString']) {
    await page.goto(`./#/accuracy/${hash}`);
    await expect(h1(page)).toHaveText('How accurate is it?');
  }
  await page.goto('./#/accuracy/references?ref=unknown');
  await expect(h1(page)).toBeFocused();
});

test('opened from the Map, Back says Map', async ({ page }) => {
  await page.goto('./#/map');
  await expect(page.locator('main h1, main h2').first()).toBeVisible();
  await page.evaluate(() => (location.hash = '#/accuracy'));
  await expect(back(page)).toHaveText('Map');
});

test('on a wide screen the cards are as wide as the design draws them', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('./#/accuracy');
  const box = await page.locator('.acc .card').first().boundingBox();
  expect(Math.round(box!.width)).toBe(720);
});
