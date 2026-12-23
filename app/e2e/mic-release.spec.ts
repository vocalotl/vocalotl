// A start that fails or is abandoned after the microphone opened, in Live and in recording: every track has ended and
// every audio context the app made is closed.
import { expect, test, type Page } from '@playwright/test';
import { untilFixtureEnds } from './support/fixture';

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

// A take that is recording goes on while the person is on another page: the navigation's Stop with the timer, and on a
// phone the "REC" badge, say so (docs/design/design-system.md).
const stopButton = (page: Page) =>
  page.getByRole('button', { name: /^Stop recording, \d+:\d\d$/ });
const badge = (page: Page) =>
  page.getByRole('status').filter({ hasText: /^REC \d+:\d\d$/ });
const WIDTHS = [
  { width: 'phone', size: { width: 390, height: 844 }, phone: true },
  { width: 'desktop', size: { width: 1280, height: 800 }, phone: false },
];
const runsElsewhere = async (page: Page, phone: boolean) => {
  await expect(stopButton(page)).toBeVisible();
  await expect(badge(page)).toHaveCount(phone ? 1 : 0);
  const at = await stopButton(page).getAttribute('aria-label');
  await expect
    .poll(() => stopButton(page).getAttribute('aria-label'))
    .not.toBe(at);
  expect((await held(page)).live).toBe(1);
};
const runsAtHome = async (page: Page) => {
  await expect(page.getByTestId('stop-reading')).toBeVisible();
  expect((await held(page)).live).toBe(1);
};

for (const w of WIDTHS)
  test(`${w.width}: a recording goes on through a link, Back, Forward and an address; Stop there saves it`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize(w.size);
    await probe(page);
    await page.goto('./#/progress');
    await page.goto('./#/');
    const t0 = Date.now();
    await page.getByTestId('start-mic').click();
    await expect(page.getByTestId('check-result')).toBeVisible({
      timeout: 30_000,
    });
    await page.getByTestId('continue').click();
    await page.getByTestId('start-reading').click();
    await page.goBack();
    await runsElsewhere(page, w.phone);
    await page.getByTestId('nav-map').click();
    await runsElsewhere(page, w.phone);
    await page.getByTestId('nav-home').click();
    await runsAtHome(page);
    await page.goBack();
    await runsElsewhere(page, w.phone);
    await page.goForward();
    await runsAtHome(page);
    await page.goto('./#/settings');
    await runsElsewhere(page, w.phone);
    await page.getByRole('button', { name: 'Vocalotl, go to Home' }).click();
    await runsAtHome(page);
    await page.goto('./#/progress');
    await runsElsewhere(page, w.phone);
    await untilFixtureEnds(page, t0);
    await stopButton(page).click();
    await expect(page).toHaveURL(/#\/session\//, { timeout: 90_000 });
    await expect(page.getByTestId('storage-status')).toContainText(
      'Recording and results saved to this browser.',
    );
    await expect(stopButton(page)).toHaveCount(0);
    await expect(badge(page)).toHaveCount(0);
    expect(await saved(page)).toBe(1);
    await released(page);
  });

for (const w of WIDTHS)
  test(`${w.width}: a microphone unplugged while the recording is on another page ends the take there`, async ({ page }) => {
    await page.setViewportSize(w.size);
    await probe(page);
    await page.goto('./#/progress');
    await page.goto('./#/');
    await toReading(page);
    await page.goBack();
    await expect(stopButton(page)).toBeVisible();
    await unplug(page);
    await expect(page.getByTestId('error')).toHaveText(
      'Microphone lost. Reconnect it, then press Start.',
    );
    await expect(page.getByTestId('error')).toBeInViewport();
    await expect(page).toHaveURL(/#\/progress$/);
    await expect(stopButton(page)).toHaveCount(0);
    await expect(badge(page)).toHaveCount(0);
    await released(page);
    await page.getByTestId('nav-home').click();
    await dropped(page);
  });

// Live and the goal screens draw no navigation, so no Stop: a recording is not left for them.
for (const hash of ['#/live', '#/goal'])
  test(`${hash} opened during a recording comes back to the running take`, async ({ page }) => {
    await probe(page);
    await page.goto('./#/progress');
    await page.goto('./#/');
    await toReading(page);
    await page.goBack();
    await page.goto(`./${hash}`);
    await expect(page).toHaveURL(/#\/$/);
    await runsAtHome(page);
    expect((await held(page)).opened).toBe(1);
  });

test('hiding the page during a recording (another tab or app, a locked phone) leaves it running', async ({ page }) => {
  await probe(page);
  await page.addInitScript(() => {
    const w = window as unknown as { __pagehides: number };
    w.__pagehides = 0;
    window.addEventListener('pagehide', () => w.__pagehides++);
  });
  await page.goto('./#/');
  await toReading(page);
  const visibility = (state: 'hidden' | 'visible') =>
    page.evaluate((v) => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => v,
      });
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => v === 'hidden',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  const cdp = await page.context().newCDPSession(page);
  await visibility('hidden');
  await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
  await cdp.send('Page.setWebLifecycleState', { state: 'active' });
  await visibility('visible');
  const other = await page.context().newPage();
  await other.bringToFront();
  await page.bringToFront();
  await other.close();
  await runsAtHome(page);
  expect(
    await page.evaluate(
      () => (window as unknown as { __pagehides: number }).__pagehides,
    ),
  ).toBe(0);
});
