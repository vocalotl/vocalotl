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
    .filter({ visible: true })
    .first()
    .evaluate((d) => d.classList.contains('fold'));

const what = (width: number, text: number) => `${width} px, ${text} %`;

/** How many lines of text an element shows. */
const lines = (l: Locator) =>
  l.evaluate((el) => {
    const tops: number[] = [];
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects())
        if (!tops.some((t) => Math.abs(t - r.bottom) < 8)) tops.push(r.bottom);
    }
    return tops.length;
  });

/** The focus ring of the first row, the name in the title, and each row's value and picture. */
async function layout(panel: Locator, text: number, at: string) {
  const row = panel.getByTestId('measure').first().getByRole('button');
  await row.focus();
  // drawn inside the row, so it cannot lie over the heading above
  const ring = await row.evaluate((e) => {
    const s = getComputedStyle(e);
    return parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth);
  });
  expect(ring, `${at}: focus ring outside the row`).toBeLessThanOrEqual(0);
  const head = (await panel
    .getByRole('heading', { name: 'Measurements' })
    .boundingBox())!;
  expect((await row.boundingBox())!.y).toBeGreaterThanOrEqual(
    head.y + head.height,
  );
  await row.blur();

  // one line, with the mark beside it
  const name = panel.getByRole('heading', { level: 2 });
  expect(await lines(name), `${at}: title`).toBe(1);

  const faults = await panel.evaluate((p, large) => {
    const out: string[] = [];
    // the names over the shapes are whole, inside the panel
    const edges = p.getBoundingClientRect();
    for (const n of p.querySelectorAll('span.male, span.female')) {
      const r = n.getBoundingClientRect();
      if (r.width && (r.left < edges.left || r.right > edges.right))
        out.push(`"${n.textContent}" cut off`);
    }
    for (const b of p.querySelectorAll('[data-testid="measure"] > button')) {
      const value = b.querySelector('.value');
      const picture = b.querySelector('svg[width][height]:not([width="10"])');
      if (!value || !picture) continue;
      const words = b.querySelector('.name')!.getBoundingClientRect();
      const diff = value.querySelector('[data-testid="diff"]');
      const d = diff?.getBoundingClientRect();
      const v = value.getBoundingClientRect();
      // a difference on a second line starts where the value does
      if (d && d.top > v.top + v.height / 2 && Math.abs(d.left - v.left) > 1)
        out.push('difference indented');
      const g = picture.getBoundingClientRect();
      if (large) {
        if (g.top < v.bottom - 1) out.push('picture beside the value');
        if (g.width < b.getBoundingClientRect().width * 0.8)
          out.push(`picture ${g.width} px wide`);
      } else if (g.left < words.left + 1 || g.top > v.bottom)
        out.push('picture not beside the value');
    }
    return out;
  }, text === 200);
  expect(faults, at).toEqual([]);
}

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
    // "Male" and "Female" side by side over their shapes, at large text too
    await expect.poll(() => folded(panel)).toBe(false);
    await layout(panel, text, what(width, text));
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
    if (text === 200) {
      // the table is stacked: no cell breaks its words
      for (const cell of await panel.locator('tbody th, tbody td').all())
        expect(await lines(cell), await cell.innerText()).toBeLessThanOrEqual(
          1,
        );
    }
    await sound(page, panel, 'Pitch open');
    for (const name of await panel.getByText(/^(Male|Female) voices$/).all()) {
      const n = (await name.boundingBox())!;
      const p = (await panel.boundingBox())!;
      expect(n.x).toBeGreaterThanOrEqual(p.x);
      expect(n.x + n.width).toBeLessThanOrEqual(p.x + p.width);
    }
    // one row open at a time
    await panel.getByRole('button', { name: /^Resonance\s*:/ }).click();
    await expect(pitch).toHaveAttribute('aria-expanded', 'false');
    await expect(panel.getByRole('table')).toHaveCount(1);
    // the sheet scrolls to the end of what it holds, clear of the raised Record button and the bar
    if (phone) {
      const clear = await panel.evaluate((p) => {
        p.scrollTo(0, p.scrollHeight);
        const ends = p.querySelector('[data-testid="heard-ends"]')!;
        const under = [
          ...document.querySelectorAll('.tabbar, [data-testid="nav-record"] *'),
        ]
          .map((e) => e.getBoundingClientRect())
          .filter((r) => r.height);
        return (
          Math.min(
            p.getBoundingClientRect().bottom,
            ...under.map((r) => r.top),
          ) - ends.getBoundingClientRect().bottom
        );
      });
      expect(clear).toBeGreaterThanOrEqual(0);
      await shot(page, `${tag}-end`);
    }
  });

test('"Near this voice" writes pitch and resonance as the panel does', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await start(page, 'on');
  await openMap(page, `?voice=${await voice(page, 'clear')}`);
  const near = page.getByRole('region', { name: 'Near this voice' });
  for (const row of await near.getByRole('listitem').all())
    await expect(row).toHaveText(/^\s*\d+ Hz · \d+ %\s*$/);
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
