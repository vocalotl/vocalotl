import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Step 3 of the design: the focus-mode recording flow (sound check, reading). The fake microphone plays the fixture.
async function axe(page: Page, where: string) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    r.violations.map(
      (v) => `${where} ${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`,
    ),
  ).toEqual([]);
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow, `${where} overflow`).toBeLessThanOrEqual(0);
}

const focusedTestId = (page: Page) =>
  page.evaluate(() => document.activeElement?.getAttribute('data-testid'));

test('focus flow: nav hidden, stepper, focus moves, keyboard start and stop', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('start-mic').click();
  // the check starts at once: navigation is gone, the stepper shows step 1, focus is on the heading
  await expect(page.getByTestId('phase')).toBeVisible();
  await expect(page.getByTestId('skip-check')).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  const steps = page.getByRole('list', { name: 'Steps' });
  await expect(steps.locator('[aria-current="step"]')).toContainText(
    'Sound check',
  );
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByTestId('focus-close')).toBeVisible();

  // take: the heading changes by phase, the level meter and the three phases are there
  await expect(page.getByTestId('phase')).toHaveText('Quiet');
  await expect(page.getByRole('meter', { name: 'Input level' })).toBeVisible();
  await expect(page.getByTestId('phase')).toHaveText('Say “aaah”');
  await expect(page.getByTestId('phase')).toHaveText('Quiet');
  await expect(page.getByTestId('check-result')).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  // result: check chips with verdicts; the 16 kHz fixture's band edge is 5 kHz or above, so nothing trips
  const chips = page.getByTestId('check-chips').locator('li');
  await expect(chips).toHaveCount(5); // voice, volume, loudness, noise, mic
  await expect(page.getByTestId('chip-mic')).toHaveAttribute(
    'data-verdict',
    'ok',
  );
  await expect(page.getByTestId('chip-clipping')).toHaveAttribute(
    'data-verdict',
    'ok',
  );

  // reading: the stepper moves on, the start button has focus; Enter starts, Enter stops
  await page.getByTestId('continue').click();
  await expect(steps.locator('[aria-current="step"]')).toContainText('Read');
  await expect(page.getByTestId('start-reading')).toBeFocused();
  await expect(page.getByTestId('read-again')).toBeDisabled();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('stop-reading')).toBeFocused();
  await expect(page.getByText('Recording', { exact: true })).toBeVisible();
  await expect(page.getByText(/about \d:\d\d left/)).toBeVisible();
  await expect(
    page.getByRole('status').filter({ hasText: 'Recording,' }),
  ).toHaveCount(1);
  // the ring fills with the take
  const arc = page.locator('.arc');
  const offset = async () =>
    Number(await arc.getAttribute('stroke-dashoffset'));
  const o1 = await offset();
  await page.waitForTimeout(1500);
  expect(await offset()).toBeLessThan(o1);
  // start again drops the take and waits for a new start
  await page.getByTestId('read-again').click();
  await expect(page.getByTestId('start-reading')).toBeFocused();
  await expect(page.getByText('Ready', { exact: true })).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('stop-reading')).toBeFocused();
  await page.waitForTimeout(8000); // long enough for the analysis to have something
  await page.keyboard.press('Space');
  await expect(
    page.getByTestId('analyzing').or(page.getByTestId('pitch')).first(),
  ).toBeVisible({ timeout: 90_000 });
});

test('focus flow: leaving mid-take asks first', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('start-mic').click();
  await page.getByTestId('focus-close').click();
  await expect(page.getByTestId('confirm-leave')).toBeVisible();
  await page.getByRole('button', { name: 'Keep recording' }).click();
  await expect(page.getByTestId('phase')).toBeVisible();
  await page.getByTestId('focus-close').click();
  await page.getByRole('button', { name: 'Delete and leave' }).click();
  await expect(page.getByTestId('start-mic')).toBeVisible();
});

test('the level words agree with the audio check: a take that passes the level check is never "Too quiet"', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('start-mic').click();
  const seen: string[] = [];
  await expect(page.getByTestId('phase')).toHaveText('Say “aaah”');
  for (let i = 0; i < 10; i++) {
    const badge = page.getByTestId('zone');
    if (await badge.count()) {
      const t = await badge
        .first()
        .textContent({ timeout: 500 })
        .catch(() => null);
      if (t && seen[seen.length - 1] !== t.trim()) seen.push(t.trim());
    }
    await page.waitForTimeout(300);
  }
  await expect(page.getByTestId('check-result')).toBeVisible({
    timeout: 30_000,
  });
  // the check passed the level, so the meter never said it was too quiet
  await expect(
    page.getByTestId('check-chips').locator('li', { hasText: 'Volume' }),
  ).toHaveCount(1);
  // The voice may start a moment after the vowel phase does (the microphone opens at once, as the recorder is preloaded), so
  // "Too quiet" is allowed before the first "Good", never after it.
  expect(seen.length).toBeGreaterThan(0);
  const good = seen.indexOf('Good');
  expect(good, 'the level reached Good').toBeGreaterThanOrEqual(0);
  expect(seen.slice(good)).not.toContain('Too quiet');
});

test('microphone picker: lists inputs, switches, remembers the choice, locked during a take', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('start-mic').click();
  const picker = page.getByTestId('mic-picker');
  await expect(picker).toBeVisible();
  // locked while the take runs, then free
  await expect(page.getByTestId('phase')).toBeVisible();
  await expect(picker).toBeDisabled();
  await expect(page.getByTestId('check-result')).toBeVisible({
    timeout: 30_000,
  });
  await expect(picker).toBeEnabled();
  await picker.click();
  const options = page.getByTestId('mic-option');
  expect(await options.count()).toBeGreaterThanOrEqual(2);
  const names = await options.allTextContents();
  const current = (await picker.textContent())!
    .replace('Microphone:', '')
    .trim();
  const other = names.map((n) => n.trim()).find((n) => n !== current)!;
  await options.filter({ hasText: other }).first().click();
  await expect(picker).toContainText(other);
  await expect(page.getByTestId('phase')).toBeVisible(); // a new microphone starts at the sound check
  await expect(picker).toBeDisabled();
  await expect(page.getByTestId('check-result')).toBeVisible({
    timeout: 30_000,
  });
  await expect(picker).toBeEnabled();
  // remembered on the next visit; the fake device ids change per page load, so the gone device falls back to the
  // default input without an error
  expect(
    await page.evaluate(() => localStorage.getItem('vocalotl-mic')),
  ).toBeTruthy();
  await page.reload();
  await page.getByTestId('start-mic').click();
  await expect(page.getByTestId('phase')).toBeVisible();
  await expect(page.getByTestId('error')).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem('vocalotl-mic')),
  ).toBeNull();
});

test('reduced motion: the ring and the meter still work', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.getByTestId('start-mic').click();
  await expect(page.getByRole('meter', { name: 'Input level' })).toBeVisible();
  await expect(page.getByTestId('check-result')).toBeVisible({
    timeout: 30_000,
  });
});

for (const width of [390, 800, 1440]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`focus screens at ${width} px, ${scheme}: axe clean, no overflow`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('./');
      await page.getByTestId('start-mic').click();
      await expect(page.getByTestId('skip-check')).toBeVisible();
      await expect(page.getByTestId('phase')).toHaveText('Say “aaah”');
      await axe(page, 'check-live');
      await expect(page.getByTestId('check-result')).toBeVisible({
        timeout: 30_000,
      });
      await axe(page, 'check-result');
      await page.getByTestId('continue').click();
      await expect(page.getByTestId('start-reading')).toBeVisible();
      await axe(page, 'reading-ready');
      await page.getByTestId('start-reading').click();
      await expect(page.getByTestId('stop-reading')).toBeVisible();
      await page.waitForTimeout(600);
      await axe(page, 'reading-live');
    });
  }
}

test('Escape closes the focus screens like the Close button (asks mid-take, leaves on the passage step)', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('start-mic').click();
  // sound check: Escape asks first, exactly as Close does; Escape again closes the question and keeps the check
  await expect(page.getByTestId('phase')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('confirm-leave')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('confirm-leave')).toHaveCount(0);
  await expect(page.getByTestId('phase')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Delete and leave' }).click();
  await expect(page.getByTestId('start-mic')).toBeVisible();

  // reading: skip the check; before recording, Escape leaves like Close (no question); mid-take it asks
  await page.getByTestId('start-mic').click();
  await page.getByTestId('skip-check').click();
  await expect(page.getByTestId('start-reading')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('start-mic')).toBeVisible();
  await page.getByTestId('start-mic').click();
  await page.getByTestId('skip-check').click();
  await expect(page.getByTestId('start-reading')).toBeVisible();
  await page.getByTestId('start-reading').click();
  await expect(page.getByTestId('stop-reading')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('confirm-leave')).toBeVisible();
  await page.getByRole('button', { name: 'Keep recording' }).click();
  await expect(page.getByTestId('stop-reading')).toBeVisible();
});

// `wide`: a runner's or a phone's system font can be a wide one
for (const font of ['app', 'wide'] as const)
  test(`at 320 px the microphone is two icons and the level one word on one line, ${font} font`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    if (font === 'wide')
      await page.addInitScript(() => {
        document.addEventListener('DOMContentLoaded', () => {
          for (const v of ['--font-sans', '--font-display'])
            document.documentElement.style.setProperty(v, '"DejaVu Sans"');
        });
      });
    await page.goto('./');
    await page.getByTestId('start-mic').click();
    await expect(page.getByTestId('check-result')).toBeVisible({
      timeout: 30_000,
    });
    const picker = page.getByTestId('mic-picker');
    await expect(picker).toHaveAccessibleName(/^Microphone: .{9,}/);
    expect((await picker.locator('.name').boundingBox())!.width).toBeLessThan(
      2,
    );
    await expect(picker.locator('svg')).toHaveCount(2);

    await page.getByTestId('continue').click();
    const meter = page.getByRole('meter', { name: 'Input level' });
    const words = meter.locator('xpath=following-sibling::div');
    await expect(words).toHaveText('Level');
    await page.getByTestId('start-reading').click();
    await expect(words).toHaveText(
      /^(Too quiet|A bit quiet|Good|A bit loud|Too loud)$/,
    );
    // one line, and room for the longest of the zones' words
    const [lines, room, longest] = await words.evaluate((e) => {
      const span = e.querySelector('span')!;
      const r = document.createRange();
      r.selectNodeContents(span);
      const pen = document.createElement('canvas').getContext('2d')!;
      pen.font = getComputedStyle(span).font;
      return [
        r.getClientRects().length,
        e.getBoundingClientRect().width,
        Math.max(
          ...['Too quiet', 'A bit quiet', 'A bit loud', 'Too loud'].map(
            (w) => pen.measureText(w).width,
          ),
        ),
      ];
    });
    expect(lines).toBe(1);
    // with a few pixels to spare: the time beside it is wider on some machines
    expect(room).toBeGreaterThanOrEqual(longest + 6);
    // and "Again" stays in the row
    const again = (await page.getByTestId('read-again').boundingBox())!;
    const stop = (await page.getByTestId('stop-reading').boundingBox())!;
    expect(again.y).toBeLessThan(stop.y + stop.height);
  });
