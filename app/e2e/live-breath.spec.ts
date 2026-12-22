// Live breathiness row (B1h, 6 s window, gate G15; docs/research/live-vq-gate-results.md): its states with a synthetic microphone.
import { expect, test, type Page } from '@playwright/test';
import { installFakeVoice } from './support/fakeVoice';
import { BREATHY, seed } from './support/seed';

test.use({ viewport: { width: 390, height: 844 } });

const lane = (page: Page) => page.getByTestId('lane-breathiness');
const syll = Array<number>(14).fill(190);

async function ready(page: Page, opts: Parameters<typeof installFakeVoice>[1] = {}, seeds = BREATHY) {
  const voice = await installFakeVoice(page, opts);
  await seed(page, seeds);
  await page.goto('./#/live');
  await expect(lane(page)).toBeVisible();
  return voice;
}

test('the row is there from the start, asks for recordings when there is no baseline, and is the only extra row', async ({ page }) => {
  await ready(page, {}, []);
  await expect(lane(page)).toHaveAttribute('data-state', 'needbase');
  await expect(page.getByTestId('lane-pill-breathiness')).toHaveText('Needs 3 takes');
  await expect(page.getByTestId('lane-weight')).toHaveCount(0);
  await expect(page.getByTestId('lane-resonance')).toHaveCount(0);
});

test('reading: speech in a quiet room gives a marker and Lower, Usual or Higher', async ({ page }) => {
  const voice = await ready(page, { noise: ['white', 0.0005] });
  await expect(lane(page)).toHaveAttribute('data-state', 'none');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  const done = voice.syllables(syll, 400, 250);
  await expect(lane(page)).toHaveAttribute('data-state', 'reading', { timeout: 20000 });
  await expect(page.getByTestId('lane-pill-breathiness')).toHaveText(/Lower|Usual|Higher/);
  await expect(lane(page).locator('svg[role=img] path')).toHaveCount(1);
  await done;
});

test('Too noisy: speech over loud noise shows the label and no marker', async ({ page }) => {
  const voice = await ready(page, { noise: ['white', 0.012] });
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  const done = voice.syllables(syll, 400, 250);
  await expect(lane(page)).toHaveAttribute('data-state', 'noisy', { timeout: 20000 });
  await expect(page.getByTestId('lane-pill-breathiness')).toHaveText('Too noisy');
  await expect(lane(page).locator('svg[role=img] path')).toHaveCount(0);
  await done;
});

test('no speech: silence, or noise alone, gives no pill and no marker', async ({ page }) => {
  await ready(page, { noise: ['white', 0.03] });
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await page.waitForTimeout(4000);
  await expect(lane(page)).toHaveAttribute('data-state', 'none');
  await expect(page.getByTestId('lane-pill-breathiness')).toHaveCount(0);
  await expect(lane(page).locator('svg[role=img] path')).toHaveCount(0);
});

test('the layout does not move between the states, and the card stays above the dock', async ({ page }) => {
  const voice = await ready(page, { noise: ['white', 0.0005] });
  const box = () =>
    page.evaluate(() => {
      const c = document.querySelector('[data-testid=pitch-now]')!.getBoundingClientRect();
      const l = document.querySelector('[data-testid=lane-breathiness]')!.getBoundingClientRect();
      return { card: Math.round(c.height), lane: Math.round(l.height), over: c.bottom - document.querySelector('.dock')!.getBoundingClientRect().top };
    });
  const before = await box();
  await page.getByTestId('live-start').click();
  const done = voice.syllables(syll, 400, 250);
  await expect(lane(page)).toHaveAttribute('data-state', 'reading', { timeout: 20000 });
  const after = await box();
  expect(after.card).toBe(before.card);
  expect(after.lane).toBe(before.lane);
  expect(after.over).toBeLessThanOrEqual(0);
  await done;
});

test('a held vowel is read while it goes on (no pause needed)', async ({ page }) => {
  const voice = await ready(page, { noise: ['white', 0.0005] });
  await page.getByTestId('live-start').click();
  await voice.set(190);
  await expect(lane(page)).toHaveAttribute('data-state', 'reading', { timeout: 20000 });
});

test('the row keeps its height while its state changes, with or without a baseline', async ({ page }) => {
  for (const seeds of [[], BREATHY]) {
    const voice = await ready(page, {}, seeds);
    const h = () => page.evaluate(() => Math.round(document.querySelector('[data-testid=lane-breathiness]')!.getBoundingClientRect().height * 10));
    const seen = new Set([await h()]);
    await page.getByTestId('live-start').click();
    await voice.set(190);
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(500);
      seen.add(await h());
    }
    await voice.set(0);
    await page.waitForTimeout(1500);
    seen.add(await h());
    expect([...seen], `baseline ${seeds.length}`).toHaveLength(1);
    await page.goto('about:blank');
  }
});

for (const [w, spacing] of [[320, '0'], [390, '0.08em']] as const) {
  test(`no horizontal overflow at ${w} px with letter spacing ${spacing}, in the states of the row`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 800 });
    await page.addInitScript((sp) => {
      const st = document.createElement('style');
      st.textContent = `*{letter-spacing:${sp} !important}`;
      document.addEventListener('DOMContentLoaded', () => document.head.append(st));
    }, spacing);
    const over = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    for (const [seeds, noise, expected] of [
      [[], 0.0005, 'needbase'],
      [BREATHY, 0.012, 'noisy'],
    ] as const) {
      const voice = await ready(page, { noise: ['white', noise] }, [...seeds]);
      expect(await over(), `${expected} before Start`).toBeLessThanOrEqual(0);
      await page.getByTestId('live-start').click();
      const done = voice.syllables(syll, 400, 250);
      await expect(lane(page)).toHaveAttribute('data-state', expected, { timeout: 20000 });
      expect(await over(), expected).toBeLessThanOrEqual(0);
      const inside = await page.evaluate(() => {
        const c = document.querySelector('[data-testid=pitch-now]')!.getBoundingClientRect();
        const p = document.querySelector('[data-testid=lane-breathiness] .pillx:not(.ph)')?.getBoundingClientRect();
        return !p || (p.right <= c.right && p.left >= c.left);
      });
      expect(inside, `${expected} pill inside the card`).toBe(true);
      await done;
      await page.goto('about:blank');
    }
  });
}
