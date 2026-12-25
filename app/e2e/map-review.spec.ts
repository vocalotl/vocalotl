// What an independent review of the map's voice panel found (docs/design/mockups/map-measures-final.html): your values
// without a pitch, a clip that played on without its button, focus lost on closing, the title row with a star, and the
// phone sheet's scrolling.
import { expect, test, type Page } from '@playwright/test';
import { openMap, SESSION, start, voice } from './support/heardSeed';

async function shot(page: Page, name: string) {
  const dir = process.env.MEASURE_SHOTS;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

/** Every clip request gets 8 s of a tone, and every element that played is kept. */
async function tones(page: Page) {
  const n = 64000;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  await page.route(/\/clips\/(webm|m4a)\//, (r) =>
    r.fulfill({ status: 200, contentType: 'audio/wav', body: b }),
  );
  await page.addInitScript(() => {
    const w = window as unknown as { __audio: HTMLMediaElement[] };
    w.__audio = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      w.__audio.push(this);
      return play.call(this);
    };
  });
}
const playing = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __audio: HTMLMediaElement[] }).__audio.filter(
        (a) => !a.paused,
      ).length,
  );

test('a recording without a pitch: your other values show, and the pitch rows say "Not measured"', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const s = structuredClone(SESSION);
  Object.assign(s.result.cues, {
    f0MedianHz: NaN,
    f0MedianCi: null,
    f0P90Hz: NaN,
    f0SdSt: NaN,
    f0VoicedSeconds: 0.5,
  });
  await start(page, 'on', s);
  await openMap(page, `?voice=${await voice(page, 'clear')}`);
  await expect(
    page.getByText('Your pitch could not be measured'),
  ).toBeVisible();
  const panel = page.getByTestId('inspector');
  await expect(panel).not.toContainText('Make a recording');
  const row = (name: RegExp) => panel.getByRole('button', { name });
  await expect(row(/^Resonance\s*:/)).toHaveAccessibleName(/than you|as you/);
  await expect(
    row(/^“s” brightness\s*:/).locator('[data-who="you"]'),
  ).toHaveCount(1);
  await row(/^Pitch\s*:/).click();
  await expect(panel.getByRole('row', { name: /^You/ })).toContainText(
    'Not measured',
  );
  await expect(row(/^Pitch\s*:/)).not.toHaveAccessibleName(/ you/);
});

for (const [how, act] of [
  [
    'another voice is chosen on the plot',
    async (page: Page) => {
      await page.getByTestId('plot').focus();
      await page.keyboard.press('Shift+ArrowRight');
    },
  ],
  [
    'the panel is closed',
    async (page: Page) => {
      await page
        .getByTestId('inspector')
        .getByRole('button', { name: 'Close' })
        .click();
    },
  ],
] as const)
  test(`a playing clip stops when ${how}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await tones(page);
    await start(page, 'on');
    await openMap(page, `?voice=${await voice(page, 'clear')}`);
    await page
      .getByTestId('inspector')
      .getByRole('button', { name: /^Play voice/ })
      .first()
      .click();
    await expect.poll(() => playing(page)).toBe(1);
    await act(page);
    await expect.poll(() => playing(page), { timeout: 2000 }).toBe(0);
  });

for (const [width, height] of [
  [1280, 900],
  [390, 780],
] as const)
  test(`focus never falls to the page's body at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await start(page, 'on');
    await openMap(page);
    const listButton = page.getByRole('button', { name: 'List', exact: true });
    const panel = page.getByTestId('inspector');
    const close = panel.getByRole('button', { name: 'Close' });
    await listButton.click();
    const show = page
      .getByTestId('list-row')
      .first()
      .getByRole('button', { name: /on the map$/ });
    // from the list to the map: the plot takes the focus
    await show.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('plot')).toBeFocused();
    // closed while the list is shown: the row it was opened from
    await listButton.click();
    await close.focus();
    await page.keyboard.press('Enter');
    await expect(show).toBeFocused();
    // Escape inside the panel closes it too
    await show.click();
    await close.focus();
    await page.keyboard.press('Escape');
    await expect(panel).not.toContainText('Measurements');
    await expect(page.getByTestId('plot')).toBeFocused();
  });

test('a voice with no row in the list: closing gives the list heading the focus', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await start(page, 'on');
  await openMap(page, `?voice=${await voice(page, 'clear')}`);
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page
    .getByTestId('inspector')
    .getByRole('button', { name: 'Close' })
    .click();
  await expect(
    page.getByTestId('map-list').getByRole('heading', { level: 2 }),
  ).toBeFocused();
});

/** The title row's faults: its words under or over a button, or a failure message beside the buttons. */
const headFaults = (page: Page) =>
  page.locator('[data-testid="inspector"] .top').evaluate((row) => {
    const out: string[] = [];
    const buttons = [...row.querySelectorAll('button')].map((b) =>
      b.getBoundingClientRect(),
    );
    const meets = (a: DOMRect, b: DOMRect) =>
      a.left < b.right - 1 &&
      b.left < a.right - 1 &&
      a.top < b.bottom - 1 &&
      b.top < a.bottom - 1;
    const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects())
        if (buttons.some((b) => meets(r, b)))
          out.push(`"${n.textContent.trim()}" on a button`);
    }
    const alert = row.querySelector('[role="alert"]')?.getBoundingClientRect();
    if (alert && buttons.some((b) => alert.top < b.bottom - 1))
      out.push('failure message beside the buttons');
    if (row.scrollWidth > row.clientWidth + 1) out.push('row too wide');
    return out;
  });

const GOAL = {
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
};

for (const [width, text] of [
  [320, 100],
  [390, 100],
  [1280, 100],
  [320, 200],
  [1280, 200],
] as const)
  for (const clip of ['playing', 'failed'] as const)
    test(`title row with a star, clip ${clip}, at ${width} px, ${text} % text`, async ({ page }) => {
      await page.setViewportSize({ width, height: width < 640 ? 780 : 900 });
      if (clip === 'playing') await tones(page);
      else
        await page.route(/\/clips\/(webm|m4a)\//, (r) =>
          r.fulfill({ status: 404, body: '' }),
        );
      await start(page, 'on');
      await page.evaluate(
        (g) => localStorage.setItem('vocalotl-goal', JSON.stringify(g)),
        GOAL,
      );
      await openMap(page, `?voice=${await voice(page, 'clear')}`);
      // "Comparison voice", the longest title
      await page.getByRole('button', { name: 'Gender labels' }).click();
      await page.evaluate(
        (size) => (document.documentElement.style.fontSize = `${size}%`),
        text,
      );
      const panel = page.getByTestId('inspector');
      await expect(panel.getByTestId('inspector-fav')).toBeVisible();
      await panel
        .getByRole('button', { name: /^Play voice/ })
        .first()
        .click();
      if (clip === 'playing')
        await expect(panel.locator('.top')).toContainText('s left');
      else await expect(panel.getByRole('alert')).toBeVisible();
      await shot(page, `title-${clip}-${width}-${text}`);
      expect(await headFaults(page)).toEqual([]);
    });

test('the phone sheet: another voice starts at the top, and scrolling past its end leaves the page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 560 });
  await start(page, 'on');
  await openMap(page, `?voice=${await voice(page, 'clear')}`);
  const panel = page.getByTestId('inspector');
  await expect(panel).toHaveCSS('overscroll-behavior-y', 'contain');
  await panel.getByRole('button', { name: 'More measurements' }).click();
  const top = () => panel.evaluate((p) => p.scrollTop);
  await panel.evaluate((p) => (p.scrollTop = p.scrollHeight));
  await expect.poll(top).toBeGreaterThan(100);
  await page.getByTestId('plot').focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect.poll(top).toBe(0);
});

test('"Show on the map" under "Near this voice" gives the map the focus', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await start(page, 'on');
  await openMap(page, `?voice=${await voice(page, 'clear')}`);
  const show = () =>
    page
      .getByRole('region', { name: 'Near this voice' })
      .getByRole('button', { name: /^Show .* on the map$/ })
      .first();
  await show().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('plot')).toBeFocused();
  // from the list too: the map comes back and takes it
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await show().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('plot')).toBeFocused();
});
