// A start that fails or is abandoned after the microphone opened, in Live and in recording: every track has ended and
// every audio context the app made is closed.
import { expect, test, type Page } from '@playwright/test';

interface Probe {
  __tracks: MediaStreamTrack[];
  /** The contexts taken for a start: the spare made ahead for the next one is never resumed. */
  __contexts: AudioContext[];
  /** How the next worklet loads go. */
  __worklet: 'ok' | 'broken' | 'slow';
}

const probe = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as Probe;
    w.__tracks = [];
    w.__contexts = [];
    w.__worklet ??= 'ok';
    // Playwright does not route worklet requests, so the URL is swapped or the load never ends.
    const add = AudioWorklet.prototype.addModule;
    AudioWorklet.prototype.addModule = function (url, o) {
      if (w.__worklet === 'slow') return new Promise<void>(() => {});
      return add.call(
        this,
        w.__worklet === 'broken' ? new URL('./not-there.js', url) : url,
        o,
      );
    };
    const get = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (c) => {
      const s = await get(c);
      w.__tracks.push(...s.getAudioTracks());
      return s;
    };
    window.AudioContext = class extends AudioContext {
      resume() {
        w.__contexts.push(this);
        return super.resume();
      }
    };
  });

const held = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as Probe;
    return {
      opened: w.__tracks.length,
      live: w.__tracks.filter((t) => t.readyState !== 'ended').length,
      contexts: w.__contexts.filter((c) => c.state !== 'closed').length,
    };
  });

const worklet = (page: Page, how: Probe['__worklet']) =>
  page.addInitScript(
    (h) => void ((window as unknown as Probe).__worklet = h),
    how,
  );
const mend = (page: Page) =>
  page.evaluate(() => void ((window as unknown as Probe).__worklet = 'ok'));
const released = (page: Page) =>
  expect
    .poll(() => held(page))
    .toMatchObject({ live: 0, contexts: 0, opened: 1 });
const opened = (page: Page) =>
  expect.poll(async () => (await held(page)).opened).toBe(1);

const SCREENS = [
  {
    name: 'Live',
    path: './#/live',
    start: 'live-start',
    started: async (page: Page) =>
      expect(page.getByTestId('live-state')).toHaveText('Listening'),
  },
  {
    name: 'recording',
    path: './#/',
    start: 'start-mic',
    started: async (page: Page) =>
      expect(
        page.getByRole('button', { name: 'Skip', exact: false }),
      ).toBeVisible(),
  },
];

for (const s of SCREENS) {
  test(`${s.name}: a worklet that does not load ends the track, and Start works once it loads`, async ({ page }) => {
    await worklet(page, 'broken');
    await probe(page);
    await page.goto(s.path);
    await page.getByTestId(s.start).click();
    await expect(page.getByTestId('error')).toBeVisible();
    await released(page);
    await expect(page.getByTestId(s.start)).toBeEnabled();
    await mend(page);
    await page.getByTestId(s.start).click();
    await s.started(page);
    expect((await held(page)).live).toBe(1);
    await expect(page.getByTestId('error')).toHaveCount(0);
  });

  test(`${s.name}: leaving the screen while the worklet is still loading ends the track`, async ({ page }) => {
    await worklet(page, 'slow');
    await probe(page);
    await page.goto(s.path);
    await page.getByTestId(s.start).click();
    await opened(page);
    await page.goto('./#/progress');
    await released(page);
  });

  test(`${s.name}: an audio context that cannot resume ends the track`, async ({ page }) => {
    await probe(page);
    await page.addInitScript(() => {
      AudioContext.prototype.resume = () =>
        Promise.reject(new Error('no-resume'));
    });
    await page.goto(s.path);
    await page.getByTestId(s.start).click();
    await expect(page.getByTestId('error')).toBeVisible();
    await released(page);
  });
}

test('Live: hiding the page while the worklet is still loading ends the track and leaves Ready', async ({ page }) => {
  await worklet(page, 'slow');
  await probe(page);
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await opened(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByTestId('live-state')).toHaveText('Ready');
  await released(page);
});

test('Live: a worker that cannot be made ends the track', async ({ page }) => {
  await probe(page);
  await page.addInitScript(() => {
    window.Worker = class {
      constructor() {
        throw new Error('no-worker');
      }
    } as unknown as typeof Worker;
  });
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('error')).toBeVisible();
  await expect(page.getByTestId('live-state')).toHaveText('Ready');
  await released(page);
});

test('Live: a worker that never answers is given up, and the track has ended', async ({ page }) => {
  await probe(page);
  await page.addInitScript(() => {
    window.Worker = class extends EventTarget {
      postMessage() {}
      terminate() {}
    } as unknown as typeof Worker;
  });
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await opened(page);
  // READY_MS (src/lib/liveclient.ts) is 20 s
  await expect(page.getByTestId('error')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('live-state')).toHaveText('Ready');
  await released(page);
});

const toReading = async (page: Page) => {
  await page.getByTestId('start-mic').click();
  await page.getByTestId('skip-check').click();
  await page.getByTestId('start-reading').click();
  await expect(page.getByTestId('stop-reading')).toBeVisible();
};
const saved = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((ok, no) => {
        const open = indexedDB.open('vocalotl');
        open.onerror = () => no(open.error);
        open.onsuccess = () => {
          const n = open.result
            .transaction('sessions')
            .objectStore('sessions')
            .count();
          n.onsuccess = () => {
            open.result.close();
            ok(n.result);
          };
        };
      }),
  );
/** Home shows its start again: the take that was left is gone, and nothing of it was stored. */
const dropped = async (page: Page) => {
  await expect(page.getByTestId('start-mic')).toBeVisible();
  await expect(page.getByTestId('stop-reading')).toHaveCount(0);
  expect(await saved(page)).toBe(0);
};

const LEAVES: [string, (page: Page) => Promise<unknown>][] = [
  ['Back', (page) => page.goBack()],
  [
    'a changed address',
    (page) => page.evaluate(() => (location.hash = '#/map')),
  ],
];
for (const [how, leave] of LEAVES)
  test(`${how} while recording ends the track`, async ({ page }) => {
    await probe(page);
    await page.goto('./#/progress');
    await page.goto('./#/');
    await toReading(page);
    await leave(page);
    await expect(page.getByTestId('start-reading')).toHaveCount(0);
    await released(page);
    await page.evaluate(() => (location.hash = '#/'));
    await dropped(page);
  });

test('Forward while recording ends the track', async ({ page }) => {
  await probe(page);
  await page.goto('./#/');
  await page.goto('./#/progress');
  await page.goBack();
  await toReading(page);
  await page.goForward();
  await released(page);
  await page.goBack();
  await dropped(page);
});

test('Back on the sound check and on the passage ends the track', async ({ page }) => {
  await probe(page);
  await page.goto('./#/progress');
  await page.goto('./#/');
  await page.getByTestId('start-mic').click();
  await expect(page.getByTestId('skip-check')).toBeVisible();
  await page.goBack();
  await released(page);
  await page.goForward();
  await dropped(page);
  await page.getByTestId('start-mic').click();
  await page.getByTestId('skip-check').click();
  await expect(page.getByTestId('start-reading')).toBeVisible();
  await page.goBack();
  await expect.poll(async () => (await held(page)).live).toBe(0);
});

test('a page that is put away while recording ends the track', async ({ page }) => {
  await probe(page);
  await page.goto('./#/');
  await toReading(page);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await released(page);
  await dropped(page);
});

const unplug = (page: Page) =>
  page.evaluate(() => {
    for (const t of (window as unknown as Probe).__tracks)
      t.dispatchEvent(new Event('ended'));
  });
const AT: [string, (page: Page) => Promise<unknown>][] = [
  ['while recording', toReading],
  [
    'during the sound check',
    async (page) => {
      await page.getByTestId('start-mic').click();
      await expect(page.getByTestId('skip-check')).toBeVisible();
    },
  ],
];
for (const [when, reach] of AT)
  test(`a microphone unplugged ${when} ends the take and says so`, async ({ page }) => {
    await probe(page);
    await page.goto('./#/');
    await reach(page);
    // the question of Close, open at that moment, goes with the take
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('confirm-leave')).toBeVisible();
    await unplug(page);
    await expect(page.getByTestId('confirm-leave')).toHaveCount(0);
    await expect(page.getByTestId('error')).toHaveText(
      'Microphone lost. Reconnect it, then press Start.',
    );
    await released(page);
    await dropped(page);
  });

test('Skip while the sound check is analysed stays on the passage', async ({ page }) => {
  await probe(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __check?: 'sent' | 'delivered' };
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (this: Worker, ...a: unknown[]) {
      const send = () => (post as (...a: unknown[]) => void).apply(this, a);
      if ((a[0] as { type?: string })?.type !== 'check') return send();
      w.__check = 'sent';
      this.addEventListener('message', () => (w.__check = 'delivered'));
      setTimeout(send, 2000);
    } as Worker['postMessage'];
  });
  const check = () =>
    page.evaluate(() => (window as unknown as { __check?: string }).__check);
  await page.goto('./#/');
  await page.getByTestId('start-mic').click();
  await expect.poll(check, { timeout: 15_000 }).toBe('sent');
  await page.getByTestId('skip-check').click();
  await expect(page.getByTestId('start-reading')).toBeVisible();
  await expect.poll(check, { timeout: 30_000 }).toBe('delivered');
  await page.waitForTimeout(500);
  await expect(page.getByTestId('start-reading')).toBeVisible();
  await expect(page.getByTestId('check-result')).toHaveCount(0);
});
