// Heard-as as one range on one scale (docs/design/heard-range-2.md): inspector or sheet, list with your own row, "Heard as
// ambiguous", your own card and the How it works page; Settings' three choices; and nothing left once hidden. 320, 360,
// 390 and 1280 px, light and dark: no overflow, collision or wrapped word, keyboard reachable, axe.
// HEARD_SHOTS=<dir> also writes screenshots.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { openMap, SESSION, start, voice } from './support/heardSeed';
import { overlaps } from './support/overlap';

test.use({ deviceScaleFactor: 2 });

/** No result is worded as a "middle", and no project file is shown as a source. */
async function words(page: Page, what: string) {
  const text = await page.evaluate(() =>
    [
      document.body.innerText,
      ...[...document.querySelectorAll('[aria-label]')].map((e) =>
        e.getAttribute('aria-label'),
      ),
      ...[...document.querySelectorAll('.sr-only')].map((e) => e.textContent),
    ].join('\n'),
  );
  // ordinary uses: a cue's middle pitch or middle 90 %
  expect(
    text.replace(/middle (pitch|value|90 %|half)/gi, ''),
    `${what}: wording`,
  ).not.toMatch(/\bmiddle\b|in between|either way|could be either/i);
  expect(text, `${what}: file name`).not.toMatch(/\w\.(md|txt|jsonl?)\b/i);
}

async function sound(page: Page, what: string) {
  await words(page, what);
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

/** The range marks under `root` are whole and drawn where their numbers say; the words under them do not wrap or touch. */
async function scales(root: Locator, what: string) {
  const faults = await root.evaluate((root) => {
    const out: string[] = [];
    const marks = [...root.querySelectorAll('[data-testid="heard-range"]')];
    if (!marks.length) out.push('no scale');
    const outer = root.getBoundingClientRect();
    for (const m of marks) {
      const lanes = [...m.children].map((l) => l.getBoundingClientRect());
      for (const l of lanes) {
        // one scale: every lane starts and ends where the others do
        if (
          Math.abs(l.x - lanes[0].x) + Math.abs(l.width - lanes[0].width) >
          0.5
        )
          out.push('lanes on different scales');
        if (l.width < 80) out.push(`scale only ${l.width} px wide`);
        // an arrow head reaches 12 px past the lane
        if (l.x - 12 < outer.x - 0.5 || l.right + 12 > outer.right + 0.5)
          out.push('arrow or cap outside its box');
      }
      for (const lane of m.children) {
        const l = lane.getBoundingClientRect();
        const bar = lane.querySelector<HTMLElement>(
          '[data-testid="heard-bar"]',
        )!;
        const b = bar.getBoundingClientRect();
        const left = (parseFloat(bar.style.left) / 100) * l.width;
        const width = (parseFloat(bar.style.width) / 100) * l.width;
        if (Math.abs(b.x - l.x - left) > 1 || Math.abs(b.width - width) > 1)
          out.push('bar not where its range is');
        if (b.width < 2 || b.height < 6) out.push('bar too small to see');
      }
    }
    for (const ends of root.querySelectorAll('[data-testid="heard-ends"]')) {
      // the words themselves: the middle one may stand on a line of its own
      const words = [...ends.querySelectorAll('span')]
        .filter((w) => !w.querySelector('span'))
        .map((w) => w.getBoundingClientRect());
      const line = parseFloat(getComputedStyle(ends).fontSize) * 2;
      words.forEach((w, i) => {
        if (w.height > line) out.push('a word under the scale wraps');
        const touches = words.some(
          (o, j) =>
            j < i &&
            w.x < o.right + 4 &&
            o.x < w.right + 4 &&
            w.y < o.bottom &&
            o.y < w.bottom,
        );
        if (touches) out.push('words under the scale touch');
      });
    }
    return out;
  });
  expect(faults, what).toEqual([]);
  expect(await overlaps(root), `${what}: collisions`).toEqual([]);
}

async function shot(page: Page, name: string) {
  const dir = process.env.HEARD_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

for (const width of [320, 360, 390, 1280])
  for (const scheme of ['light', 'dark'] as const)
    test(`heard-as at ${width} px, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: width === 1280 ? 800 : 780 });
      const phone = width < 640;
      const tag = `${width}-${scheme}`;
      await start(page, 'on');

      for (const kind of ['clear', 'past'] as const) {
        await openMap(page, `?voice=${await voice(page, kind)}`);
        const heard = page.getByTestId('heard');
        await expect(heard.getByRole('img')).toHaveAccessibleName(
          /^One take: .+, \d+ % of the scale\. You: .+, \d+ % of the scale\.$/,
        );
        await expect(heard.getByTestId('heard-bar')).toHaveCount(2);
        await expect(heard.getByTestId('heard-take')).toBeVisible();
        await expect(heard.getByTestId('heard-key')).toHaveText(
          /One take\s*You/,
        );
        if (!phone) await heard.scrollIntoViewIfNeeded();
        await shot(page, `inspector-${kind}-${tag}`);
        await scales(heard, `${kind} voice`);
        await sound(page, `${kind} voice`);
        if (phone) {
          // the whole sheet, key included, is on the screen, above the tab bar
          const sheet = (await page.getByTestId('inspector').boundingBox())!;
          const last = (await heard.getByTestId('heard-key').boundingBox())!;
          expect(sheet.y).toBeGreaterThan(0);
          expect(last.y + last.height).toBeLessThanOrEqual(
            sheet.y + sheet.height,
          );
          // and the whole map can be scrolled up above it
          await page.evaluate(() => window.scrollTo(0, 1e5));
          const map = (await page.getByRole('application').boundingBox())!;
          expect(map.y + map.height).toBeLessThanOrEqual(sheet.y);
          await page.evaluate(() => window.scrollTo(0, 0));
        }
      }

      await openMap(page, `?voice=${await voice(page, 'less')}`);
      const less = page.getByTestId('heard');
      await expect(less).toContainText('Less certain');
      await expect(less.getByTestId('heard-range')).toHaveCount(0);
      await sound(page, 'less certain');

      await openMap(page);
      const labels = page.getByRole('button', { name: 'Gender labels' });
      await labels.click();
      // keyboard: the chip comes right after "Gender labels" and toggles with Space
      await labels.focus();
      await page.keyboard.press('Tab');
      const chip = page.getByRole('button', { name: /Heard as ambiguous/ });
      await expect(chip).toBeFocused();
      await page.keyboard.press('Space');
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await expect(
        page.getByTestId('map-between').locator('circle').first(),
      ).toBeAttached();
      await sound(page, 'heard as ambiguous');

      await page.getByRole('button', { name: 'List', exact: true }).click();
      const list = page.getByTestId('map-list');
      const mine = list.getByTestId('list-you');
      await expect(mine).toContainText('This take:');
      await expect(mine.getByTestId('heard-ends')).toBeVisible();
      // you are the first row
      const first = (await list.getByTestId('list-row').first().boundingBox())!;
      expect((await mine.boundingBox())!.y).toBeLessThan(first.y);
      await scales(list, 'list');
      // in the table every scale is in one column
      if (await list.locator('table').count()) {
        const xs = await list.getByTestId('heard-range').evaluateAll((all) =>
          all.map((e) => {
            const r = e.getBoundingClientRect();
            return `${Math.round(r.x)} ${Math.round(r.width)}`;
          }),
        );
        expect(new Set(xs).size).toBe(1);
        const table = (await list.locator('table').boundingBox())!;
        const card = (await list.boundingBox())!;
        expect(table.width).toBeLessThanOrEqual(card.width);
      }
      await list.scrollIntoViewIfNeeded();
      await shot(page, `list-${tag}`);
      await sound(page, 'list');

      await page.goto(`./#/session/${SESSION.id}`);
      const card = page.getByTestId('perception-card');
      await expect(
        card.getByRole('img', { name: /take/ }),
      ).toHaveAccessibleName(
        /^This take: .+\. Possible range: .+, \d+ % of the scale\.$/,
      );
      await expect(card.getByTestId('heard-key')).toHaveText(
        /This take\s*Possible range/,
      );
      await card.scrollIntoViewIfNeeded();
      await scales(card, 'result card');
      await sound(page, 'result card');
      const dir = process.env.HEARD_SHOTS;
      if (dir) await card.screenshot({ path: `${dir}/card-${tag}.png` });

      await card.getByTestId('perception-why').click();
      const why = page.getByTestId('perception-scale');
      await expect(why).toContainText('This take.');
      await expect(why).toContainText(
        '9 in 10 times, your usual result is on the bar.',
      );
      await expect(why).toContainText(
        'Near the ends: typical voices the model learned from. Not a share of listeners.',
      );
      await expect(page.locator('body')).not.toContainText(
        'Make a middle result',
      );
      await scales(why, 'how it works');
      await shot(page, `why-${tag}`);
      await sound(page, 'how it works');

      await page.goto('./#/accuracy/heard-as');
      await expect(
        page.getByRole('heading', { name: 'Heard as' }),
      ).toBeVisible();
      await sound(page, 'accuracy, heard as');
    });

test('the "Heard as" column fits a 1920 px screen with every other column, in a wide font too', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await start(page, 'on');
  // a goal adds the Favourite column: the widest the table gets
  await page.evaluate(() =>
    localStorage.setItem(
      'vocalotl-goal',
      JSON.stringify({
        v: 1,
        id: 'g1',
        name: 'Goal',
        start: 'mix',
        baseId: null,
        obj: {
          f0: { o: 'keep' },
          p90: { o: 'ignore' },
          var: { o: 'keep' },
          sc: { o: 'keep' },
        },
        favs: [],
        updatedAt: 1,
      }),
    ),
  );
  await openMap(page);
  // the CI runner's system font, much wider than Inter
  await page.evaluate(() =>
    document.documentElement.style.setProperty('--font-sans', '"DejaVu Sans"'),
  );
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(
    page.getByRole('columnheader', { name: 'Favourite' }),
  ).toBeVisible();
  await expect(
    page.getByRole('columnheader', { name: 'Heard as' }),
  ).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Label' })).toBeVisible();
  await shot(page, 'table-1920-light');
  await sound(page, 'table');
});

/** No word, name or test hook of a heard-as result anywhere in the page. */
async function none(page: Page, what: string) {
  await expect(page.locator('[data-testid^="heard"]'), what).toHaveCount(0);
  await expect(page.getByTestId('perception-card'), what).toHaveCount(0);
  // the seeded session's id is "heard1": it is in every link to it
  const html = await page.locator('body').innerHTML();
  expect(html.replaceAll(SESSION.id, ''), what).not.toMatch(
    /heard|one take|feminine|masculine/i,
  );
}

for (const width of [390, 1280])
  test(`a hidden estimate is hidden on the map and results, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await start(page, 'on');
    const clear = await voice(page, 'clear');
    await start(page, 'off');
    await openMap(page, `?voice=${clear}`);
    await expect(page.getByTestId('inspector')).toBeVisible();
    await none(page, 'voice');
    await page.getByRole('button', { name: 'Gender labels' }).click();
    await expect(
      page.getByRole('button', { name: /Heard as ambiguous/ }),
    ).toHaveCount(0);
    await none(page, 'plot');
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await expect(page.getByTestId('list-you')).toBeVisible();
    await none(page, 'list');
    await page.goto(`./#/session/${SESSION.id}`);
    await expect(page.getByTestId('resonance')).toBeVisible();
    await none(page, 'result');
  });

/** How many lines of text an element shows. */
const textLines = (l: Locator) =>
  l.evaluate((el) => {
    const tops = new Set<number>();
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) tops.add(Math.round(r.top));
    }
    return tops.size;
  });

for (const width of [320, 360, 390, 1280])
  test(`Settings: Everywhere, Map only, Hidden, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await start(page, null);
    await page.goto('./#/settings');
    const set = page.getByTestId('perception-settings');
    const seg = set.getByRole('group', {
      name: 'Show how a recording may sound',
    });
    await set.scrollIntoViewIfNeeded();
    const pressed = seg.locator('[aria-pressed="true"]');
    await expect(pressed).toHaveText('Map only');
    await expect(set.getByTestId('perception-note')).toHaveText(
      'Voices on the map, not your results',
    );
    const whole = (await seg.boundingBox())!;
    for (const b of await seg.getByRole('button').all()) {
      const box = (await b.boundingBox())!;
      // inside the control
      expect(box.x + box.width).toBeLessThanOrEqual(
        whole.x + whole.width + 0.5,
      );
      expect(await textLines(b), `lines of "${await b.innerText()}"`).toBe(1);
      if (width < 640) expect(box.height).toBeGreaterThanOrEqual(44);
    }
    await shot(page, `settings-${width}`);
    // "Read" is at the end of its row, not under the label
    const label = (await set
      .getByText('How the estimate works')
      .boundingBox())!;
    const read = (await set
      .getByTestId('perception-settings-link')
      .boundingBox())!;
    expect(read.x).toBeGreaterThanOrEqual(label.x + label.width);
    expect(read.y).toBeLessThan(label.y + label.height);
    expect(read.y + read.height).toBeGreaterThan(label.y);
    expect(await overlaps(set)).toEqual([]);
    await sound(page, 'settings');

    // by keyboard
    await seg.getByRole('button', { name: 'Everywhere' }).focus();
    await page.keyboard.press('Enter');
    await expect(pressed).toHaveText('Everywhere');
    await page.goto(`./#/session/${SESSION.id}`);
    await expect(page.getByTestId('perception-card')).toBeVisible();

    await page.goto('./#/settings');
    await seg.getByRole('button', { name: 'Map only' }).click();
    await page.goto(`./#/session/${SESSION.id}`);
    await expect(page.getByTestId('resonance')).toBeVisible();
    await expect(page.getByTestId('perception-card')).toHaveCount(0);
    await expect(page.getByTestId('perception-invite')).toHaveCount(0);
    await openMap(page);
    await page.getByRole('button', { name: 'List', exact: true }).click();
    const mine = page.getByTestId('list-you');
    await expect(mine).toBeVisible();
    await expect(mine.getByTestId('heard-range')).toHaveCount(0);
    await expect(mine).not.toContainText(/heard|take/i);
    await expect(
      page.getByTestId('map-list').getByTestId('heard-range').first(),
    ).toBeVisible();

    await page.goto('./#/settings');
    await seg.getByRole('button', { name: 'Hidden' }).click();
    await expect(set.getByTestId('perception-note')).toHaveText('Not shown');
    await openMap(page);
    await none(page, 'map after Hidden');
  });

test('"Never" on the first result hides only your own: the map keeps its voices', async ({ page }) => {
  await start(page, null);
  await page.goto(`./#/session/${SESSION.id}`);
  await page.getByTestId('perception-never').click();
  await expect(page.getByTestId('perception-invite')).toHaveCount(0);
  await openMap(page);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(
    page.getByTestId('list-row').first().getByTestId('heard-range'),
  ).toBeVisible();
  await expect(
    page.getByTestId('list-you').getByTestId('heard-range'),
  ).toHaveCount(0);
  await page.goto('./#/settings');
  await expect(
    page.getByTestId('perception-settings').locator('[aria-pressed="true"]'),
  ).toHaveText('Map only');
});

for (const setting of ['map', 'off'] as const)
  test(`Cues and evidence shows nothing of your recording while the setting is "${setting}"`, async ({ page }) => {
    await start(page, setting);
    await page.goto(`./#/perception?session=${SESSION.id}`);
    const cues = page.getByTestId('perception-cues');
    await expect(cues.locator('li.qcue')).toHaveCount(7);
    await expect(page.getByTestId('perception-scale')).toHaveCount(0);
    await expect(page.getByTestId('heard-take')).toHaveCount(0);
    // no value, no pull bar, no "Here" line, no mark on a cue's range
    await expect(cues.locator('.qv, .eff, .miss')).toHaveCount(0);
    await expect(cues.locator('dt', { hasText: 'Here' })).toHaveCount(0);
    await expect(
      cues.getByRole('img', { name: /this recording/i }),
    ).toHaveCount(0);
    const pitch = SESSION.result.cues.f0MedianHz.toFixed(0);
    await expect(page.locator('main')).not.toContainText(
      new RegExp(`\\b${pitch} Hz`),
    );
  });

test('every page starts at its top, however far the one before was scrolled', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await start(page, 'on');
  await page.goto('./#/settings');
  await page.getByTestId('perception-settings-link').scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await page.getByTestId('perception-settings-link').click();
  await expect(
    page.getByRole('heading', { name: 'How it works' }),
  ).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  for (const route of [
    'accuracy/heard-as',
    'settings',
    'progress',
    'perception',
    'map',
    `session/${SESSION.id}`,
    'goal/compare',
    'settings',
  ]) {
    await page.evaluate((route) => {
      window.scrollTo(0, 1e5);
      location.hash = `#/${route}`;
    }, route);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.scrollY), route).toBe(0);
  }
});
