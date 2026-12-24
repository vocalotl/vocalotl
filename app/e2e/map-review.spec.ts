// What an independent review of the map's voice panel found (docs/design/mockups/map-measures-final.html): your values
// without a pitch, a clip that played on without its button, focus lost on closing, the title row with a star, and the
// phone sheet's scrolling.
import { expect, test, type Page } from '@playwright/test';
import { openMap, SESSION, start, voice } from './support/heardSeed';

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
