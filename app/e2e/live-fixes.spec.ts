// Live: regressions found in the independent review of the first build. Each test failed before its fix.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { installFakeVoice } from './support/fakeVoice';
import { overlaps } from './support/overlap';
import { BREATHY, goalOf, seed, setGoal } from './support/seed';

const hz = async (page: Page) =>
  Number(
    (await page.getByTestId('pitch-hz').innerText()).replace(/[^\d]/g, '') || 0,
  );
const RAISE = goalOf('higher', { f0: { o: 'raise' } });
const MIX = goalOf('mix', { f0: { o: 'target', lo: 185, hi: 215 } });
const LOW = goalOf('custom', { f0: { o: 'target', lo: 65, hi: 85 } }); // widens the axis downwards, so the top band name moves up
const trace = (page: Page) => page.getByTestId('live-trace');
/** Dashed target lines that run through the message shown before a voice. */
const linesThroughMessage = (page: Page) =>
  page.evaluate(() => {
    // a text each line of the message
    const said = [
      ...document.querySelectorAll('[data-testid=live-trace] text.say'),
    ].map((e) => e.getBoundingClientRect());
    const svg = document.querySelector('[data-testid=live-trace] svg')!;
    return [...svg.querySelectorAll('line, rect')]
      .filter((e) => getComputedStyle(e).strokeDasharray !== 'none')
      .flatMap((e) => {
        const b = e.getBoundingClientRect();
        return (e.tagName === 'line' ? [b.top] : [b.top, b.bottom]).filter(
          (y) => said.some((t) => y > t.top + 1 && y < t.bottom - 1),
        );
      });
  });
/** Pairs of texts of the trace that overlap, by their drawn boxes. */
const textOverlaps = (page: Page) =>
  page.evaluate(() => {
    const ts = [
      ...document.querySelectorAll<SVGTextElement>(
        '[data-testid=live-trace] text',
      ),
    ].filter((t) => t.textContent?.trim());
    const out: string[] = [];
    for (let i = 0; i < ts.length; i++)
      for (let j = i + 1; j < ts.length; j++) {
        const a = ts[i].getBoundingClientRect();
        const b = ts[j].getBoundingClientRect();
        if (
          a.left < b.right - 1 &&
          b.left < a.right - 1 &&
          a.top < b.bottom - 1 &&
          b.top < a.bottom - 1
        )
          out.push(`${ts[i].textContent} / ${ts[j].textContent}`);
      }
    return out;
  });

const start = (page: Page) => page.getByTestId('live-start').click();

test.describe('microphone lifetime', () => {
  test('leaving Live while the microphone is still opening closes it', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    await voice.micDelay(1500);
    await start(page);
    await page.waitForTimeout(200);
    await page.goto('./#/');
    await expect
      .poll(async () => (await voice.tracks()).total, { timeout: 6000 })
      .toBe(1);
    await expect
      .poll(async () => (await voice.tracks()).live, { timeout: 6000 })
      .toBe(0);
  });

  test('leaving Live while the microphone is still opening starts no live session', async ({ page }) => {
    await page.addInitScript(() => {
      const posts: string[] = ((
        window as unknown as { __posts: string[] }
      ).__posts = []);
      const pm = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (this: Worker, ...a: unknown[]) {
        posts.push((a[0] as { type?: string })?.type ?? '?');
        return (pm as (...a: unknown[]) => void).apply(this, a);
      } as Worker['postMessage'];
    });
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    await voice.micDelay(1500);
    await start(page);
    await page.waitForTimeout(200);
    await page.goto('./#/');
    await expect
      .poll(async () => (await voice.tracks()).total, { timeout: 6000 })
      .toBe(1);
    await expect
      .poll(async () => (await voice.tracks()).live, { timeout: 6000 })
      .toBe(0);
    await page.waitForTimeout(1000);
    expect(
      await page.evaluate(
        () => (window as unknown as { __posts: string[] }).__posts,
      ),
    ).not.toContain('init');
  });

  test('a Start abandoned by hiding the page does not end the wait of the next one', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    await voice.micDelay(2000);
    await start(page);
    await page.waitForTimeout(200);
    const hidden = (is: boolean) =>
      page.evaluate((v) => {
        Object.defineProperty(document, 'hidden', {
          configurable: true,
          get: () => v,
        });
        document.dispatchEvent(new Event('visibilitychange'));
      }, is);
    await hidden(true);
    await hidden(false);
    await page.waitForTimeout(1000);
    await start(page);
    // the first request is granted now, the second is not yet
    await expect.poll(async () => (await voice.tracks()).total).toBe(1);
    await expect(page.getByTestId('live-state')).toHaveText('Starting');
    await expect(page.getByTestId('live-start')).toBeDisabled();
    await expect(page.getByTestId('live-state')).toHaveText('Listening');
    expect((await voice.tracks()).live).toBe(1);
  });

  test('leaving Live while listening closes the microphone', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    await start(page);
    await expect(page.getByTestId('live-state')).toHaveText('Listening');
    await page.goto('./#/');
    await expect.poll(async () => (await voice.tracks()).live).toBe(0);
  });

  test('start and stop five times: one live track at most, none at the end', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    for (let i = 0; i < 5; i++) {
      await (i
        ? page.getByTestId('live-again')
        : page.getByTestId('live-start')
      ).click();
      await expect(page.getByTestId('live-state')).toHaveText('Listening');
      expect((await voice.tracks()).live).toBe(1);
      await voice.set(190);
      await page.waitForTimeout(700);
      await page.getByTestId('live-stop').click();
      await expect(page.getByTestId('live-state')).not.toHaveText('Listening');
      expect((await voice.tracks()).live).toBe(0);
    }
  });

  test('an unplugged microphone stops the session and says so', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    await start(page);
    await expect(page.getByTestId('live-state')).toHaveText('Listening');
    await voice.unplug();
    await expect(page.getByTestId('live-state')).not.toHaveText('Listening');
    await expect(page.getByTestId('error')).toContainText(/microphone/i);
    await expect(
      page.getByTestId('live-start').or(page.getByTestId('live-again')),
    ).toBeVisible();
  });

  test('hiding the page stops listening; coming back needs a tap', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    await start(page);
    await expect(page.getByTestId('live-state')).toHaveText('Listening');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => true,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByTestId('live-state')).not.toHaveText('Listening');
    expect((await voice.tracks()).live).toBe(0);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => false,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByTestId('live-state')).not.toHaveText('Listening');
  });
});

for (const slow of [true, false]) {
  test(`visiting Live does not break the preload of the other screens (${slow ? 'worker still loading' : 'worker loaded'})`, async ({ page }) => {
    if (slow)
      await page.route('**/dsp.wasm', async (route) => {
        await new Promise((ok) => setTimeout(ok, 2500));
        await route.continue();
      });
    await page.goto('./#/live');
    await page.waitForTimeout(slow ? 300 : 3000);
    await page.goto('./#/settings');
    await page.goto('./#/');
    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              (window as unknown as { __preload?: { ready: boolean } })
                .__preload?.ready,
          ),
        { timeout: 20000 },
      )
      .toBe(true);
  });
}
test.describe('phone 390', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  for (const [name, f0] of [
    ['a bass voice at 75 Hz', 75],
    ['a high voice at 320 Hz', 320],
  ] as const) {
    test(`the pitch axis holds ${name}: no clamped points, the dot is inside the plot`, async ({ page }) => {
      const voice = await installFakeVoice(page);
      await seed(page, [{ id: 'a', daysAgo: 3, f0, scale: 1 }]);
      await page.goto('./#/live');
      await start(page);
      await voice.room(); // the gate needs a pause before the voice (round 4)
      await voice.set(f0);
      await expect
        .poll(() => hz(page), { timeout: 8000 })
        .toBeGreaterThan(f0 * 0.95);
      await page.waitForTimeout(600);
      await expect(page.getByTestId('live-clamp')).toHaveCount(0);
      const inside = await page.evaluate(() => {
        const svg = document
          .querySelector('[data-testid=live-trace] svg')!
          .getBoundingClientRect();
        const c = [
          ...document.querySelectorAll('[data-testid=live-trace] circle'),
        ]
          .at(-1)!
          .getBoundingClientRect();
        return c.top > svg.top + 14 && c.bottom < svg.bottom - 30;
      });
      expect(inside).toBe(true);
    });
  }

  test('the axis is fixed while listening: a glide far above it is marked at the edge, nothing is rescaled', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    await start(page);
    await voice.room(); // the gate needs a pause before the voice (round 4)
    await voice.set(190);
    await expect.poll(() => hz(page), { timeout: 8000 }).toBeGreaterThan(180);
    const bandY = () => page.locator('[data-band=fem]').getAttribute('y');
    const before = await bandY();
    await expect(page.getByTestId('live-clamp')).toHaveCount(0);
    await voice.set(480);
    await expect.poll(() => hz(page), { timeout: 8000 }).toBeGreaterThan(400);
    await page.waitForTimeout(400);
    expect(await page.getByTestId('live-clamp').count()).toBeGreaterThan(0);
    expect(await bandY()).toBe(before);
  });

  for (const start0 of [260, 80]) {
    test(`direction goal at ${start0} Hz: "Start ${start0}" is inside the plot and overlaps no other text`, async ({ page }) => {
      await installFakeVoice(page);
      await seed(page, [{ id: 'a', daysAgo: 3, f0: start0, scale: 1 }]);
      await setGoal(page, RAISE);
      await page.goto('./#/live');
      const label = page.getByTestId('start-label');
      await expect(label).toHaveText(`Start ${start0}`);
      const r = await page.evaluate(() => {
        const l = document
          .querySelector('[data-testid=start-label]')!
          .getBoundingClientRect();
        const s = document
          .querySelector('[data-testid=live-trace] svg')!
          .getBoundingClientRect();
        return { top: l.top - s.top, bottom: s.bottom - l.bottom };
      });
      expect(r.top).toBeGreaterThanOrEqual(0);
      expect(r.bottom).toBeGreaterThanOrEqual(24);
      expect(await textOverlaps(page)).toEqual([]);
    });
  }

  test('the dot is at "now" from the first second: the window is anchored at the newest reading', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    await start(page);
    await voice.room(); // the gate needs a pause before the voice (round 4)
    await voice.set(190);
    await expect.poll(() => hz(page), { timeout: 8000 }).toBeGreaterThan(180);
    await page.waitForTimeout(500);
    const gap = await page.evaluate(() => {
      const svg = document
        .querySelector('[data-testid=live-trace] svg')!
        .getBoundingClientRect();
      const c = [
        ...document.querySelectorAll('[data-testid=live-trace] circle'),
      ]
        .at(-1)!
        .getBoundingClientRect();
      return svg.right - 10 - (c.left + c.width / 2);
    });
    expect(Math.abs(gap)).toBeLessThan(14);
  });

  test('"No voice" stays inside its pill when the gap is narrow', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    await start(page);
    await voice.room(); // the gate needs a pause before the voice (round 4)
    await voice.set(190);
    await expect.poll(() => hz(page), { timeout: 8000 }).toBeGreaterThan(180);
    await page.waitForTimeout(500);
    await voice.set(0);
    await expect(page.getByTestId('live-gap-label')).toBeVisible({
      timeout: 6000,
    });
    const r = await page.evaluate(() => {
      const l = document
        .querySelector('[data-testid=live-gap-label]')!
        .getBoundingClientRect();
      const p = document
        .querySelector('[data-testid=live-gap-pill]')!
        .getBoundingClientRect();
      const s = document
        .querySelector('[data-testid=live-trace] svg')!
        .getBoundingClientRect();
      return {
        left: l.left - p.left,
        right: p.right - l.right,
        outside: p.right - s.right,
      };
    });
    expect(r.left).toBeGreaterThanOrEqual(4);
    expect(r.right).toBeGreaterThanOrEqual(4);
    expect(r.outside).toBeLessThanOrEqual(0);
  });

  test('the chip never shows Feminine for a person whose goal is a direction: it waits for the sessions', async ({ page }) => {
    await installFakeVoice(page);
    await seed(page);
    await setGoal(page, RAISE);
    await page.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { __chip: string[] }).__chip = seen;
      new MutationObserver(() => {
        const t = document
          .querySelector('[data-testid=target-chip]')
          ?.textContent?.trim();
        if (t !== undefined && seen.at(-1) !== t) seen.push(t);
      }).observe(document, {
        subtree: true,
        childList: true,
        characterData: true,
      });
    });
    await page.goto('about:blank');
    await page.goto('./#/live');
    await expect(page.getByTestId('target-chip')).toContainText('My goal');
    const seen = await page.evaluate(
      () => (window as unknown as { __chip: string[] }).__chip,
    );
    expect(seen.join('|')).not.toContain('Feminine');
  });

  test('a goal without a pitch part opens on Feminine, and the sheet offers no "Your goal"', async ({ page }) => {
    await installFakeVoice(page);
    await seed(page);
    await setGoal(page, goalOf('sc', { sc: { o: 'raise' } }));
    await page.goto('./#/live');
    await expect(page.getByTestId('target-chip')).toContainText('Feminine');
    await page.getByTestId('target-chip').click();
    await expect(page.getByTestId('target-goal')).toHaveCount(0);
    await expect(page.getByTestId('target-fem')).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('the share of time in range follows the target chosen after the take', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    await start(page);
    await voice.room(); // the gate needs a pause before the voice (round 4)
    await voice.set(190);
    await expect.poll(() => hz(page), { timeout: 8000 }).toBeGreaterThan(180);
    await page.waitForTimeout(1500);
    await page.getByTestId('live-stop').click();
    const pct = async () =>
      Number(
        (await page.getByTestId('inrange').locator('b').innerText()).replace(
          '%',
          '',
        ),
      );
    expect(await pct()).toBeGreaterThan(80);
    await page.getByTestId('target-chip').click();
    await page.getByTestId('target-masc').click();
    await page.getByTestId('target-use').click();
    expect(await pct()).toBeLessThan(20);
  });

  test('the take is released when Live is left: every object URL it made is revoked', async ({ page }) => {
    await installFakeVoice(page);
    await page.addInitScript(() => {
      const w = window as unknown as {
        __urls: { made: number; revoked: number };
      };
      w.__urls = { made: 0, revoked: 0 };
      const mk = URL.createObjectURL.bind(URL);
      const rv = URL.revokeObjectURL.bind(URL);
      URL.createObjectURL = (o) => (w.__urls.made++, mk(o));
      URL.revokeObjectURL = (u) => (w.__urls.revoked++, rv(u));
    });
    await page.goto('./#/live');
    await start(page);
    await expect(page.getByTestId('live-state')).toHaveText('Listening');
    await page.waitForTimeout(1500);
    await page.getByTestId('live-stop').click();
    await page
      .getByTestId('replay')
      .getByRole('button', { name: /Play voice: your take/ })
      .click();
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { __urls: { made: number } }).__urls.made,
        ),
      )
      .toBeGreaterThan(0);
    await page.goto('./#/');
    const u = await page.evaluate(
      () =>
        (window as unknown as { __urls: { made: number; revoked: number } })
          .__urls,
    );
    expect(u.revoked).toBe(u.made);
    await page.goto('./#/live');
    await expect(page.getByTestId('replay')).toHaveCount(0);
  });

  test('screen-reader announcements: one after a status holds, never more than one every 3 s, none while it flickers', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await page.goto('./#/live');
    await page.evaluate(() => {
      const w = window as unknown as { __ann: { t: number; s: string }[] };
      w.__ann = [];
      new MutationObserver(() => {
        const s =
          document
            .querySelector('[data-testid=live-announce]')
            ?.textContent?.trim() ?? '';
        if (s) w.__ann.push({ t: performance.now(), s });
      }).observe(document.querySelector('[data-testid=live-announce]')!, {
        subtree: true,
        childList: true,
        characterData: true,
      });
    });
    const ann = () =>
      page.evaluate(
        () =>
          (window as unknown as { __ann: { t: number; s: string }[] }).__ann,
      );
    await start(page);
    await voice.room(); // the gate needs a pause before the voice (round 4)
    await voice.set(190);
    await expect
      .poll(async () => (await ann()).length, { timeout: 8000 })
      .toBe(1);
    expect((await ann())[0].s).toMatch(/In range/);
    for (let i = 0; i < 8; i++) {
      await voice.set(i % 2 ? 190 : 120);
      await page.waitForTimeout(450);
    }
    expect((await ann()).length, 'flicker is not announced').toBe(1);
    await voice.set(120);
    await expect
      .poll(async () => (await ann()).length, { timeout: 9000 })
      .toBe(2);
    const [a, b] = await ann();
    expect(b.t - a.t).toBeGreaterThanOrEqual(2900);
    expect(b.s).toMatch(/Below/);
  });
});

test.describe('desktop 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('Hear it open: the Guide button is still clickable, and the popover covers no button', async ({ page }) => {
    await page.goto('./#/live');
    await page.getByTestId('hear-btn').click();
    await expect(page.getByTestId('hear-pop')).toBeVisible();
    const r = await page.evaluate(() => {
      const pop = document
        .querySelector('[data-testid=hear-pop]')!
        .getBoundingClientRect();
      const hit = (id: string) => {
        const b = document
          .querySelector(`[data-testid=${id}]`)!
          .getBoundingClientRect();
        return (
          pop.left < b.right &&
          b.left < pop.right &&
          pop.top < b.bottom &&
          b.top < pop.bottom
        );
      };
      const hear = document
        .querySelector('[data-testid=hear-btn]')!
        .getBoundingClientRect();
      return {
        guide: hit('guide-btn'),
        hear: hit('hear-btn'),
        below: pop.top >= hear.bottom - 1,
      };
    });
    expect(r).toEqual({ guide: false, hear: false, below: true });
    await page.getByTestId('guide-btn').click();
    await expect(page.getByTestId('guide-glide')).toBeVisible();
    await expect(page.getByTestId('hear-pop')).toHaveCount(0);
  });
});

for (const width of [320, 390])
  for (const text of [100, 200])
    test(`Hear it and Guide at ${width} px, text ${text} %: the open choices never cover their button`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('./#/live');
      await expect(page.getByTestId('guide-btn')).toBeVisible();
      await page.evaluate((t) => {
        document.documentElement.style.fontSize = `${t}%`;
      }, text);
      for (const [button, choice] of [
        ['hear-btn', 'hear-pop'],
        ['guide-btn', 'guide-glide'],
      ]) {
        await page.getByTestId(button).click();
        await expect(page.getByTestId(choice)).toBeVisible();
        const under = await page
          .getByTestId(choice)
          .evaluate(
            (e, id) =>
              e.closest('.pop')!.getBoundingClientRect().top -
              document
                .querySelector(`[data-testid=${id}]`)!
                .getBoundingClientRect().bottom,
            button,
          );
        expect(under, button).toBeGreaterThanOrEqual(0);
        expect(under, button).toBeLessThan(24);
        // the same button closes it
        await page.getByTestId(button).click();
        await expect(page.getByTestId(choice)).toHaveCount(0);
      }
    });

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`target sheet ${scheme}`, () => {
    test.use({ viewport: { width: 390, height: 844 }, colorScheme: scheme });

    test('band labels have a halo and 4.5:1 against it; a custom band hides the labels it covers', async ({ page }) => {
      await page.goto('./#/live');
      await page.getByTestId('target-chip').click();
      const labels = await page.evaluate(() => {
        const rgb = (v: string) =>
          v
            .match(/[\d.]+/g)!
            .slice(0, 3)
            .map(Number);
        const lum = (c: number[]) => {
          const f = (v: number) =>
            (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
        };
        return [
          ...document.querySelectorAll<SVGTextElement>(
            '[data-testid=target-strip] text.note',
          ),
        ].map((t) => {
          const st = getComputedStyle(t);
          const [a, b] = [lum(rgb(st.fill)), lum(rgb(st.stroke))].sort(
            (p, q) => q - p,
          );
          return {
            name: t.textContent,
            halo:
              st.paintOrder.startsWith('stroke') &&
              parseFloat(st.strokeWidth) >= 3,
            ratio: (a + 0.05) / (b + 0.05),
          };
        });
      });
      expect(labels.map((l) => l.name)).toEqual(['Masc', 'Andro', 'Fem']);
      for (const l of labels) {
        expect(l.halo, l.name ?? '').toBe(true);
        expect(l.ratio, l.name ?? '').toBeGreaterThanOrEqual(4.5);
      }
      await page.getByTestId('target-custom').click();
      await page.getByTestId('aim-range').click();
      await page.getByTestId('input-lo').fill('140');
      await page.getByTestId('input-lo').press('Tab');
      await page.getByTestId('input-hi').fill('200');
      await page.getByTestId('input-hi').press('Tab');
      const covered = await page.evaluate(() => {
        const r = [
          ...document.querySelectorAll('[data-testid=target-strip] rect'),
        ]
          .find((e) => getComputedStyle(e).strokeDasharray !== 'none')!
          .getBoundingClientRect();
        return [
          ...document.querySelectorAll('[data-testid=target-strip] text.note'),
        ]
          .filter((t) => {
            const b = t.getBoundingClientRect();
            return b.left < r.right && r.left < b.right;
          })
          .map((t) => t.textContent);
      });
      expect(covered).toEqual([]);
    });
  });
}

test.describe('target sheet custom range', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  const open = async (page: Page) => {
    await page.goto('./#/live');
    await page.getByTestId('target-chip').click();
    await page.getByTestId('target-custom').click();
    await page.getByTestId('aim-range').click();
  };

  test('typed values outside the axis or crossing the other end are reverted', async ({ page }) => {
    await open(page);
    const lo = page.getByTestId('input-lo');
    const hi = page.getByTestId('input-hi');
    const [a, b] = [await lo.inputValue(), await hi.inputValue()];
    for (const [box, bad] of [
      [lo, '9999'],
      [lo, '10'],
      [hi, '3'],
      [hi, '9999'],
      [lo, '250'],
      [hi, ''],
    ] as const) {
      await box.fill(bad);
      await box.press('Tab');
      expect(await lo.inputValue()).toBe(a);
      expect(await hi.inputValue()).toBe(b);
    }
    await expect(page.getByTestId('handle-lo')).toHaveAttribute(
      'aria-valuenow',
      a,
    );
  });

  test('the inputs and the handles share the axis limits', async ({ page }) => {
    await open(page);
    const min = await page.getByTestId('input-lo').getAttribute('min');
    const max = await page.getByTestId('input-hi').getAttribute('max');
    expect(
      await page.getByTestId('handle-lo').getAttribute('aria-valuemin'),
    ).toBe(min);
    expect(
      await page.getByTestId('handle-hi').getAttribute('aria-valuemax'),
    ).toBe(max);
  });

  test('a cancelled pointer ends the drag', async ({ page }) => {
    await open(page);
    const r = await page.evaluate(async () => {
      HTMLElement.prototype.setPointerCapture = () => {};
      const h = document.querySelector<HTMLElement>('[data-testid=handle-lo]')!;
      const box = h.getBoundingClientRect();
      const wait = () => new Promise((ok) => setTimeout(ok, 50));
      const fire = async (type: string, x: number) => {
        h.dispatchEvent(
          new PointerEvent(type, { pointerId: 7, clientX: x, bubbles: true }),
        );
        await wait();
      };
      const val = () => h.getAttribute('aria-valuenow');
      const start = val();
      await fire('pointerdown', box.left + 22);
      await fire('pointermove', box.left - 10);
      const moved = val();
      await fire('pointercancel', box.left - 10);
      await fire('pointermove', box.left + 60);
      return { start, moved, after: val() };
    });
    expect(r.moved, 'dragging moves the handle').not.toBe(r.start);
    expect(r.after, 'after a cancel it no longer follows the pointer').toBe(
      r.moved,
    );
  });

  test('the focus ring is on the 24 px knob, not the 44 px hit area; the summary has a chevron', async ({ page }) => {
    await open(page);
    await page.getByTestId('handle-lo').focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    const o = await page.evaluate(() => {
      const h = document.querySelector<HTMLElement>('[data-testid=handle-lo]')!;
      const k = h.querySelector('span')!;
      return {
        hit: getComputedStyle(h).outlineStyle,
        knob: getComputedStyle(k).outlineStyle,
        w: k.getBoundingClientRect().width,
      };
    });
    expect(o.hit).toBe('none');
    expect(o.knob).toBe('solid');
    expect(o.w).toBe(24);
    await expect(page.locator('details.text summary svg')).toBeVisible();
    const marker = await page.evaluate(
      () =>
        getComputedStyle(document.querySelector('details.text summary')!)
          .listStyleType,
    );
    expect(marker).toBe('none');
  });

  test('accessible', async ({ page }) => {
    await open(page);
    const r = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});

test('a long microphone name is shortened on the button, in full in its title', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await installFakeVoice(page);
  await page.addInitScript(() => {
    const md = navigator.mediaDevices;
    const get = md.getUserMedia.bind(md);
    md.getUserMedia = async (c) => {
      const s = await get(c);
      Object.defineProperty(s.getAudioTracks()[0], 'label', {
        value:
          'Default - External Microphone with a Very Long Vendor Name (046d:0825)',
      });
      return s;
    };
  });
  await page.goto('./#/live');
  await start(page);
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await page.getByTestId('live-stop').click();
  const b = page.getByTestId('mic-picker');
  await expect(b).toContainText('External Microphone');
  await expect(b).not.toContainText('Default');
  await expect(b).not.toContainText('046d');
  await expect(b).toHaveAttribute(
    'title',
    /Default - External Microphone with a Very Long Vendor Name/,
  );
  const w = await b.evaluate((e) => ({
    r: e.getBoundingClientRect().right,
    vw: innerWidth,
  }));
  expect(w.r).toBeLessThanOrEqual(w.vw);
});

// Review of the live breathiness worker (2026-12-22). Each test failed before its fix.
type Broken = { __broken: string[]; __initDelay: number };
/** Workers whose script name holds one of `__broken` get a script that is not there; `__initDelay` holds back every `init`. */
const faults = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as Broken & { Worker: typeof Worker };
    w.__broken = [];
    w.__initDelay = 0;
    const W = w.Worker;
    w.Worker = class extends W {
      constructor(u: string | URL, o?: WorkerOptions) {
        super(
          w.__broken.some((b) => String(u).includes(b))
            ? new URL('./not-there.js', u)
            : u,
          o,
        );
      }
      postMessage(...a: unknown[]) {
        const post = () =>
          (super.postMessage as (...a: unknown[]) => void)(...a);
        if ((a[0] as { type?: string })?.type === 'init' && w.__initDelay)
          setTimeout(post, w.__initDelay);
        else post();
      }
    } as typeof Worker;
  });
const broken = (page: Page, names: string[]) =>
  page.addInitScript(
    // until `fix`, also over a reload
    (n) =>
      void (
        sessionStorage.getItem('fixed') ||
        ((window as unknown as Broken).__broken = n)
      ),
    names,
  );
const fix = (page: Page) =>
  page.evaluate(() => {
    sessionStorage.setItem('fixed', '1');
    (window as unknown as Broken).__broken = [];
  });

test('a breathiness worker that fails does not keep Live from starting, and is tried again at the next Start', async ({ page }) => {
  const voice = await installFakeVoice(page, { noise: ['white', 0.0005] });
  await faults(page);
  await broken(page, ['livebreath']);
  await seed(page, BREATHY);
  await page.goto('./#/live');
  await start(page);
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await voice.room();
  await voice.set(190);
  await expect.poll(() => hz(page), { timeout: 8000 }).toBeGreaterThan(185);
  await expect(page.getByTestId('lane-breathiness')).toHaveAttribute(
    'data-state',
    'none',
  );
  await expect(page.getByTestId('error')).toHaveCount(0);
  await page.getByTestId('live-stop').click();
  await fix(page);
  await page.getByTestId('live-again').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await page.waitForTimeout(1000);
  await voice.set(0);
  await page.waitForTimeout(800);
  await voice.set(190);
  await expect(page.getByTestId('lane-breathiness')).toHaveAttribute(
    'data-state',
    'reading',
    { timeout: 20000 },
  );
});

test('a pitch worker that fails ends Start: the microphone closed, an error and Reload; then Start works', async ({ page }) => {
  const voice = await installFakeVoice(page);
  await faults(page);
  await broken(page, ['livepitch']);
  await page.goto('./#/live');
  await start(page);
  await expect(page.getByTestId('error')).toContainText('Live could not start');
  await expect(page.getByTestId('error')).toContainText('Reload the page.');
  await expect(page.getByTestId('live-state')).toHaveText('Not started');
  await expect.poll(async () => (await voice.tracks()).live).toBe(0);
  await expect(page.getByTestId('live-start')).toHaveCount(0);
  await expect(page.getByTestId('live-reload')).toBeFocused();
  await fix(page);
  await page.getByTestId('live-reload').click();
  await expect(page.getByTestId('live-state')).toHaveText('Ready');
  await start(page);
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await expect(page.getByTestId('error')).toHaveCount(0);
});

test('the microphone goes away while Start is still waiting: Live does not say Listening afterwards', async ({ page }) => {
  const voice = await installFakeVoice(page);
  await faults(page);
  await page.addInitScript(
    () => void ((window as unknown as Broken).__initDelay = 1500),
  );
  await page.goto('./#/live');
  await start(page);
  await expect(page.getByTestId('live-state')).toHaveText('Starting');
  await expect.poll(async () => (await voice.tracks()).total).toBe(1);
  await page.waitForTimeout(300);
  await voice.unplug();
  await expect(page.getByTestId('error')).toContainText('Microphone lost');
  await page.waitForTimeout(2500);
  await expect(page.getByTestId('live-state')).toHaveText('Stopped');
  await expect(page.getByTestId('live-stop')).toHaveCount(0);
});

// Narrow screens: the message in the chart before a voice, and the pill when the voice stops, stay clear of the band names.
for (const width of [320, 360, 390, 1280])
  for (const scheme of ['light', 'dark'] as const)
    test(`chart messages at ${width} px, ${scheme}, cover no label`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width, height: 800 });
      const voice = await installFakeVoice(page);
      const chart = trace(page);
      const clear = async (where: string) => {
        expect(await textOverlaps(page), where).toEqual([]);
        // by design the trace and the hatch over the newest seconds lie over the band names; the pill must not
        expect(
          await overlaps(chart, 'circle, path, [data-testid=live-gap]'),
          where,
        ).toEqual([]);
      };
      for (const goal of [null, RAISE, MIX, LOW]) {
        await page.goto('./#/');
        if (goal) await setGoal(page, goal);
        await page.goto('./#/live');
        await expect(
          chart.getByText('Speak and your pitch appears'),
        ).toBeVisible();
        await clear(`before Start, ${goal?.name ?? 'no goal'}`);
        // on a wide chart the message ends before the band names and keeps its place
        if (width < 640)
          expect(
            await linesThroughMessage(page),
            goal?.name ?? 'no goal',
          ).toEqual([]);
      }
      await start(page);
      await voice.room();
      await voice.set(190);
      await expect.poll(() => hz(page)).toBeGreaterThan(0);
      await voice.set(0);
      await expect(page.getByTestId('live-gap-label')).toHaveText('No voice');
      await clear('No voice, low axis');
    });
