import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  CONTROL,
  force,
  openGallery,
  openScreen,
  OVERLAYS,
  SCREENS,
  textSize,
} from './support/gallery';
import { installFakeVoice, wavTone } from './support/fakeVoice';
import { goalOf, seed, setGoal, SIX } from './support/seed';

// Pictures of the gallery and of every screen, to see whether a change moved a pixel. They are compared on one machine,
// before and after, and are never committed; without VISUAL_DIR nothing here runs. In app/:
//   VISUAL_DIR=/tmp/before npx playwright test visual --update-snapshots=all      on the state before
//   VISUAL_DIR=/tmp/before npx playwright test visual                         on the change; the report shows each difference
test.skip(!process.env.VISUAL_DIR, 'needs VISUAL_DIR');

const NOW = Date.parse('2026-12-01T12:00:00Z'); // the dates on the screens stand still

const VIEWS = [
  { width: 320, scheme: 'light', text: 100 },
  { width: 320, scheme: 'dark', text: 200 },
  { width: 1280, scheme: 'dark', text: 100 },
  { width: 1280, scheme: 'light', text: 200 },
] as const;
type View = (typeof VIEWS)[number];

async function look(page: Page, view: View) {
  await page.setViewportSize({ width: view.width, height: 900 });
  await page.emulateMedia({
    colorScheme: view.scheme,
    reducedMotion: 'reduce',
  });
}
async function shot(
  page: Page,
  name: string,
  view: View,
  { fullPage = true, noise = 0 } = {},
) {
  await textSize(page, view.text);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500); // the charts and textSize.ts answer a size a few frames later
  const picture = `${name}-${view.width}-${view.scheme}-${view.text}.png`;
  const file = `${process.env.VISUAL_DIR}/${picture}`;
  await expect
    .soft(page)
    .toHaveScreenshot(picture, {
      fullPage,
      threshold: 0,
      maxDiffPixels: noise,
      timeout: 20_000,
    });
  // The report leaves out what looks like antialiasing, and with it a change of a small mark: those are counted here.
  if (test.info().config.updateSnapshots !== 'missing') return;
  const now = await page.screenshot({
    fullPage,
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
  });
  expect
    .soft(
      await clearlyDifferent(page, readFileSync(file), now),
      `${picture}: pixels that clearly differ`,
    )
    .toBeLessThanOrEqual(noise);
}

/// How many pixels of two pictures differ by more than 40 of 255. Antialiasing alone moves a few by less.
const clearlyDifferent = (page: Page, a: Buffer, b: Buffer) =>
  page.evaluate(
    async (pictures) => {
      const [x, y] = await Promise.all(
        pictures.map(async (p) => {
          const bytes = Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
          const image = await createImageBitmap(new Blob([bytes]));
          const c = new OffscreenCanvas(image.width, image.height).getContext(
            '2d',
          )!;
          c.drawImage(image, 0, 0);
          return c.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      if (x.length !== y.length) return Infinity;
      let n = 0;
      for (let i = 0; i < x.length; i += 4)
        if ([0, 1, 2].some((k) => Math.abs(x[i + k] - y[i + k]) > 40)) n++;
      return n;
    },
    [a.toString('base64'), b.toString('base64')],
  );

/// Waits until nothing in the page has changed for half a second: a control that is drawn again would lose its forced state.
const quiet = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) => {
        const ready = () => (seen.disconnect(), done());
        setTimeout(ready, 5000); // what never rests is as quiet as it gets
        let t = setTimeout(ready, 500);
        const seen = new MutationObserver(() => {
          clearTimeout(t);
          t = setTimeout(ready, 500);
        });
        seen.observe(document, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
        });
      }),
  );

/// The page as it is, and with every control outside the navigation under the pointer, then with the focus.
async function shots(page: Page, name: string, view: View, over = false) {
  await quiet(page);
  const fullPage = !over;
  // the browser does not draw every forced outline, nor what lies under a scrim, alike twice: single pixels
  await shot(page, name, view, { fullPage, noise: over ? 4 : 0 });
  for (const state of ['hover', 'focus-visible'] as const) {
    // a control that the page draws again in between loses its state: once more, and a real change still fails
    await expect(async () => {
      await force(page, `body :is(${CONTROL}):not(nav *)`, state);
      await shot(page, `${name}-${state}`, view, { fullPage, noise: 150 });
    }).toPass({ timeout: 25_000 });
  }
}

/// A silent microphone, six sessions and a goal, and a clock that moves only when `hold` says so.
async function start(page: Page, view: View, seeded = true) {
  await look(page, view);
  await page.clock.setFixedTime(NOW);
  await installFakeVoice(page);
  await page.addInitScript((keep) => {
    let now = 1000;
    performance.now = () => now;
    Object.assign(window, { hold: (ms: number) => (now = 1000 + ms) });
    if (!keep) localStorage.clear();
  }, seeded);
  if (!seeded) return;
  await seed(page, SIX, NOW);
  await setGoal(
    page,
    goalOf('mix', {
      f0: { o: 'target', lo: 185, hi: 215 },
      sc: { o: 'raise' },
    }),
  );
}
const hold = (page: Page, ms: number) =>
  page.evaluate(
    (t) => (window as unknown as { hold: (ms: number) => void }).hold(t),
    ms,
  );

const reading = async (page: Page) => {
  await openScreen(page, '#/');
  await page.getByTestId('start-mic').click();
  await page.getByTestId('skip-check').click();
  await expect(page.getByTestId('start-reading')).toBeVisible();
};
const live = async (page: Page) => {
  await openScreen(page, '#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-stop')).toBeVisible();
  await hold(page, 7000);
};
const targets = async (page: Page) => {
  await page.getByTestId('target-chip').click();
  await page.getByTestId('target-custom').click();
  await page.getByTestId('aim-range').click();
};
const settings = async (page: Page, button: string | RegExp) => {
  await openScreen(page, '#/settings');
  await page.getByRole('button', { name: button }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
};

/// What only a few steps lead to. `over`: it covers the page; `seeded: false`: nothing is stored yet.
const STATES: Record<
  string,
  { open: (page: Page) => Promise<void>; over?: boolean; seeded?: boolean }
> = {
  first: { seeded: false, open: (page) => openScreen(page, '#/') },
  'first-use': {
    seeded: false,
    open: async (page) => {
      await openScreen(page, '#/');
      await page.getByTestId('start-mic').click();
      await expect(page.getByTestId('first-use-continue')).toBeVisible();
    },
  },
  'progress-first': {
    seeded: false,
    open: (page) => openScreen(page, '#/progress'),
  },
  'sound-check': {
    open: async (page) => {
      await openScreen(page, '#/');
      await page.getByTestId('start-mic').click();
      await expect(page.getByTestId('phase')).toBeVisible();
    },
  },
  'sound-check-result': {
    open: async (page) => {
      await openScreen(page, '#/');
      await page.getByTestId('start-mic').click();
      await expect(page.getByTestId('phase')).toBeVisible();
      await page.waitForTimeout(3000); // some seconds of silence to check
      await hold(page, 60_000);
      await expect(page.getByTestId('check-result')).toBeVisible({
        timeout: 40_000,
      });
    },
  },
  reading: { open: reading },
  recording: {
    open: async (page) => {
      await reading(page);
      await page.getByTestId('start-reading').click();
      await expect(page.getByTestId('stop-reading')).toBeVisible();
      await hold(page, 7000);
    },
  },
  'recording-elsewhere': {
    open: async (page) => {
      await reading(page);
      await page.getByTestId('start-reading').click();
      await expect(page.getByTestId('stop-reading')).toBeVisible();
      await hold(page, 7000);
      await page.evaluate(() => (location.hash = '#/accuracy'));
      await expect(page.getByText(/0:07/).first()).toBeAttached();
    },
  },
  'not-saved': {
    open: async (page) => {
      await openScreen(page, '#/');
      await page.getByTestId('file-input').setInputFiles({
        name: 'short.wav',
        mimeType: 'audio/wav',
        buffer: wavTone(200, 2),
      });
      await expect(page.getByTestId('not-saved')).toBeVisible({
        timeout: 60_000,
      });
    },
  },
  'live-running': { open: live },
  'live-targets': {
    open: async (page) => {
      await openScreen(page, '#/live');
      await targets(page);
      await page.getByText('How ranges are set').click();
    },
  },
  'live-targets-running': {
    open: async (page) => {
      await live(page);
      await targets(page);
    },
  },
  checks: {
    open: async (page) => {
      await openScreen(page, '#/session/f');
      for (const d of await page.locator('details:visible > summary').all())
        await d.click();
      for (const d of await page.getByText('Why', { exact: true }).all())
        await d.click();
    },
  },
  'goal-start-sheet': {
    over: true,
    open: async (page) => {
      await openScreen(page, '#/goal/edit');
      await page.getByTestId('goal-base-change').click();
      await expect(page.getByRole('dialog')).toBeVisible();
    },
  },
  credits: {
    open: async (page) => {
      await openScreen(page, '#/settings');
      await page.getByText('Credits').click();
    },
  },
  'delete-everything': {
    over: true,
    open: (page) => settings(page, 'Delete everything'),
  },
};

for (const view of VIEWS) {
  const at = `${view.width} px, ${view.scheme}, text ${view.text} %`;

  test(`the gallery at ${at}`, async ({ page }) => {
    test.skip(test.info().project.name !== 'dev', 'not in the build');
    await look(page, view);
    await openGallery(page);
    await shot(page, 'gallery', view);
    for (const state of ['hover', 'active', 'focus-visible'] as const) {
      await force(page, `.gallery :is(${CONTROL})`, state);
      await shot(page, `gallery-${state}`, view);
    }
    await force(page, `.gallery :is(${CONTROL})`);
    for (const o of OVERLAYS) {
      await o.open(page);
      await shot(page, `gallery-${o.name}`, view, { fullPage: false });
      await o.close(page);
    }
  });

  for (const [name, hash] of Object.entries(SCREENS))
    test(`${name} at ${at}`, async ({ page }) => {
      test.skip(test.info().project.name !== 'prod', 'the workers need it');
      await start(page, view);
      await openScreen(page, hash);
      await shots(page, name, view);
    });

  for (const [name, state] of Object.entries(STATES))
    test(`${name} at ${at}`, async ({ page }) => {
      test.skip(test.info().project.name !== 'prod', 'the workers need it');
      test.setTimeout(90_000);
      await start(page, view, state.seeded);
      await state.open(page);
      await shots(page, name, view, state.over);
    });
}
