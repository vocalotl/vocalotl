// Live (M4c redesign): the one live screen, with a synthetic microphone of known pitch. Layout, contrast, touch targets,
// hover, reduced motion, target and guide, replay, privacy. The layout checks follow docs/design/mockups/live.test.cjs.
// Screenshots go to LIVE_SHOTS when it is set.
import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  test,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { goalOf, seed, setGoal } from './support/seed';
import { installFakeVoice, wavTone } from './support/fakeVoice';

const SHOTS = process.env.LIVE_SHOTS;
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

async function axe(page: Page, where: string) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'])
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

function watch(context: BrowserContext) {
  const seen: { url: URL; method: string; body: string | null }[] = [];
  context.on('request', (r) => {
    if (!/^https?:/.test(r.url())) return;
    seen.push({
      url: new URL(r.url()),
      method: r.method(),
      body: r.postData(),
    });
  });
  return seen;
}

const stored = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string>((ok) => {
        const ls = JSON.stringify(Object.entries(localStorage).sort());
        const req = indexedDB.open('vocalotl');
        req.onerror = () => ok(ls + '|no-db');
        req.onsuccess = () => {
          const db = req.result;
          const names = [...db.objectStoreNames];
          const counts: Record<string, number> = {};
          let left = names.length;
          if (!left) return ok(ls + '|empty');
          for (const n of names) {
            const c = db.transaction(n).objectStore(n).count();
            c.onsuccess = () => {
              counts[n] = c.result;
              if (!--left) {
                db.close();
                ok(ls + '|' + JSON.stringify(counts));
              }
            };
          }
        };
      }),
  );

const hz = async (page: Page) =>
  Number(
    (await page.getByTestId('pitch-hz').innerText()).replace(/[^\d]/g, '') || 0,
  );
const live = async (page: Page, h = 190) => {
  const voice = await installFakeVoice(page);
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await voice.room();
  await voice.set(h);
  await expect.poll(() => hz(page), { timeout: 8000 }).toBeGreaterThan(h - 5);
  return voice;
};
/// How long a drawn run is (s): its width on the trace, whose plot is 10 s wide between margins of 34 and 10 px (LiveTrace.svelte).
const seconds = (path: Locator) =>
  path
    .evaluate(
      (e: SVGPathElement) =>
        (10 * e.getBBox().width) /
        (e.ownerSVGElement!.viewBox.baseVal.width - 44),
    )
    .catch(() => 0);
const HIGHER = goalOf('higher', {
  f0: { o: 'raise' },
  p90: { o: 'ignore' },
  var: { o: 'ignore' },
  sc: { o: 'ignore' },
});
const MIX = goalOf('mix', {
  f0: { o: 'target', lo: 185, hi: 215 },
  p90: { o: 'ignore' },
  var: { o: 'ignore' },
  sc: { o: 'ignore' },
});

/// Positions and sizes of the parts that must not move when the state changes.
const layout = (page: Page) =>
  page.evaluate(() =>
    [
      '[data-testid=pitch-now]',
      '.phead',
      '[data-testid=live-pill-slot]',
      '.num1',
      '[data-testid=live-trace]',
      '.lvctl',
      '.dock',
    ]
      .map((s) => {
        const r = document.querySelector(s)!.getBoundingClientRect();
        return `${s}:${Math.round(r.top)}:${Math.round(r.height)}`;
      })
      .join(' '),
  );

test.describe('phone 390', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('ready: pitch meter first, above the dock, Start, nothing recorded, accessible', async ({ page }) => {
    await page.goto('./#/live');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Live');
    await expect(page.getByTestId('live-state')).toHaveText('Ready');
    await expect(page.getByText('Nothing is saved.')).toBeVisible();
    await expect(page.getByTestId('live-start')).toBeVisible();
    await expect(page.getByTestId('lane-breathiness')).toBeVisible();
    await expect(page.getByText(/resonance|weight/i)).toHaveCount(0);
    await expect(page.getByTestId('target-chip')).toContainText('Feminine');
    const r = await page.evaluate(() => ({
      dock: document.querySelector('.dock')!.getBoundingClientRect().top,
      cardTop: document
        .querySelector('[data-testid=pitch-now]')!
        .getBoundingClientRect().top,
      cardBottom: document
        .querySelector('[data-testid=pitch-now]')!
        .getBoundingClientRect().bottom,
    }));
    expect(r.cardBottom).toBeLessThanOrEqual(r.dock);
    expect(r.cardTop).toBeLessThan(160);
    await expect(
      page.locator('[role=radiogroup][aria-label="Target range"]'),
    ).toHaveCount(0);
    await shot(page, 'ready-390');
    await axe(page, 'live ready');
  });

  test('live: reads a steady voice, one status pill, dotted line while unsure, no Voice pill', async ({ page }) => {
    const voice = await live(page, 190);
    expect(await hz(page)).toBeLessThan(195);
    await expect(page.getByTestId('live-pill')).toHaveCount(1);
    await expect(page.getByTestId('live-pill')).toHaveText('In range');
    await expect(page.getByText(/^Voice( heard)?$/)).toHaveCount(0);
    // drawn: a solid run at least 1 s long on the 10 s time axis (a steady voice's smoothed line can be exactly flat, a box 0 px high,
    // which Playwright calls hidden)
    const ok = page
      .getByTestId('live-trace')
      .locator('path[data-run=ok]')
      .first();
    await expect.poll(() => seconds(ok)).toBeGreaterThan(1);
    await expect(ok).toHaveCSS('visibility', 'visible');
    await voice.set(260);
    await expect(page.getByTestId('live-pill')).toHaveText('Above', {
      timeout: 6000,
    });
    await shot(page, 'live-390');
    await axe(page, 'live');
  });

  test('layout is identical while live and while silent; nothing is inserted; no banner', async ({ page }) => {
    const voice = await live(page, 190);
    const a = await layout(page);
    await voice.set(0);
    await expect(page.getByTestId('live-gap')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('live-trace')).toContainText('No voice');
    expect(await layout(page)).toBe(a);
    await expect(page.getByTestId('live-pill')).toHaveCount(0);
    await expect(page.locator('.banner, [role=note]')).toHaveCount(0);
    await shot(page, 'silent-390');
    await axe(page, 'live silent');
    await voice.set(190);
    await expect(page.getByTestId('live-gap')).toHaveCount(0, {
      timeout: 6000,
    });
    expect(await layout(page)).toBe(a);
  });

  test('one quiet status region; the value is not live; announced after the status holds', async ({ page }) => {
    await live(page, 190);
    await expect(page.locator('[aria-live]')).toHaveCount(0);
    await expect(page.locator('[role=status]')).toHaveCount(1);
    await expect(page.getByTestId('live-announce')).toHaveText('In range', {
      timeout: 8000,
    });
    expect(
      await page
        .getByTestId('live-announce')
        .evaluate((e) => e.getBoundingClientRect().width),
      'visually hidden',
    ).toBeLessThanOrEqual(1);
  });

  test('touch targets are at least 44 px: ready, Hear it open, Guide open, done, target sheet and Custom', async ({ page }) => {
    const small = () =>
      page.evaluate(() =>
        [
          ...document.querySelectorAll(
            'button, a, input, [role=slider], summary',
          ),
        ]
          .filter(
            (e) => !e.closest('.vh') && e.getBoundingClientRect().width > 0,
          )
          .map((e) => {
            const r = e.getBoundingClientRect();
            return [
              e.getAttribute('aria-label') ||
                e.textContent?.trim() ||
                e.tagName,
              Math.round(r.width),
              Math.round(r.height),
            ] as const;
          })
          .filter((x) => x[1] < 44 || x[2] < 44),
      );
    await installFakeVoice(page);
    await page.goto('./#/live');
    expect(await small(), 'ready').toEqual([]);
    await page.getByTestId('hear-btn').click();
    await expect(page.getByTestId('hear-pop')).toBeVisible();
    expect(await small(), 'hear').toEqual([]);
    await page.getByTestId('guide-btn').click();
    expect(await small(), 'guide').toEqual([]);
    await page.keyboard.press('Escape');
    await page.getByTestId('target-chip').click();
    expect(await small(), 'sheet').toEqual([]);
    await page.getByTestId('target-custom').click();
    expect(await small(), 'custom').toEqual([]);
    await page.getByTestId('target-use').click();
    await page.getByTestId('live-start').click();
    await expect(page.getByTestId('live-state')).toHaveText('Listening');
    await page.waitForTimeout(500);
    await page.getByTestId('live-stop').click();
    await expect(page.getByTestId('replay')).toBeVisible();
    expect(await small(), 'done').toEqual([]);
  });

  test('no hover response on anything that is not clickable', async ({ page }) => {
    await live(page, 190);
    await page.getByTestId('live-stop').click();
    await expect(page.getByTestId('replay')).toBeVisible();
    const sels = [
      '[data-testid=pitch-now]',
      '.phead',
      '[data-testid=live-pill-slot]',
      '.num1',
      '[data-testid=live-trace]',
      '[data-testid=replay]',
      '[data-testid=inrange] .bar',
    ];
    for (const sel of sels) {
      const el = page.locator(sel).first();
      const get = () =>
        el.evaluate((e) => {
          const c = getComputedStyle(e);
          return [
            c.backgroundColor,
            c.boxShadow,
            c.transform,
            c.cursor,
            c.color,
            c.borderColor,
          ].join('|');
        });
      const a = await get();
      await el.hover();
      await page.waitForTimeout(250);
      expect(await get(), `hover on ${sel}`).toBe(a);
    }
  });

  test('Guide draws a glide-up or a hold line on the trace; pressing it again removes it', async ({ page }) => {
    await live(page, 190);
    await page.getByTestId('guide-btn').click();
    await page.getByTestId('guide-glide').click();
    const svg = page.getByTestId('live-trace');
    await expect(svg.locator('[data-guide=glide]')).toHaveCount(1);
    await expect(svg).toContainText('Glide up');
    await page.getByTestId('guide-hold').click();
    await expect(svg.locator('[data-guide=hold]')).toHaveCount(1);
    await expect(svg).toContainText('Hold');
    await expect(svg.locator('[data-guide=glide]')).toHaveCount(0);
    await shot(page, 'guide-390');
    await page.getByTestId('guide-hold').click();
    await expect(svg.locator('[data-guide]')).toHaveCount(0);
  });

  test('Hear it works before Start: a tone at the middle of the target, and the voice by rule', async ({ page }) => {
    await page.route('**/clips/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'audio/wav',
        body: wavTone(190, 2),
      }),
    );
    await page.goto('./#/live');
    await page.getByTestId('hear-btn').click();
    const pop = page.getByTestId('hear-pop');
    await expect(pop).toContainText('Tone');
    await expect(pop).toContainText('201 Hz'); // the middle of 175 to 230 Hz
    await pop.getByRole('button', { name: /tone/i }).click();
    await expect(
      pop.getByRole('button', { name: /^Stop voice/ }),
    ).toBeVisible();
    await shot(page, 'hear-390');
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
  });

  test('the target sheet: presets, Custom, No target; Use applies, the close button drops, the goal is never changed', async ({ page }) => {
    await seed(page);
    await setGoal(page, HIGHER);
    const goalBefore = await page.evaluate(() =>
      localStorage.getItem('vocalotl-goal'),
    );
    await page.goto('./#/live');
    await expect(page.getByTestId('target-chip')).toContainText('My goal');
    await page.getByTestId('target-chip').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Target');
    await expect(page.getByTestId('target-goal')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await shot(page, 'target-390');
    await axe(page, 'target sheet');
    await page.getByTestId('target-masc').click();
    await page.getByTestId('target-use').click();
    await expect(page.getByTestId('target-chip')).toContainText('Masculine');
    expect(
      await page.evaluate(() => localStorage.getItem('vocalotl-goal')),
    ).toBe(goalBefore);
    // closing the sheet drops what was chosen in it
    await page.getByTestId('target-chip').click();
    await page.getByTestId('target-none').click();
    await page.getByTestId('focus-close').click();
    await expect(page.getByTestId('target-chip')).toContainText('Masculine');
    // Custom: a range typed in Hz
    await page.getByTestId('target-chip').click();
    await page.getByTestId('target-custom').click();
    await expect(page.getByTestId('aim-range')).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.getByTestId('input-lo').fill('160');
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('handle-lo')).toHaveAttribute(
      'aria-valuenow',
      '160',
    );
    for (const t of ['Lowest pitch', 'Highest pitch']) {
      const hidden = await page
        .locator('label span.sr-only', { hasText: t })
        .evaluate((e) => e.getBoundingClientRect().width);
      expect(
        hidden,
        `${t} label is for screen readers only`,
      ).toBeLessThanOrEqual(1);
    }
    await page.getByTestId('handle-hi').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('handle-hi')).toHaveAttribute(
      'aria-valuenow',
      '201',
    );
    await shot(page, 'target-custom-390');
    await axe(page, 'target custom');
    await page.getByTestId('target-use').click();
    await expect(page.getByTestId('target-chip')).toContainText('Custom');
    // No target: no pill
    await page.getByTestId('target-chip').click();
    await page.getByTestId('target-none').click();
    await page.getByTestId('target-use').click();
    await expect(page.getByTestId('target-chip')).toContainText('No target');
  });

  test('a direction goal is a start line and a shaded side, with Above start; a range goal is one band', async ({ page }) => {
    const voice = await installFakeVoice(page);
    await seed(page);
    await setGoal(page, HIGHER);
    await page.goto('./#/live');
    await page.getByTestId('live-start').click();
    await expect(page.getByTestId('live-state')).toHaveText('Listening');
    await voice.room();
    await voice.set(230);
    await expect(page.getByTestId('live-pill')).toHaveText('Above start', {
      timeout: 8000,
    });
    await expect(page.getByTestId('live-trace')).toContainText('Start 190');
    await shot(page, 'goal-direction-390');
    await voice.set(150);
    await expect(page.getByTestId('live-pill')).toHaveText('Below start', {
      timeout: 8000,
    });
    await page.getByTestId('live-stop').click();
    await setGoal(page, MIX);
    await page.goto('./#/live');
    await expect(page.getByTestId('target-chip')).toContainText('My mix');
    await expect(page.getByTestId('live-trace')).not.toContainText('Start ');
  });

  test('after Stop: replay of the take, the share of voiced time in range, and the example', async ({ page }) => {
    await page.route('**/clips/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'audio/wav',
        body: wavTone(190, 2),
      }),
    );
    const voice = await live(page, 190);
    await page.waitForTimeout(1200);
    await voice.set(0);
    await page.waitForTimeout(1500);
    await page.getByTestId('live-stop').click();
    const rep = page.getByTestId('replay');
    await expect(rep).toContainText('Last 60 s');
    await expect(rep).toContainText('In range');
    await expect(page.getByTestId('live-state')).toHaveText('Done');
    expect(
      await hz(page),
      'the last reading stays on screen after Stop',
    ).toBeGreaterThan(180);
    await expect(page.getByTestId('live-pill')).toHaveText('In range');
    const pct = Number(
      (await page.getByTestId('inrange').locator('b').innerText()).replace(
        '%',
        '',
      ),
    );
    expect(pct).toBeGreaterThan(80); // voiced time only: the silent seconds do not count against it
    await expect(
      page.getByTestId('inrange').getByRole('img'),
    ).toHaveAccessibleName(
      /In range \d+ percent of the time you were speaking/,
    );
    await expect(
      rep.getByRole('button', { name: /Play voice: your take/ }),
    ).toBeVisible();
    await expect(
      rep.getByRole('button', { name: /Play voice: the example/ }),
    ).toBeVisible();
    await shot(page, 'done-390');
    await axe(page, 'live done');
    await page.getByTestId('live-again').click();
    await expect(page.getByTestId('live-state')).toHaveText('Listening');
    await expect(page.getByTestId('replay')).toHaveCount(0);
  });

  test('a microphone that is blocked is explained, not a blank screen', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () =>
        Promise.reject(
          new DOMException('Permission denied', 'NotAllowedError'),
        );
    });
    await page.goto('./#/live');
    await page.getByTestId('live-start').click();
    await expect(page.getByTestId('error')).toContainText('Microphone blocked');
    await expect(page.getByTestId('live-state')).toHaveText('Not started');
  });

  test('reduced motion: nothing animates on the Live screen', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await live(page, 190);
    await page.getByTestId('hear-btn').click();
    const n = await page.evaluate(
      () =>
        [...document.querySelectorAll('main *, .dock *')].filter((e) => {
          const c = getComputedStyle(e);
          return (
            parseFloat(c.transitionDuration) > 0 ||
            parseFloat(c.animationDuration) > 0
          );
        }).length,
    );
    expect(n).toBe(0);
  });
});

for (const scheme of ['light', 'dark'] as const) {
  test(`band labels and the pill have at least 4.5:1 contrast, ${scheme}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: scheme });
    await seed(page);
    await setGoal(page, HIGHER);
    for (const pick of [null, 'masc', 'andro', 'fem']) {
      await page.goto('./#/live');
      if (pick) {
        await page.getByTestId('target-chip').click();
        await page.getByTestId(`target-${pick}`).click();
        await page.getByTestId('target-use').click();
      }
      const res = await page.evaluate(() => {
        const rgba = (s: string) => {
          const m = s.match(/[\d.]+/g)!.map(Number);
          return [m[0], m[1], m[2], m[3] ?? 1];
        };
        const lum = (c: number[]) => {
          const f = (v: number) =>
            (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
          return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
        };
        const ratio = (a: number[], b: number[]) => {
          const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
          return (x + 0.05) / (y + 0.05);
        };
        const col = (v: string) => {
          const i = document.createElement('i');
          i.style.color = v;
          document.body.append(i);
          const c = rgba(getComputedStyle(i).color);
          i.remove();
          return c;
        };
        const bg = rgba(
          getComputedStyle(document.querySelector('[data-testid=pitch-now]')!)
            .backgroundColor,
        );
        let worst = 99;
        let n = 0;
        for (const t of document.querySelectorAll<SVGTextElement>(
          '[data-testid=live-trace] :is(text.name, text.note)',
        )) {
          const tb = t.getBBox();
          const cx = tb.x + tb.width / 2;
          const cy = tb.y + tb.height / 2;
          let under = bg.slice(0, 3);
          for (const r of [
            ...t.ownerSVGElement!.querySelectorAll<SVGRectElement>('rect'),
          ].filter((q) => {
            const b = q.getBBox();
            return (
              cx >= b.x &&
              cx <= b.x + b.width &&
              cy >= b.y &&
              cy <= b.y + b.height
            );
          })) {
            const f = getComputedStyle(r).fill;
            if (f.startsWith('url')) {
              const s3 = col('var(--surface-3)');
              const tm = col('var(--text-muted)');
              const al = r.dataset.sel === '1' ? 0.55 : 0.3;
              under = s3.slice(0, 3).map((u, i) => u * (1 - al) + tm[i] * al);
            } else {
              const c = rgba(f);
              const a =
                c[3] * (parseFloat(getComputedStyle(r).fillOpacity) || 1);
              under = under.map((u, i) => u * (1 - a) + c[i] * a);
            }
          }
          if (t.classList.contains('note')) under = bg.slice(0, 3);
          worst = Math.min(worst, ratio(rgba(getComputedStyle(t).fill), under));
          n++;
        }
        return { worst, n };
      });
      expect(res.n, `${scheme} ${pick}`).toBeGreaterThanOrEqual(3);
      expect(
        res.worst,
        `${scheme} ${pick} worst label contrast`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test.describe('desktop 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('controls on the left with their words, the meter on the right; everything above the dock; accessible', async ({ page }) => {
    await live(page, 190);
    const r = await page.evaluate(() => ({
      ctl: document.querySelector('.lvctl')!.getBoundingClientRect(),
      met: document.querySelector('.lvmeter')!.getBoundingClientRect(),
      dock: document.querySelector('.dock')!.getBoundingClientRect().top,
      lbl: getComputedStyle(document.querySelector('.iconbtn .lbl')!).display,
    }));
    expect(r.ctl.right).toBeLessThanOrEqual(r.met.left);
    expect(r.met.width).toBeGreaterThan(600);
    expect(r.met.bottom).toBeLessThanOrEqual(r.dock);
    expect(r.lbl).not.toBe('none');
    await shot(page, 'live-1440');
    await axe(page, 'live 1440');
    await page.getByTestId('live-stop').click();
    await shot(page, 'done-1440');
    await page.getByTestId('target-chip').click();
    await shot(page, 'target-1440');
    await axe(page, 'target 1440');
    await page.getByTestId('target-custom').click();
    await shot(page, 'target-custom-1440');
    await axe(page, 'target custom 1440');
  });

  test('dark theme screens', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await live(page, 190);
    await shot(page, 'live-dark-1440');
    await axe(page, 'live dark');
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, 'live-dark-390');
  });
});

test('Live: no request beyond the site, nothing stored, works offline once loaded, latency measured', async ({ page, context, baseURL }) => {
  const seen = watch(context);
  const voice = await installFakeVoice(page);
  await page.goto('./#/live');
  await expect(page.getByTestId('live-start')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect
    .poll(() => seen.some((r) => /dsp\.wasm$/.test(r.url.pathname)))
    .toBe(true);
  await page.waitForTimeout(500);
  const before = await stored(page);
  const n0 = seen.length;
  await context.setOffline(true);
  await page.getByTestId('live-start').click();
  await voice.room();
  await voice.set(190);
  await expect.poll(() => hz(page), { timeout: 5000 }).toBeGreaterThan(186);
  for (let f = 190; f <= 230; f += 4) await voice.play([[f, 100]]);
  await page.waitForTimeout(500);
  const lat = await page.evaluate(() =>
    performance
      .getEntriesByName('vl-live-latency')
      .map((e) => e.duration)
      .sort((a, b) => a - b),
  );
  expect(lat.length).toBeGreaterThan(20);
  expect(lat[lat.length >> 1]).toBeLessThan(150);
  await page.getByTestId('live-stop').click();
  await expect(page.getByTestId('replay')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await context.setOffline(false);
  expect(seen.slice(n0)).toEqual([]);
  const base = new URL(baseURL!);
  for (const r of seen) {
    expect(r.url.origin).toBe(base.origin);
    expect(r.method).toBe('GET');
    expect(r.url.search).toBe('');
    expect(r.body).toBeNull();
  }
  expect(await stored(page)).toBe(before);
});

const okFrames = (fr: { f: number; st: string }[]) =>
  fr.filter((f) => f.st === 'ok');

test('speech-like syllables: each is drawn at once, no dotted run, nothing already drawn is redrawn', async ({ page }) => {
  const voice = await installFakeVoice(page);
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await page.waitForTimeout(500);
  await voice.syllables([190, 254, 150, 220, 170, 240, 160, 230], 250, 120);
  const l = await voice.live();
  expect(okFrames(l.frames).length).toBeGreaterThan(120);
  expect(l.changed).toBe(0);
  await expect(
    page.getByTestId('live-trace').locator('path[data-run=unsure]'),
  ).toHaveCount(0);
  await page.getByTestId('live-stop').click();
});

// Round 4 (docs/research/prereg-live-pitch-round4.md): the gate keeps a room's noise off the pitch line from the first frame. The bound
// is round 3's: the registered ratio of noise drawn as voice, gated to ungated (3.5 % to 15.3 %), times the 3.6 % the ungated line
// draws of this pink noise: 0.8 %. Frames 0-900 are counted (two loops of the 4 s noise), the first second included: before round 4
// the line drew a burst of 12-14 frames there in some runs, before the noise floor existed (fixed by `floorFirst`).
for (const kind of ['white', 'pink', 'brown'] as const)
  test(`${kind} noise alone is drawn in under 0.8 % of frames from the start; a voice over it is drawn`, async ({ page }) => {
    const voice = await installFakeVoice(page, { noise: [kind, 0.01] });
    await page.goto('./#/live');
    await page.getByTestId('live-start').click();
    await expect(page.getByTestId('live-state')).toHaveText('Listening');
    await expect
      .poll(async () => (await voice.live()).frames.length, { timeout: 60_000 })
      .toBeGreaterThanOrEqual(900);
    const fr = (await voice.live()).frames.slice(0, 900);
    expect(fr[0].i).toBe(0);
    const drawn = fr.filter((x) => x.st !== 'gap');
    expect(
      drawn.length / fr.length,
      JSON.stringify(drawn.slice(0, 20)),
    ).toBeLessThan(0.008);
    await voice.set(190);
    await expect.poll(() => hz(page), { timeout: 8000 }).toBeGreaterThan(185);
    await expect(
      page.getByTestId('live-trace').locator('path[data-run=ok]'),
    ).not.toHaveCount(0);
    await page.getByTestId('live-stop').click();
  });

// Round 4's gate waits for a pause to learn the room's level, at most 1 s (`floorFirst`, `floorWaitS`; the amendment of 2026-12-22 in
// docs/research/prereg-live-pitch-round4.md). Before the cap a voice that never paused was never drawn and the trace said "No voice".
test('a voice already sounding when the microphone opens is drawn from 1 s on, through a 12 s hold; "No voice" does not stay', async ({ page }) => {
  const voice = await installFakeVoice(page, { hz: 190 });
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await expect.poll(() => hz(page), { timeout: 8000 }).toBeGreaterThan(185);
  await expect(page.getByTestId('live-gap')).toHaveCount(0);
  const gaps: number[] = [];
  for (let k = 0; k < 40; k++) {
    gaps.push(await page.getByTestId('live-gap').count());
    await page.waitForTimeout(250);
  }
  expect(gaps.filter((n) => n > 0)).toEqual([]);
  await expect(page.getByTestId('live-trace')).not.toContainText('No voice');
  await expect
    .poll(async () => (await voice.live()).frames.length)
    .toBeGreaterThan(1200);
  const fr = (await voice.live()).frames;
  expect(fr.slice(0, 100).filter((x) => x.st !== 'gap')).toEqual([]);
  const rest = fr.slice(115);
  expect(
    rest.filter((x) => x.st === 'ok' && Math.abs(x.f - 190) < 3).length /
      rest.length,
  ).toBeGreaterThan(0.95);
  expect(
    await seconds(
      page.getByTestId('live-trace').locator('path[data-run=ok]').last(),
    ),
  ).toBeGreaterThan(8);
  await page.getByTestId('live-stop').click();
});

// "No voice" flashed for about 100 ms at the 1 s mark, just before the first run of a voice sounding from the start was drawn. The page
// itself notes every appearance of the overlay, so a flash between two polls is seen.
const watchGap = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __gaps: number[]; __since: number | null };
    w.__gaps = []; // ms since "Listening" at which the overlay appeared
    w.__since = null;
    let was = false;
    new MutationObserver(() => {
      if (
        w.__since === null &&
        document
          .querySelector('[data-testid=live-state]')
          ?.textContent?.trim() === 'Listening'
      )
        w.__since = performance.now();
      const now = !!document.querySelector('[data-testid=live-gap]');
      if (now && !was) w.__gaps.push(performance.now() - (w.__since ?? 0));
      was = now;
    }).observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
const gapsSeen = (page: Page) =>
  page.evaluate(() => (window as unknown as { __gaps: number[] }).__gaps);
test('a voice already sounding when the microphone opens never flashes "No voice"', async ({ page }) => {
  await watchGap(page);
  const voice = await installFakeVoice(page, { hz: 190 });
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await expect
    .poll(async () => (await voice.live()).frames.length)
    .toBeGreaterThan(300);
  await expect.poll(() => hz(page)).toBeGreaterThan(185);
  expect(await gapsSeen(page)).toEqual([]);
  // the watch does see the overlay: the voice stops
  await voice.set(0);
  await expect(page.getByTestId('live-gap')).toBeVisible();
  expect(await gapsSeen(page)).toHaveLength(1);
  await page.getByTestId('live-stop').click();
});
test('without a voice "No voice" still comes, once, about 1.2 s after Listening', async ({ page }) => {
  await watchGap(page);
  const voice = await installFakeVoice(page);
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-gap')).toBeVisible();
  const [at] = await gapsSeen(page);
  test
    .info()
    .annotations.push({
      type: 'No voice after Listening (ms)',
      description: String(Math.round(at)),
    });
  console.log(`"No voice" ${Math.round(at)} ms after Listening`);
  await expect
    .poll(async () => (await voice.live()).frames.length)
    .toBeGreaterThan(300);
  expect(await gapsSeen(page)).toHaveLength(1);
  expect(at).toBeGreaterThan(900);
  expect(at).toBeLessThan(1600); // 1.2 s, and room for a busy test machine
  await page.getByTestId('live-stop').click();
});

// The tracker calls a steady hum voiced, so no pause comes; before the cap no syllable over it was ever drawn.
for (const hum of [100, 120, 180])
  test(`syllables over a steady ${hum} Hz hum at -50 dBFS are drawn`, async ({ page }) => {
    const voice = await installFakeVoice(page, {
      hum: [hum, 10 ** (-50 / 20)],
    });
    await page.goto('./#/live');
    await page.getByTestId('live-start').click();
    await expect(page.getByTestId('live-state')).toHaveText('Listening');
    await expect
      .poll(async () => (await voice.live()).frames.length)
      .toBeGreaterThan(120);
    const pitches = [190, 254, 150, 220, 170, 240, 160, 230];
    await voice.syllables(pitches, 250, 120);
    const ok = okFrames((await voice.live()).frames);
    for (const p of pitches)
      expect(
        ok.filter((x) => Math.abs(1200 * Math.log2(x.f / p)) < 100).length,
        `${p} Hz`,
      ).toBeGreaterThanOrEqual(13);
    await page.getByTestId('live-stop').click();
  });

test('the pitch axis does not rescale while listening when readings scroll out of view', async ({ page }) => {
  const voice = await installFakeVoice(page);
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  const ticks = () =>
    page
      .getByTestId('live-trace')
      .locator('svg > text')
      .allTextContents()
      .then((t) => t.filter((x) => /^\d+$/.test(x)).join(','));
  await voice.room();
  await voice.set(330);
  await page.waitForTimeout(1000);
  await voice.set(190);
  await page.waitForTimeout(1500);
  const before = await ticks();
  await page.waitForTimeout(10_000);
  expect(await ticks()).toBe(before);
  await page.getByTestId('live-stop').click();
});

// Review of round 1: with 3 frames making a leap, a 70 ms octave error was drawn as a real reading (3 flagged frames, then counted),
// and the voice after it flagged. Round 2 (docs/research/live-pitch-smoothing-results-2.md) ships HOLD_OCT 8: an error the tracker
// reports for up to 70 ms (a 50 ms blip, smeared by its 50 ms window) is flagged throughout; a longer one is taken as a leap.
test('a 50 ms octave error inside a steady voice is flagged throughout and never drawn as a reading', async ({ page }) => {
  const voice = await installFakeVoice(page);
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await voice.room();
  await voice.set(190);
  await page.waitForTimeout(800);
  await voice.blip(95, 50, 190);
  await page.waitForTimeout(800);
  const fr = (await voice.live()).frames;
  const low = fr.filter((x) => x.f > 80 && x.f < 120);
  expect(low.length).toBeGreaterThan(3);
  expect(low.every((x) => x.st === 'oct')).toBe(true);
  expect(okFrames(fr).every((x) => x.f > 160)).toBe(true);
  // back at 190 Hz the voice is counted at once
  const lastLow = Math.max(...low.map((x) => x.i));
  expect(
    fr
      .filter((x) => x.i > lastLow && x.st !== 'gap')
      .slice(0, 20)
      .every((x) => x.st === 'ok'),
  ).toBe(true);
  await page.getByTestId('live-stop').click();
});

// The trace's 100 ms slices were counted from the window's left edge, which moves with every update, so the whole line moved up and
// down a little 25 times a second even after the voice stopped (round 2 of docs/research/prereg-live-pitch-smoothing-2.md).
test('the drawn line keeps its shape while it scrolls: after the voice stops, only its position in time changes', async ({ page }) => {
  const voice = await installFakeVoice(page);
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await page.waitForTimeout(9000); // the window scrolls once 10 s have been heard
  await voice.wobble(40);
  await voice.set(190);
  await page.waitForTimeout(2000);
  await voice.set(0);
  await page.waitForTimeout(600);
  const ys = async () => {
    const d = await page
      .getByTestId('live-trace')
      .locator('path[data-run=ok]')
      .last()
      .getAttribute('d');
    return [...(d ?? '').matchAll(/-?\d+\.\d/g)]
      .map((m) => Number(m[0]))
      .filter((_, k) => k % 2 === 1);
  };
  const a = await ys();
  expect(a.length).toBeGreaterThan(10);
  // the line's points keep their pitch at every update (the voice started 9 s in, so nothing has scrolled out at the left yet)
  for (let k = 0; k < 6; k++) {
    await page.waitForTimeout(130);
    expect((await ys()).slice(0, 20)).toEqual(a.slice(0, 20));
  }
  await page.getByTestId('live-stop').click();
});

test('a glide: the trace follows it through the middle and arrives', async ({ page }) => {
  const voice = await installFakeVoice(page);
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect(page.getByTestId('live-state')).toHaveText('Listening');
  await page.waitForTimeout(500);
  await voice.set(150);
  await page.waitForTimeout(800);
  await voice.glide(300, 1000);
  await page.waitForTimeout(1300);
  const f = okFrames((await voice.live()).frames).map((x) => x.f);
  const mid = f.filter((x) => x > 160 && x < 285);
  expect(mid.length).toBeGreaterThan(60);
  let back = 0;
  for (let k = 1; k < mid.length; k++) if (mid[k] < mid[k - 1] * 0.99) back++;
  expect(back).toBeLessThanOrEqual(2);
  expect(Math.abs(1200 * Math.log2(f[f.length - 1] / 300))).toBeLessThan(50);
  await page.getByTestId('live-stop').click();
});

test('Live works with the browser fake microphone (a recorded voice)', async ({ page }) => {
  await page.goto('./#/live');
  await page.getByTestId('live-start').click();
  await expect.poll(() => hz(page), { timeout: 10_000 }).toBeGreaterThan(70);
  await page.getByTestId('live-stop').click();
});
